import "server-only";
import Stripe from "stripe";
import { db } from "@/db";
import { billingEventos, billingPrecios, tenants } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { DIAS_PRUEBA, PLANES_CATALOGO, type Modalidad } from "../../config/planes";
import { MODALIDADES } from "../../config/planes";

/**
 * Cobros con Stripe Billing (como SetSmart, ManyChat o CloseBot):
 *
 *   1. El usuario elige plan en /plan -> Stripe Checkout (tarjeta, prueba de 7 dias).
 *   2. Stripe cobra cada mes y reintenta solo si falla (Smart Retries).
 *   3. El webhook /api/webhooks/stripe mantiene `tenants.estado_pago` al dia:
 *        cobro fallido  -> impago (aviso en la app, 3 dias de margen)
 *        3 dias despues -> la IA se pausa sola (src/lib/planes.ts)
 *        pago correcto  -> activa otra vez, sin tocar nada
 *        cancelacion    -> cancelada
 *   4. Facturas y tarjeta: portal de cliente de Stripe.
 *
 * Para encenderlo solo hacen falta STRIPE_SECRET_KEY y STRIPE_WEBHOOK_SECRET en Vercel
 * y pulsar "Sincronizar precios" en el panel de administradora.
 */

let cliente: Stripe | null = null;

export function stripeConfigurado(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export function webhookStripeConfigurado(): boolean {
  return Boolean(process.env.STRIPE_WEBHOOK_SECRET);
}

export function stripe(): Stripe {
  const clave = process.env.STRIPE_SECRET_KEY;
  if (!clave) throw new Error("Falta STRIPE_SECRET_KEY");
  if (!cliente) cliente = new Stripe(clave);
  return cliente;
}

export function urlApp(origen?: string): string {
  return (process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || origen || "").replace(/\/$/, "");
}

// ---------------------------------------------------------------------------
// Precios
// ---------------------------------------------------------------------------

/**
 * Crea en Stripe un producto por plan y un precio mensual por modalidad, segun
 * config/planes.ts. Idempotente: si el precio con ese importe ya existe, no lo repite.
 */
export async function sincronizarPrecios(): Promise<{ creados: number; existentes: number }> {
  const s = stripe();
  let creados = 0;
  let existentes = 0;
  for (const plan of PLANES_CATALOGO) {
    for (const modalidad of Object.keys(MODALIDADES) as Modalidad[]) {
      const importe = Math.round(plan.precio[modalidad] * 100);
      const [ya] = await db
        .select()
        .from(billingPrecios)
        .where(
          and(
            eq(billingPrecios.plan, plan.id),
            eq(billingPrecios.modalidad, modalidad),
            eq(billingPrecios.importeCentimos, importe)
          )
        )
        .limit(1);
      if (ya) {
        existentes++;
        continue;
      }
      const lookup = `goodwood_${plan.id}_${modalidad}_${importe}`;
      const encontrados = await s.prices.list({ lookup_keys: [lookup], limit: 1 });
      let precio = encontrados.data[0];
      if (!precio) {
        const producto = await s.products.create(
          {
            name: `GoodWood ${plan.nombre} · ${MODALIDADES[modalidad].nombre}`,
            description: `${plan.mensajesMes.toLocaleString("es")} respuestas de la IA al mes`,
            metadata: { plan: plan.id, modalidad },
          },
          { idempotencyKey: `producto-${lookup}` }
        );
        precio = await s.prices.create(
          {
            product: producto.id,
            currency: "eur",
            unit_amount: importe,
            recurring: { interval: "month" },
            lookup_key: lookup,
            tax_behavior: "exclusive",
            metadata: { plan: plan.id, modalidad },
          },
          { idempotencyKey: `precio-${lookup}` }
        );
        creados++;
      } else {
        existentes++;
      }
      await db
        .insert(billingPrecios)
        .values({
          plan: plan.id,
          modalidad,
          importeCentimos: importe,
          stripeProductId: typeof precio.product === "string" ? precio.product : precio.product.id,
          stripePriceId: precio.id,
        })
        .onConflictDoNothing();
    }
  }
  return { creados, existentes };
}

async function precioActual(plan: string, modalidad: Modalidad): Promise<string | null> {
  const p = PLANES_CATALOGO.find((x) => x.id === plan);
  if (!p) return null;
  const importe = Math.round(p.precio[modalidad] * 100);
  const [fila] = await db
    .select({ id: billingPrecios.stripePriceId })
    .from(billingPrecios)
    .where(
      and(
        eq(billingPrecios.plan, plan),
        eq(billingPrecios.modalidad, modalidad),
        eq(billingPrecios.importeCentimos, importe)
      )
    )
    .limit(1);
  return fila?.id ?? null;
}

// ---------------------------------------------------------------------------
// Checkout y portal
// ---------------------------------------------------------------------------

async function clienteStripeDe(tenantId: string, email: string): Promise<string> {
  const [cuenta] = await db
    .select({ id: tenants.id, nombre: tenants.name, customer: tenants.stripeCustomerId })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!cuenta) throw new Error("Cuenta no encontrada");
  if (cuenta.customer) return cuenta.customer;
  const c = await stripe().customers.create(
    { email, name: cuenta.nombre, metadata: { tenantId } },
    { idempotencyKey: `cliente-${tenantId}` }
  );
  await db.update(tenants).set({ stripeCustomerId: c.id, updatedAt: new Date() }).where(eq(tenants.id, tenantId));
  return c.id;
}

