import "server-only";
import Stripe from "stripe";
import { db } from "@/db";
import { billingEventos, billingPrecios, cobros, tenants } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { RETENCION, ACOMPANAMIENTO, CUENTA_EXTRA, DIAS_PRUEBA, MONTAJE_EXPRESS, PLANES_CATALOGO, RECARGA_ANALISIS, RECARGA_RESPUESTAS, precioAnual, precioTrimestral, type Periodo } from "../../config/planes";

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

/** Todo lo que se vende: los cuatro planes (mensuales, trimestrales y anuales) y el acompanamiento (alta + cuota). */
interface Articulo {
  plan: string;
  /** mensual | trimestral | anual | alta (pago unico) */
  tipo: "mensual" | "trimestral" | "anual" | "alta";
  importeCentimos: number;
  nombre: string;
  descripcion: string;
}

export function articulos(): Articulo[] {
  return [
    ...PLANES_CATALOGO.map((p) => ({
      plan: p.id,
      tipo: "mensual" as const,
      importeCentimos: Math.round(p.precio * 100),
      nombre: `Settervia ${p.nombre}`,
      descripcion: `${p.mensajesMes.toLocaleString("es")} respuestas de la IA al mes`,
    })),
    // Modo pausa (oferta para quedarse en la baja): cuota pequena mientras la IA descansa.
    {
      plan: "pausa",
      tipo: "mensual" as const,
      importeCentimos: Math.round(RETENCION.pausa.precio * 100),
      nombre: "Settervia · Modo pausa",
      descripcion: "Tu setter no contesta, pero todo sigue guardado y conectado",
    },
    // Pago anual: 2 meses gratis (config/planes.ts › MESES_PAGADOS_ANUAL).
    ...PLANES_CATALOGO.map((p) => ({
      plan: p.id,
      tipo: "anual" as const,
      importeCentimos: Math.round(precioAnual(p) * 100),
      nombre: `Settervia ${p.nombre} · anual`,
      descripcion: `${p.mensajesMes.toLocaleString("es")} respuestas de la IA al mes, pago anual (2 meses gratis)`,
    })),
    // Pago trimestral: 10 % menos (config/planes.ts › precioTrimestral). No se vende en la web:
    // se ofrece despues del primer cobro mensual.
    ...PLANES_CATALOGO.map((p) => ({
      plan: p.id,
      tipo: "trimestral" as const,
      importeCentimos: Math.round(precioTrimestral(p) * 100),
      nombre: `Settervia ${p.nombre} · trimestral`,
      descripcion: `${p.mensajesMes.toLocaleString("es")} respuestas de la IA al mes, pago cada 3 meses (10 % menos)`,
    })),
    // Cuenta extra (otro Instagram + Facebook): va dentro de la suscripcion del plan, con el
    // mismo periodo (Stripe no mezcla periodos en una suscripcion).
    {
      plan: "cuenta_extra",
      tipo: "mensual",
      importeCentimos: CUENTA_EXTRA.precio * 100,
      nombre: "Settervia · Cuenta extra",
      descripcion: `Otra cuenta de Instagram y Facebook, con ${CUENTA_EXTRA.respuestas.toLocaleString("es")} respuestas mas al mes`,
    },
    {
      plan: "cuenta_extra",
      tipo: "trimestral",
      importeCentimos: precioTrimestral({ precio: CUENTA_EXTRA.precio }) * 100,
      nombre: "Settervia · Cuenta extra · trimestral",
      descripcion: `Otra cuenta de Instagram y Facebook, con ${CUENTA_EXTRA.respuestas.toLocaleString("es")} respuestas mas al mes, pago cada 3 meses`,
    },
    {
      plan: "cuenta_extra",
      tipo: "anual",
      importeCentimos: precioAnual({ precio: CUENTA_EXTRA.precio }) * 100,
      nombre: "Settervia · Cuenta extra · anual",
      descripcion: `Otra cuenta de Instagram y Facebook, con ${CUENTA_EXTRA.respuestas.toLocaleString("es")} respuestas mas al mes, pago anual`,
    },
    {
      plan: "acompanamiento",
      tipo: "mensual",
      importeCentimos: Math.round(ACOMPANAMIENTO.mensual * 100),
      nombre: `Settervia · ${ACOMPANAMIENTO.nombre}`,
      descripcion: "Cuota mensual del acompanamiento",
    },
    {
      plan: "acompanamiento",
      tipo: "alta",
      importeCentimos: Math.round(ACOMPANAMIENTO.alta * 100),
      nombre: "Settervia · Puesta en marcha del acompanamiento",
      descripcion: "Pago unico: llamada de arranque y montaje del cerebro",
    },
  ];
}

