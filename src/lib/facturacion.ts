import "server-only";
import type Stripe from "stripe";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { eq } from "drizzle-orm";
import { planPorId } from "@/lib/planes";
import { stripe, stripeConfigurado } from "@/lib/stripe";

/**
 * Configuracion > Plan y facturacion. Junta lo que guarda la base (estado de pago, plan,
 * fin del periodo) con lo que solo sabe Stripe (baja pedida, tarjeta, facturas, proximo cobro).
 * Sin Stripe configurado devuelve lo de la base y `pagosActivos: false`: la pantalla
 * funciona igual y explica que los pagos se activan pronto.
 */

export const MOTIVOS_BAJA = [
  { id: "caro", texto: "Me resulta caro" },
  { id: "no_uso", texto: "No lo estoy usando" },
  { id: "resultados", texto: "No me da los resultados que esperaba" },
  { id: "configurar", texto: "Me cuesta configurarlo" },
  { id: "otra_herramienta", texto: "Me voy a otra herramienta" },
  { id: "temporal", texto: "Es algo temporal, volvere" },
  { id: "otro", texto: "Otro motivo" },
] as const;

export type MotivoBaja = (typeof MOTIVOS_BAJA)[number]["id"];

export function esMotivoBaja(x: unknown): x is MotivoBaja {
  return typeof x === "string" && MOTIVOS_BAJA.some((m) => m.id === x);
}

export interface Tarjeta {
  marca: string;
  ultimos4: string;
  caduca: string;
}

export interface FacturaResumen {
  id: string;
  numero: string | null;
  fecha: string;
  importe: number;
  moneda: string;
  estado: string;
  enlace: string | null;
  pdf: string | null;
}

export interface ResumenFacturacion {
  pagosActivos: boolean;
  plan: { id: string; nombre: string };
  /** sin_suscripcion | prueba | activa | impago | pausada | cancelada */
  estado: string;
  cortesia: boolean;
  suscrita: boolean;
  cancelaAlFinal: boolean;
  /** Fin de la prueba o del periodo pagado (ISO), si lo hay. */
  hasta: string | null;
  /** Importe del siguiente cobro en euros (sin IVA), si Stripe lo sabe. */
  proximoImporte: number | null;
  periodo: "mensual" | "anual" | null;
  tarjeta: Tarjeta | null;
  facturas: FacturaResumen[];
  /** No se pudo leer Stripe en este momento (la pantalla avisa sin romperse). */
  errorStripe: boolean;
}

const SUSCRITA = ["prueba", "activa", "impago", "pausada"];

function tarjetaDe(pm: string | Stripe.PaymentMethod | null | undefined): Tarjeta | null {
  if (!pm || typeof pm === "string" || !pm.card) return null;
  const mes = String(pm.card.exp_month).padStart(2, "0");
  return { marca: pm.card.brand, ultimos4: pm.card.last4, caduca: `${mes}/${String(pm.card.exp_year).slice(-2)}` };
}