export async function crearCheckout(input: {
  tenantId: string;
  email: string;
  plan: string;
  modalidad: Modalidad;
  origen: string;
}): Promise<{ url: string } | { error: string }> {
  const price = await precioActual(input.plan, input.modalidad);
  if (!price) return { error: "Ese plan todavia no esta disponible para contratar" };
  const customer = await clienteStripeDe(input.tenantId, input.email);
  const base = urlApp(input.origen);
  const sesion = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    line_items: [{ price, quantity: 1 }],
    client_reference_id: input.tenantId,
    allow_promotion_codes: true,
    billing_address_collection: "required",
    tax_id_collection: { enabled: true },
    customer_update: { name: "auto", address: "auto" },
    automatic_tax: { enabled: process.env.STRIPE_TAX === "true" },
    subscription_data: {
      ...(DIAS_PRUEBA > 0 ? { trial_period_days: DIAS_PRUEBA } : {}),
      metadata: { tenantId: input.tenantId, plan: input.plan, modalidad: input.modalidad },
    },
    metadata: { tenantId: input.tenantId, plan: input.plan, modalidad: input.modalidad },
    success_url: `${base}/plan?pago=ok`,
    cancel_url: `${base}/plan?pago=cancelado`,
  });
  if (!sesion.url) return { error: "Stripe no devolvio la pagina de pago" };
  return { url: sesion.url };
}

export async function crearPortal(tenantId: string, origen: string): Promise<{ url: string } | { error: string }> {
  const [cuenta] = await db
    .select({ customer: tenants.stripeCustomerId })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!cuenta?.customer) return { error: "Esta cuenta todavia no tiene pagos" };
  const sesion = await stripe().billingPortal.sessions.create({
    customer: cuenta.customer,
    return_url: `${urlApp(origen)}/plan`,
  });
  return { url: sesion.url };
}

// ---------------------------------------------------------------------------
// Webhook
// ---------------------------------------------------------------------------

/** Estado de la suscripcion de Stripe -> estado de pago de la cuenta. */
export function estadoDesdeStripe(status: string): "prueba" | "activa" | "impago" | "pausada" | "cancelada" {
  switch (status) {
    case "trialing":
      return "prueba";
    case "active":
      return "activa";
    case "past_due":
    case "incomplete":
      return "impago";
    case "unpaid":
    case "paused":
      return "pausada";
    default:
      return "cancelada"; // canceled, incomplete_expired
  }
}