/**
 * Crea en Stripe un producto y un precio por articulo, segun config/planes.ts.
 * Idempotente: si el precio con ese importe ya existe, no lo repite.
 */
export async function sincronizarPrecios(): Promise<{ creados: number; existentes: number }> {
  const s = stripe();
  let creados = 0;
  let existentes = 0;
  for (const art of articulos()) {
    const [ya] = await db
      .select()
      .from(billingPrecios)
      .where(
        and(
          eq(billingPrecios.plan, art.plan),
          eq(billingPrecios.modalidad, art.tipo),
          eq(billingPrecios.importeCentimos, art.importeCentimos)
        )
      )
      .limit(1);
    if (ya) {
      existentes++;
      continue;
    }
    const lookup = `goodwood_${art.plan}_${art.tipo}_${art.importeCentimos}`;
    const encontrados = await s.prices.list({ lookup_keys: [lookup], limit: 1 });
    let precio = encontrados.data[0];
    if (!precio) {
      const metadata = { plan: art.plan, tipo: art.tipo };
      const producto = await s.products.create(
        { name: art.nombre, description: art.descripcion, metadata },
        { idempotencyKey: `producto-${lookup}` }
      );
      precio = await s.prices.create(
        {
          product: producto.id,
          currency: "eur",
          unit_amount: art.importeCentimos,
          ...(art.tipo === "mensual" ? { recurring: { interval: "month" as const } } : {}),
          ...(art.tipo === "trimestral" ? { recurring: { interval: "month" as const, interval_count: 3 } } : {}),
          ...(art.tipo === "anual" ? { recurring: { interval: "year" as const } } : {}),
          lookup_key: lookup,
          tax_behavior: "exclusive",
          metadata,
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
        plan: art.plan,
        modalidad: art.tipo,
        importeCentimos: art.importeCentimos,
        stripeProductId: typeof precio.product === "string" ? precio.product : precio.product.id,
        stripePriceId: precio.id,
      })
      .onConflictDoNothing();
  }
  return { creados, existentes };
}

async function precioActual(plan: string, tipo: Articulo["tipo"]): Promise<string | null> {
  const art = articulos().find((a) => a.plan === plan && a.tipo === tipo);
  if (!art) return null;
  const [fila] = await db
    .select({ id: billingPrecios.stripePriceId })
    .from(billingPrecios)
    .where(
      and(
        eq(billingPrecios.plan, plan),
        eq(billingPrecios.modalidad, tipo),
        eq(billingPrecios.importeCentimos, art.importeCentimos)
      )
    )
    .limit(1);
  return fila?.id ?? null;
}

/** Periodo de un precio recurrente de Stripe: anual, trimestral (cada 3 meses) o mensual. */
export function periodoDePrecio(precio: Pick<Stripe.Price, "recurring"> | null | undefined): Periodo {
  const r = precio?.recurring;
  if (r?.interval === "year") return "anual";
  if (r?.interval === "month" && (r.interval_count ?? 1) === 3) return "trimestral";
  return "mensual";
}

/** Precio vigente de un plan en Stripe, mensual, trimestral o anual (null si aun no se sincronizo). */
export function precioDePlan(plan: string, periodo: Periodo = "mensual"): Promise<string | null> {
  return precioActual(plan, periodo);
}

// ---------------------------------------------------------------------------
// Checkout y portal
// ---------------------------------------------------------------------------

/** Pie de todas las facturas: venta a profesionales, sin IVA. */
export const PIE_FACTURA =
  "Servicio prestado a un profesional o empresa. Sin IVA: inversion del sujeto pasivo " +
  "(art. 196 Directiva 2006/112/CE). Reverse charge: VAT to be accounted for by the customer.";

async function clienteStripeDe(tenantId: string, email: string): Promise<string> {
  const [cuenta] = await db
    .select({ id: tenants.id, nombre: tenants.name, customer: tenants.stripeCustomerId })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!cuenta) throw new Error("Cuenta no encontrada");
  if (cuenta.customer) return cuenta.customer;
  const c = await stripe().customers.create(
    {
      email,
      name: cuenta.nombre,
      metadata: { tenantId },
      invoice_settings: { footer: PIE_FACTURA },
    },
    { idempotencyKey: `cliente-${tenantId}` }
  );
  await db.update(tenants).set({ stripeCustomerId: c.id, updatedAt: new Date() }).where(eq(tenants.id, tenantId));
  return c.id;
}