export async function resumenFacturacion(tenantId: string): Promise<ResumenFacturacion> {
  const [c] = await db
    .select({
      plan: tenants.plan,
      estado: tenants.estadoPago,
      cortesia: tenants.cortesia,
      customer: tenants.stripeCustomerId,
      sub: tenants.stripeSubscriptionId,
      hasta: tenants.suscripcionHasta,
    })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  const plan = planPorId(c?.plan);
  const base: ResumenFacturacion = {
    pagosActivos: stripeConfigurado(),
    plan: { id: plan.id, nombre: plan.nombre },
    estado: c?.estado ?? "sin_suscripcion",
    cortesia: Boolean(c?.cortesia),
    suscrita: SUSCRITA.includes(c?.estado ?? ""),
    cancelaAlFinal: false,
    hasta: c?.hasta ? c.hasta.toISOString() : null,
    proximoImporte: null,
    periodo: null,
    tarjeta: null,
    facturas: [],
    errorStripe: false,
  };
  if (!base.pagosActivos || !c?.customer) return base;

  try {
    const s = stripe();
    const [sub, cliente, facturas] = await Promise.all([
      c.sub ? s.subscriptions.retrieve(c.sub, { expand: ["default_payment_method"] }).catch(() => null) : null,
      s.customers.retrieve(c.customer, { expand: ["invoice_settings.default_payment_method"] }).catch(() => null),
      s.invoices.list({ customer: c.customer, limit: 12 }).catch(() => null),
    ]);
    if (sub) {
      const item = sub.items.data[0];
      const fin = (item as unknown as { current_period_end?: number })?.current_period_end ?? sub.trial_end ?? null;
      base.hasta = fin ? new Date(fin * 1000).toISOString() : base.hasta;
      base.cancelaAlFinal = Boolean(sub.cancel_at_period_end || sub.cancel_at);
      const precio = item?.price;
      // Suma de todas las lineas: el plan y, si las hay, las cuentas extra.
      const total = sub.items.data.reduce((t, i) => t + (i.price?.unit_amount ?? 0) * (i.quantity ?? 1), 0);
      base.proximoImporte = precio?.unit_amount != null ? total / 100 : null;
      base.periodo = precio?.recurring?.interval === "year" ? "anual" : precio?.recurring ? "mensual" : null;
      base.tarjeta = tarjetaDe(sub.default_payment_method);
    }
    if (!base.tarjeta && cliente && !("deleted" in cliente && cliente.deleted)) {
      base.tarjeta = tarjetaDe((cliente as Stripe.Customer).invoice_settings?.default_payment_method);
    }
    base.facturas = (facturas?.data ?? [])
      .filter((f) => f.status !== "draft")
      .map((f) => ({
        id: f.id ?? "",
        numero: f.number ?? null,
        fecha: new Date(f.created * 1000).toISOString(),
        importe: (f.total ?? 0) / 100,
        moneda: f.currency,
        estado: f.status ?? "",
        enlace: f.hosted_invoice_url ?? null,
        pdf: f.invoice_pdf ?? null,
      }));
  } catch {
    base.errorStripe = true;
  }
  return base;
}

/**
 * Baja: la suscripcion sigue hasta el final de la prueba o del periodo pagado y entonces
 * Stripe la cancela sin cobrar nada mas. Durante la prueba, eso significa que el primer
 * cobro no llega a hacerse.
 */
export async function pedirBaja(
  tenantId: string,
  motivo: MotivoBaja,
  comentario: string | null
): Promise<{ ok: true; hasta: string | null } | { error: string }> {
  const [c] = await db
    .select({ sub: tenants.stripeSubscriptionId, estado: tenants.estadoPago, cortesia: tenants.cortesia })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!c || c.cortesia) return { error: "Este plan no tiene suscripcion que cancelar" };
  if (!SUSCRITA.includes(c.estado) || !c.sub) return { error: "No tienes ninguna suscripcion activa" };
  if (!stripeConfigurado()) return { error: "Los pagos todavia no estan activos" };

  const sub = await stripe().subscriptions.update(c.sub, {
    cancel_at_period_end: true,
    cancellation_details: { feedback: feedbackStripe(motivo), comment: comentario?.slice(0, 500) || undefined },
  });
  const item = sub.items.data[0];
  const fin = (item as unknown as { current_period_end?: number })?.current_period_end ?? sub.trial_end ?? null;
  // La baja y su motivo viven en Stripe (cancel_at_period_end y cancellation_details):
  // asi tambien cuenta si la hace desde el portal, y no hace falta tocar la base.
  if (fin) {
    await db.update(tenants).set({ suscripcionHasta: new Date(fin * 1000), updatedAt: new Date() }).where(eq(tenants.id, tenantId));
  }
  return { ok: true, hasta: fin ? new Date(fin * 1000).toISOString() : null };
}

/** Deshace la baja mientras la suscripcion sigue viva: todo vuelve a como estaba. */
export async function anularBaja(tenantId: string): Promise<{ ok: true } | { error: string }> {
  const [c] = await db
    .select({ sub: tenants.stripeSubscriptionId, estado: tenants.estadoPago })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!c?.sub || !SUSCRITA.includes(c.estado)) return { error: "La suscripcion ya termino: elige un plan para volver" };
  if (!stripeConfigurado()) return { error: "Los pagos todavia no estan activos" };
  await stripe().subscriptions.update(c.sub, { cancel_at_period_end: false });
  return { ok: true };
}

function feedbackStripe(m: MotivoBaja): Stripe.SubscriptionUpdateParams.CancellationDetails.Feedback {
  switch (m) {
    case "caro":
      return "too_expensive";
    case "no_uso":
    case "temporal":
      return "unused";
    case "resultados":
      return "low_quality";
    case "configurar":
      return "too_complex";
    case "otra_herramienta":
      return "switched_service";
    default:
      return "other";
  }
}