async function cuentaDeCliente(customer: string | null | undefined, metadata?: Stripe.Metadata | null) {
  const porMetadata = metadata?.tenantId;
  if (porMetadata) return porMetadata;
  if (!customer) return null;
  const [fila] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.stripeCustomerId, customer))
    .limit(1);
  return fila?.id ?? null;
}

async function aplicarSuscripcion(sub: Stripe.Subscription): Promise<string | null> {
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const tenantId = await cuentaDeCliente(customer, sub.metadata);
  if (!tenantId) return null;
  const estado = estadoDesdeStripe(sub.status);
  const item = sub.items.data[0];
  const plan = item?.price?.metadata?.plan ?? sub.metadata?.plan;
  const modalidad = item?.price?.metadata?.modalidad ?? sub.metadata?.modalidad;
  const fin = (item as unknown as { current_period_end?: number })?.current_period_end;
  const [antes] = await db
    .select({ desde: tenants.pagoFallidoDesde })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  await db
    .update(tenants)
    .set({
      estadoPago: estado,
      stripeCustomerId: customer,
      stripeSubscriptionId: sub.id,
      ...(plan && PLANES_CATALOGO.some((p) => p.id === plan) ? { plan } : {}),
      ...(modalidad === "autonomo" || modalidad === "acompanado" ? { modalidad } : {}),
      pagoFallidoDesde: estado === "impago" ? antes?.desde ?? new Date() : null,
      suscripcionHasta: fin ? new Date(fin * 1000) : null,
      updatedAt: new Date(),
    })
    .where(eq(tenants.id, tenantId));
  return tenantId;
}

/**
 * Procesa un evento ya verificado. Cada evento se aplica una sola vez (billing_eventos).
 * Devuelve false si ya estaba procesado.
 */
export async function procesarEventoStripe(evento: Stripe.Event): Promise<boolean> {
  const nuevo = await db
    .insert(billingEventos)
    .values({ id: evento.id, tipo: evento.type })
    .onConflictDoNothing()
    .returning({ id: billingEventos.id });
  if (nuevo.length === 0) return false;

  let tenantId: string | null = null;
  const s = stripe();

  switch (evento.type) {
    case "checkout.session.completed": {
      const sesion = evento.data.object as Stripe.Checkout.Session;
      if (sesion.subscription) {
        const id = typeof sesion.subscription === "string" ? sesion.subscription : sesion.subscription.id;
        tenantId = await aplicarSuscripcion(await s.subscriptions.retrieve(id));
      }
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed": {
      tenantId = await aplicarSuscripcion(evento.data.object as Stripe.Subscription);
      break;
    }
    case "invoice.payment_failed": {
      const factura = evento.data.object as Stripe.Invoice;
      const customer = typeof factura.customer === "string" ? factura.customer : factura.customer?.id;
      tenantId = await cuentaDeCliente(customer);
      if (tenantId) {
        const [antes] = await db
          .select({ desde: tenants.pagoFallidoDesde })
          .from(tenants)
          .where(eq(tenants.id, tenantId))
          .limit(1);
        await db
          .update(tenants)
          .set({ estadoPago: "impago", pagoFallidoDesde: antes?.desde ?? new Date(), updatedAt: new Date() })
          .where(eq(tenants.id, tenantId));
      }
      break;
    }
    case "invoice.paid": {
      const factura = evento.data.object as Stripe.Invoice;
      const customer = typeof factura.customer === "string" ? factura.customer : factura.customer?.id;
      tenantId = await cuentaDeCliente(customer);
      if (tenantId) {
        await db
          .update(tenants)
          .set({ estadoPago: "activa", pagoFallidoDesde: null, updatedAt: new Date() })
          .where(eq(tenants.id, tenantId));
      }
      break;
    }
    default:
      break;
  }

  if (tenantId) {
    await db.update(billingEventos).set({ tenantId }).where(eq(billingEventos.id, evento.id));
  }
  return true;
}

/** Eventos a los que se suscribe el webhook de Stripe. */
export const EVENTOS_STRIPE: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.payment_failed",
  "invoice.paid",
];