export async function crearCheckout(input: {
  tenantId: string;
  email: string;
  plan: string;
  origen: string;
  periodo?: Periodo;
}): Promise<{ url: string } | { error: string }> {
  const periodo: Periodo = input.periodo === "anual" ? "anual" : "mensual";
  const price = await precioActual(input.plan, periodo);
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
    // Solo profesionales y empresas: el numero fiscal es obligatorio donde Stripe lo admite
    // (NIF-IVA en la UE, RFC en Mexico...). Asi la factura va sin IVA (inversion del sujeto pasivo).
    tax_id_collection: { enabled: true, required: "if_supported" },
    customer_update: { name: "auto", address: "auto" },
    automatic_tax: { enabled: process.env.STRIPE_TAX === "true" },
    // La tarjeta se pide siempre, tambien con prueba: el primer cobro sale solo al acabar
    // los dias de prueba. Si por lo que sea no hubiera tarjeta, la suscripcion se cancela
    // en vez de quedarse impagada.
    payment_method_collection: "always",
    subscription_data: {
      ...(DIAS_PRUEBA > 0
        ? { trial_period_days: DIAS_PRUEBA, trial_settings: { end_behavior: { missing_payment_method: "cancel" } } }
        : {}),
      metadata: { tenantId: input.tenantId, plan: input.plan, tipo: "plan", periodo },
    },
    metadata: { tenantId: input.tenantId, plan: input.plan, tipo: "plan", periodo },
    success_url: `${base}/plan?pago=ok`,
    cancel_url: `${base}/plan?pago=cancelado`,
  });
  if (!sesion.url) return { error: "Stripe no devolvio la pagina de pago" };
  return { url: sesion.url };
}

/** Linea de pago unico del montaje express (se puede sumar al checkout de un plan). */
export function lineaMontaje(): Stripe.Checkout.SessionCreateParams.LineItem {
  return {
    quantity: 1,
    price_data: {
      currency: "eur",
      unit_amount: MONTAJE_EXPRESS.precio * 100,
      tax_behavior: "exclusive",
      product_data: { name: `Settervia · ${MONTAJE_EXPRESS.nombre}`, description: MONTAJE_EXPRESS.descripcion },
    },
  };
}

/** Montaje express desde el panel: pago unico. */
export async function crearCheckoutMontaje(input: { tenantId: string; email: string; origen: string }): Promise<{ url: string } | { error: string }> {
  const customer = await clienteStripeDe(input.tenantId, input.email);
  const base = urlApp(input.origen);
  const sesion = await stripe().checkout.sessions.create({
    mode: "payment",
    customer,
    line_items: [lineaMontaje()],
    client_reference_id: input.tenantId,
    tax_id_collection: { enabled: true, required: "if_supported" },
    customer_update: { name: "auto", address: "auto" },
    invoice_creation: { enabled: true, invoice_data: { footer: PIE_FACTURA, metadata: { tenantId: input.tenantId, tipo: "montaje" } } },
    metadata: { tenantId: input.tenantId, tipo: "montaje" },
    success_url: `${base}/plan?montaje=ok`,
    cancel_url: `${base}/plan`,
  });
  return sesion.url ? { url: sesion.url } : { error: "Stripe no devolvio la pagina de pago" };
}

/** 1.000 respuestas extra para este mes, compradas a mano: pago unico al precio del plan. */
export async function crearCheckoutRespuestas(input: { tenantId: string; email: string; origen: string; precio: number }): Promise<{ url: string } | { error: string }> {
  const customer = await clienteStripeDe(input.tenantId, input.email);
  const base = urlApp(input.origen);
  const sesion = await stripe().checkout.sessions.create({
    mode: "payment",
    customer,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: input.precio * 100,
          tax_behavior: "exclusive",
          product_data: { name: `Settervia · ${RECARGA_RESPUESTAS.cantidad.toLocaleString("es")} respuestas extra`, description: "Para el mes en curso" },
        },
      },
    ],
    client_reference_id: input.tenantId,
    invoice_creation: { enabled: true, invoice_data: { footer: PIE_FACTURA, metadata: { tenantId: input.tenantId, tipo: "recarga_respuestas" } } },
    metadata: { tenantId: input.tenantId, tipo: "recarga_respuestas", precio: String(input.precio) },
    success_url: `${base}/plan?recarga=ok`,
    cancel_url: `${base}/plan`,
  });
  return sesion.url ? { url: sesion.url } : { error: "Stripe no devolvio la pagina de pago" };
}

/**
 * Recarga automatica: factura al precio de la recarga de su plan, cobrada a la tarjeta de la
 * suscripcion. Solo la llama src/lib/recargas.ts cuando el cliente la activo y no ha pasado su tope.
 */
export async function cobrarRecargaAuto(input: { customer: string; suscripcion: string | null; tenantId: string; precio: number }): Promise<string> {
  const s = stripe();
  let metodo: string | undefined;
  if (input.suscripcion) {
    const sub = await s.subscriptions.retrieve(input.suscripcion);
    metodo = typeof sub.default_payment_method === "string" ? sub.default_payment_method : sub.default_payment_method?.id;
  }
  const factura = await s.invoices.create({
    customer: input.customer,
    collection_method: "charge_automatically",
    auto_advance: false,
    footer: PIE_FACTURA,
    metadata: { tenantId: input.tenantId, tipo: "recarga_respuestas_auto" },
  });
  await s.invoiceItems.create({
    customer: input.customer,
    invoice: factura.id,
    amount: input.precio * 100,
    currency: "eur",
    description: `${RECARGA_RESPUESTAS.cantidad.toLocaleString("es")} respuestas extra (recarga automatica)`,
  });
  await s.invoices.finalizeInvoice(factura.id!);
  const pagada = await s.invoices.pay(factura.id!, metodo ? { payment_method: metodo } : {});
  if (pagada.status !== "paid") throw new Error(`factura ${pagada.status}`);
  return factura.id!;
}

/** Recarga de analisis de conversaciones: pago unico (no toca la suscripcion). */
export async function crearCheckoutRecarga(input: {
  tenantId: string;
  email: string;
  origen: string;
  cantidad: number;
}): Promise<{ url: string } | { error: string }> {
  const cantidad = Math.min(Math.max(Math.round(input.cantidad), 1), 10);
  const customer = await clienteStripeDe(input.tenantId, input.email);
  const base = urlApp(input.origen);
  const meta = { tenantId: input.tenantId, tipo: "recarga_analisis", cantidad: String(cantidad) };
  const sesion = await stripe().checkout.sessions.create({
    mode: "payment",
    customer,
    line_items: [
      {
        quantity: cantidad,
        price_data: {
          currency: "eur",
          unit_amount: RECARGA_ANALISIS.precio * 100,
          product_data: { name: RECARGA_ANALISIS.nombre },
        },
      },
    ],
    client_reference_id: input.tenantId,
    billing_address_collection: "required",
    tax_id_collection: { enabled: true, required: "if_supported" },
    customer_update: { name: "auto", address: "auto" },
    automatic_tax: { enabled: process.env.STRIPE_TAX === "true" },
    invoice_creation: { enabled: true, invoice_data: { footer: PIE_FACTURA, metadata: meta } },
    metadata: meta,
    success_url: `${base}/cerebro?recarga=ok#estilo`,
    cancel_url: `${base}/cerebro#estilo`,
  });
  if (!sesion.url) return { error: "Stripe no devolvio la pagina de pago" };
  return { url: sesion.url };
}

/**
 * Contratar el acompanamiento: pago de puesta en marcha + cuota mensual, en una
 * suscripcion propia (aparte de la del plan, para que cancelar uno no toque el otro).
 */
export async function crearCheckoutAcompanamiento(input: {
  tenantId: string;
  email: string;
  origen: string;
}): Promise<{ url: string } | { error: string }> {
  const [mensual, alta] = await Promise.all([
    precioActual("acompanamiento", "mensual"),
    precioActual("acompanamiento", "alta"),
  ]);
  if (!mensual || !alta) return { error: "El acompanamiento todavia no esta disponible para contratar" };
  const customer = await clienteStripeDe(input.tenantId, input.email);
  const base = urlApp(input.origen);
  const meta = { tenantId: input.tenantId, plan: "acompanamiento", tipo: "acompanamiento" };
  const sesion = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    line_items: [
      { price: mensual, quantity: 1 },
      { price: alta, quantity: 1 },
    ],
    client_reference_id: input.tenantId,
    allow_promotion_codes: true,
    billing_address_collection: "required",
    // Solo profesionales y empresas: el numero fiscal es obligatorio donde Stripe lo admite
    // (NIF-IVA en la UE, RFC en Mexico...). Asi la factura va sin IVA (inversion del sujeto pasivo).
    tax_id_collection: { enabled: true, required: "if_supported" },
    customer_update: { name: "auto", address: "auto" },
    automatic_tax: { enabled: process.env.STRIPE_TAX === "true" },
    subscription_data: { metadata: meta },
    metadata: meta,
    success_url: `${base}/plan?acompanamiento=ok`,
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

/** true si la suscripcion es la del servicio de acompanamiento (no la del plan). */
export function esDeAcompanamiento(sub: Pick<Stripe.Subscription, "metadata" | "items">): boolean {
  if (sub.metadata?.tipo === "acompanamiento") return true;
  return sub.items.data.some((i) => i.price?.metadata?.plan === "acompanamiento");
}

/** Planes que puede llevar la linea del plan: los del catalogo y el modo pausa. */
export function esPlanDeSuscripcion(plan: string | null | undefined): plan is string {
  return Boolean(plan) && (plan === "pausa" || PLANES_CATALOGO.some((p) => p.id === plan));
}

export async function aplicarSuscripcion(sub: Stripe.Subscription): Promise<string | null> {
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const tenantId = await cuentaDeCliente(customer, sub.metadata);
  if (!tenantId) return null;
  const estado = estadoDesdeStripe(sub.status);

  // Acompanamiento: solo enciende o apaga el servicio; el plan y su pago no se tocan.
  if (esDeAcompanamiento(sub)) {
    const vigente = estado === "prueba" || estado === "activa" || estado === "impago";
    await db
      .update(tenants)
      .set({
        stripeCustomerId: customer,
        stripeAcompanamientoId: sub.id,
        modalidad: vigente ? "acompanado" : "autonomo",
        ...(vigente ? { acompanamientoSolicitadoEn: null } : {}),
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, tenantId));
    return tenantId;
  }

  // La linea del plan (la suscripcion puede llevar tambien la de cuentas extra).
  const item = sub.items.data.find((i) => esPlanDeSuscripcion(i.price?.metadata?.plan)) ?? sub.items.data[0];
  const plan = item?.price?.metadata?.plan ?? sub.metadata?.plan;
  const fin = (item as unknown as { current_period_end?: number })?.current_period_end;
  const lineaExtra = sub.items.data.find((i) => i.price?.metadata?.plan === "cuenta_extra");
  const vigenteSub = estado !== "cancelada";
  const cuentasExtra = vigenteSub ? lineaExtra?.quantity ?? 0 : 0;
  const periodo = periodoDePrecio(item?.price);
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
      ...(esPlanDeSuscripcion(plan) ? { plan } : {}),
      cuentasExtra,
      periodo,
      pagoFallidoDesde: estado === "impago" ? antes?.desde ?? new Date() : null,
      ...(estado === "impago" ? {} : { avisoImpago: null }),
      suscripcionHasta: fin ? new Date(fin * 1000) : null,
      updatedAt: new Date(),
    })
    .where(eq(tenants.id, tenantId));
  if (esPlanDeSuscripcion(plan)) {
    const { propagarPlan } = await import("@/lib/multicuenta");
    await propagarPlan(tenantId, plan);
  }
  return tenantId;
}

/**
 * Pone `cantidad` cuentas extra en la suscripcion del plan (mismo periodo que el plan).
 * Con la suscripcion activa se factura ya la parte proporcional; en la prueba, nada hasta
 * que acabe. Devuelve error si no hay suscripcion o el precio no esta sincronizado.
 */
export async function ajustarCuentasExtra(principalId: string, cantidad: number): Promise<{ ok: true } | { error: string }> {
  if (!stripeConfigurado()) return { error: "Los pagos todavia no estan activos" };
  const [t] = await db.select({ sub: tenants.stripeSubscriptionId }).from(tenants).where(eq(tenants.id, principalId)).limit(1);
  if (!t?.sub) return { error: "Activa primero el pago del plan" };
  const s = stripe();
  const sub = await s.subscriptions.retrieve(t.sub);
  if (!["active", "trialing", "past_due"].includes(sub.status)) return { error: "Tu suscripcion no esta activa" };
  const lineaPlan = sub.items.data.find((i) => PLANES_CATALOGO.some((p) => p.id === i.price?.metadata?.plan));
  const periodo: Periodo = periodoDePrecio(lineaPlan?.price);
  const linea = sub.items.data.find((i) => i.price?.metadata?.plan === "cuenta_extra");
  const n = Math.max(0, Math.min(Math.round(cantidad), CUENTA_EXTRA.maximo));
  const prorrateo = sub.status === "trialing" ? "none" : "always_invoice";
  if (n === 0) {
    if (linea) await s.subscriptionItems.del(linea.id, { proration_behavior: prorrateo === "none" ? "none" : "create_prorations" });
  } else if (linea) {
    await s.subscriptionItems.update(linea.id, { quantity: n, proration_behavior: prorrateo });
  } else {
    const price = await precioActual("cuenta_extra", periodo);
    if (!price) return { error: "La cuenta extra todavia no esta disponible (sincroniza los precios)" };
    await s.subscriptionItems.create({ subscription: sub.id, price, quantity: n, proration_behavior: prorrateo });
  }
  await db.update(tenants).set({ cuentasExtra: n, updatedAt: new Date() }).where(eq(tenants.id, principalId));
  return { ok: true };
}

/**
 * Apunta en `cobros` cada linea de una factura pagada (para el panel de ingresos). Una sola
 * vez por linea (indice unico en stripe_ref), aunque Stripe repita el evento.
 */
export async function registrarCobrosDeFactura(factura: Stripe.Invoice): Promise<void> {
  const { clasificarLinea } = await import("@/lib/multicuenta-reglas");
  const { productoDeLinea } = await import("@/lib/productos-venta");
  const customer = typeof factura.customer === "string" ? factura.customer : factura.customer?.id;
  const tenantId = await cuentaDeCliente(customer, factura.metadata);
  const lineas = (factura.lines?.data ?? []) as unknown as Array<{
    id: string;
    amount: number;
    description?: string | null;
    currency?: string;
    price?: { metadata?: Stripe.Metadata } | null;
    pricing?: { price_details?: { price?: string | { metadata?: Stripe.Metadata } } } | null;
    discount_amounts?: Array<{ amount: number }> | null;
  }>;
  const fecha = factura.status_transitions?.paid_at ? new Date(factura.status_transitions.paid_at * 1000) : new Date();
  const filas = lineas
    .map((l) => {
      const p = l.pricing?.price_details?.price;
      const metaPrecio = l.price?.metadata ?? (typeof p === "object" ? p?.metadata : undefined);
      const descuento = (l.discount_amounts ?? []).reduce((a, d) => a + (d.amount ?? 0), 0);
      const tipo = clasificarLinea({ metaPrecio: metaPrecio ?? null }, factura.metadata ?? null);
      return {
        tenantId,
        tipo,
        producto: productoDeLinea(metaPrecio ?? null, tipo),
        concepto: (l.description ?? "").slice(0, 200),
        importeCentimos: (l.amount ?? 0) - descuento,
        moneda: l.currency ?? factura.currency ?? "eur",
        stripeRef: `${factura.id}:${l.id}`,
        cobradoAt: fecha,
      };
    })
    .filter((f) => f.importeCentimos !== 0);
  if (filas.length) await db.insert(cobros).values(filas).onConflictDoNothing();
}

/**
 * Devolucion de un cobro: resta en el panel de ventas (una fila negativa por devolucion).
 * Se apunta por cada reembolso nuevo del cargo, una sola vez (stripe_ref = id del reembolso).
 */
export async function registrarDevolucion(cargo: Stripe.Charge): Promise<string | null> {
  const customer = typeof cargo.customer === "string" ? cargo.customer : cargo.customer?.id;
  const tenantId = await cuentaDeCliente(customer, cargo.metadata);
  const reembolsos = cargo.refunds?.data ?? (await stripe().refunds.list({ charge: cargo.id, limit: 20 })).data;
  const filas = reembolsos
    .filter((r) => r.status === "succeeded" || r.status === "pending")
    .map((r) => ({
      tenantId,
      tipo: "devolucion",
      producto: "devolucion",
      concepto: (cargo.description ?? "Devolución").slice(0, 200),
      importeCentimos: -Math.abs(r.amount),
      moneda: r.currency ?? "eur",
      stripeRef: `devolucion:${r.id}`,
      cobradoAt: new Date(r.created * 1000),
    }));
  if (filas.length) await db.insert(cobros).values(filas).onConflictDoNothing();
  return tenantId;
}

/** Suscripcion a la que pertenece una factura (cambia de sitio segun la version de la API). */
function suscripcionDeFactura(factura: Stripe.Invoice): string | null {
  const f = factura as unknown as {
    subscription?: string | { id: string } | null;
    parent?: { subscription_details?: { subscription?: string | { id: string } | null } | null } | null;
  };
  const sub = f.subscription ?? f.parent?.subscription_details?.subscription ?? null;
  return typeof sub === "string" ? sub : sub?.id ?? null;
}

/** true si alguna linea de la factura es del acompanamiento (por los metadatos del precio). */
export function facturaDeAcompanamiento(factura: Pick<Stripe.Invoice, "lines">): boolean {
  const lineas = (factura.lines?.data ?? []) as unknown as Array<{
    price?: { metadata?: Stripe.Metadata } | null;
    pricing?: { price_details?: { price?: string | { metadata?: Stripe.Metadata } } } | null;
    metadata?: Stripe.Metadata;
  }>;
  return lineas.some((l) => {
    const p = l.pricing?.price_details?.price;
    const metaPrecio = l.price?.metadata ?? (typeof p === "object" ? p?.metadata : undefined);
    return metaPrecio?.plan === "acompanamiento" || l.metadata?.tipo === "acompanamiento";
  });
}

/**
 * Cuenta cuyo PLAN cobra esta factura. Las facturas del acompanamiento no cambian el
 * estado de pago del plan (devuelve null para ellas).
 */
async function cuentaDeFacturaDelPlan(factura: Stripe.Invoice): Promise<string | null> {
  const customer = typeof factura.customer === "string" ? factura.customer : factura.customer?.id;
  const tenantId = await cuentaDeCliente(customer);
  if (!tenantId) return null;
  if (facturaDeAcompanamiento(factura)) return null;
  const sub = suscripcionDeFactura(factura);
  if (sub) {
    const [c] = await db
      .select({ acomp: tenants.stripeAcompanamientoId, plan: tenants.stripeSubscriptionId })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);
    if (c?.acomp && c.acomp === sub) return null;
    // Una suscripcion que no es la del plan (y ya conocemos la del plan) no toca su estado.
    if (c?.plan && c.plan !== sub) return null;
  }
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
      if (sesion.metadata?.tipo === "recarga_analisis" && sesion.payment_status === "paid") {
        const t = sesion.metadata.tenantId;
        const n = Math.min(Math.max(Number(sesion.metadata.cantidad) || 1, 1), 10);
        if (t) {
          await db.update(tenants).set({ analisisExtra: sql`${tenants.analisisExtra} + ${n}`, updatedAt: new Date() }).where(eq(tenants.id, t));
          tenantId = t;
        }
        break;
      }
      if (sesion.metadata?.tipo === "recarga_respuestas" && sesion.payment_status === "paid") {
        const t = sesion.metadata.tenantId;
        if (t) {
          const { registrarRecargaManual } = await import("./recargas");
          await registrarRecargaManual(t, RECARGA_RESPUESTAS.cantidad, sesion.amount_total ?? (Number(sesion.metadata.precio) || 0) * 100, sesion.id);
          tenantId = t;
        }
        break;
      }
      if (sesion.metadata?.tipo === "montaje" && sesion.payment_status === "paid") {
        const t = sesion.metadata.tenantId;
        if (t) {
          await db.update(tenants).set({ montajeEstado: "pagado", montajePagadoAt: new Date(), updatedAt: new Date() }).where(eq(tenants.id, t));
          tenantId = t;
          await avisarMontajePagado(t);
        }
        break;
      }
      if (sesion.metadata?.origen === "web") {
        // Pago desde la web: la cuenta se crea cuando la persona pone su contrasena.
        const { registrarAltaDesdeSesion } = await import("./altas-web");
        await registrarAltaDesdeSesion(sesion);
      }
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
    case "charge.refunded": {
      try {
        tenantId = await registrarDevolucion(evento.data.object as Stripe.Charge);
      } catch (err) {
        console.error("[devolucion]", err instanceof Error ? err.message : err);
      }
      break;
    }
    case "invoice.payment_failed": {
      tenantId = await cuentaDeFacturaDelPlan(evento.data.object as Stripe.Invoice);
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
        // Aviso del dia 0 (correo + campana + movil); los siguientes los manda el barrido diario.
        const { avisarPrimerFallo } = await import("@/lib/impagos");
        await avisarPrimerFallo(tenantId).catch((err) => console.warn("[impagos]", err instanceof Error ? err.message : err));
      }
      break;
    }
    case "invoice.paid": {
      try {
        await registrarCobrosDeFactura(evento.data.object as Stripe.Invoice);
      } catch (err) {
        console.error("[cobros]", err instanceof Error ? err.message : err);
      }
      tenantId = await cuentaDeFacturaDelPlan(evento.data.object as Stripe.Invoice);
      if (tenantId) {
        await db
          .update(tenants)
          .set({ estadoPago: "activa", pagoFallidoDesde: null, avisoImpago: null, updatedAt: new Date() })
          .where(eq(tenants.id, tenantId));
        // Primer cobro mensual de verdad: se le ofrece pasar a trimestral (una sola vez).
        const factura = evento.data.object as Stripe.Invoice;
        if ((factura.amount_paid ?? 0) > 0) {
          const { ofrecerTrimestral } = await import("@/lib/trimestral");
          await ofrecerTrimestral(tenantId).catch((err) => console.warn("[trimestral]", err instanceof Error ? err.message : err));
        }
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
  "charge.refunded",
];

/** Aviso al equipo de la plataforma (cuenta principal) de que hay un montaje express por hacer. */
export async function avisarMontajePagado(tenantId: string): Promise<void> {
  try {
    const { resolveDefaultTenantId } = await import("@/lib/tenants");
    const { avisarAdministradores } = await import("@/lib/recargas");
    const principal = await resolveDefaultTenantId();
    const [c] = await db.select({ nombre: tenants.name }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    if (principal) {
      await avisarAdministradores(principal, {
        title: "Montaje express pagado",
        body: `${c?.nombre ?? "Una cuenta"} ha pagado el montaje: escribidle en menos de 24 h.`,
        url: "/admin",
        tag: `montaje-${tenantId}`,
      });
    }
  } catch (err) {
    console.error("[montaje] aviso", err instanceof Error ? err.message : err);
  }
}
