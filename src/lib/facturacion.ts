import "server-only";
import type Stripe from "stripe";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { eq } from "drizzle-orm";
import { planPorId } from "@/lib/planes";
import { periodoDePrecio, precioDePlan, stripe, stripeConfigurado } from "@/lib/stripe";
import { PLANES_CATALOGO, RETENCION, type Periodo } from "../../config/planes";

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
  periodo: Periodo | null;
  /** Oferta de pasar a pago trimestral (tras el primer cobro mensual); null si no toca. */
  trimestral: { mensual3: number; trimestral: number; ahorro: number } | null;
  /** Plan inferior al que puede bajar (oferta para quedarse si le resulta caro); null si no hay. */
  planInferior: { id: string; nombre: string; precio: number; mensajesMes: number } | null;
  tarjeta: Tarjeta | null;
  facturas: FacturaResumen[];
  /** No se pudo leer Stripe en este momento (la pantalla avisa sin romperse). */
  errorStripe: boolean;
  /** Ofertas para quedarse: lo que ya tiene en marcha y lo que se le puede ofrecer. */
  retencion: EstadoRetencion;
}

export interface EstadoRetencion {
  /** La IA esta en modo pausa ahora mismo. */
  enPausa: boolean;
  /** Pausa programada o en curso: desde cuando y hasta cuando (vuelve sola a su plan). */
  pausaDesde: string | null;
  pausaHasta: string | null;
  /** Descuento para quedarse en curso: porcentaje y hasta cuando. */
  descuento: { porcentaje: number; hasta: string | null } | null;
  /** Ya uso su oferta (una por suscripcion): no se le vuelve a ofrecer. */
  usada: boolean;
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
      cuentasExtra: tenants.cuentasExtra,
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
    trimestral: null,
    planInferior: planInferiorDe(c?.plan, c?.cuentasExtra ?? 0),
    tarjeta: null,
    facturas: [],
    errorStripe: false,
    retencion: { enPausa: plan.id === "pausa", pausaDesde: null, pausaHasta: null, descuento: null, usada: false },
  };
  if (!base.pagosActivos || !c?.customer) return base;

  try {
    const s = stripe();
    const [sub, cliente, facturas] = await Promise.all([
      c.sub ? s.subscriptions.retrieve(c.sub, { expand: ["default_payment_method", "schedule", "discounts"] }).catch(() => null) : null,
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
      base.periodo = precio?.recurring ? periodoDePrecio(precio) : null;
      base.tarjeta = tarjetaDe(sub.default_payment_method);
      base.retencion = leerRetencion(sub, base.retencion.enPausa);
    }
    if (!base.tarjeta && cliente && !("deleted" in cliente && cliente.deleted)) {
      base.tarjeta = tarjetaDe((cliente as Stripe.Customer).invoice_settings?.default_payment_method);
    }
    // Pago trimestral: se ofrece con el plan ya cobrado al menos una vez, en mensual y sin
    // cambios programados (pausa) ni descuento para quedarse en marcha.
    const yaCobrado = (facturas?.data ?? []).some((f) => f.status === "paid" && (f.amount_paid ?? 0) > 0);
    if (sub && yaCobrado && base.estado === "activa" && base.periodo === "mensual" && !sub.schedule && !base.retencion.descuento) {
      const { importesTrimestre } = await import("@/lib/trimestral");
      base.trimestral = importesTrimestre(plan.id, c.cuentasExtra ?? 0);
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

// ---------------------------------------------------------------------------------------
// Ofertas para quedarse (decision de Mariona, 13 dic 2026; ver specs/goodwood/retencion.md)
//
// Al pedir la baja se ofrece UNA cosa segun el motivo, como hacen las apps del sector:
//   - "no lo uso" o "es temporal" -> MODO PAUSA: la IA deja de contestar y todo se guarda,
//     por 1,99 €/mes durante 3 meses como maximo; despues vuelve SOLA a su plan.
//   - "me resulta caro" -> BAJAR al plan inferior (desde el 14 dic 2026, con el plan Inicio
//     siempre hay uno salvo en Inicio). Es lo que mejor retiene sin regalar margen.
//   - el resto (resultados, configurar, otra herramienta, otro), o caro sin plan inferior
//     -> 30 % de descuento durante 3 meses. El descuento va siempre el ultimo.
// Una sola oferta por suscripcion: se apunta en los metadatos de Stripe
// (`retencion_usada`), asi no hace falta tocar la base y vale tambien si cambia de plan.
// Solo para planes mensuales (el anual ya lleva 2 meses gratis).
// ---------------------------------------------------------------------------------------

const CUPON_RETENCION = `settervia_quedate_${RETENCION.descuento.porcentaje}_${RETENCION.descuento.meses}m`;

function leerRetencion(sub: Stripe.Subscription, enPausa: boolean): EstadoRetencion {
  const r: EstadoRetencion = { enPausa, pausaDesde: null, pausaHasta: null, descuento: null, usada: Boolean(sub.metadata?.retencion_usada) };
  const desc = (sub.discounts ?? []).find(
    (d): d is Stripe.Discount => typeof d !== "string" && couponDe(d) === CUPON_RETENCION
  );
  if (desc) r.descuento = { porcentaje: RETENCION.descuento.porcentaje, hasta: desc.end ? new Date(desc.end * 1000).toISOString() : null };
  const sch = sub.schedule && typeof sub.schedule !== "string" ? sub.schedule : null;
  if (sch && sch.metadata?.retencion === "pausa" && ["not_started", "active"].includes(sch.status)) {
    const fase = sch.phases.find((f) => f.metadata?.fase === "pausa");
    if (fase) {
      r.pausaDesde = new Date(fase.start_date * 1000).toISOString();
      r.pausaHasta = new Date(fase.end_date * 1000).toISOString();
    }
  }
  return r;
}

function couponDe(d: Stripe.Discount): string | null {
  const src = (d as unknown as { source?: { coupon?: string | { id: string } } }).source;
  const c = src?.coupon ?? (d as unknown as { coupon?: string | { id: string } }).coupon;
  return typeof c === "string" ? c : c?.id ?? null;
}

type SubDe =
  | { error: string }
  | { c: { sub: string | null; estado: string; cortesia: boolean; plan: string }; sub: Stripe.Subscription };

async function suscripcionDe(tenantId: string): Promise<SubDe> {
  const [c] = await db
    .select({ sub: tenants.stripeSubscriptionId, estado: tenants.estadoPago, cortesia: tenants.cortesia, plan: tenants.plan })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!c || c.cortesia) return { error: "Este plan no tiene suscripcion" };
  if (!c.sub || !SUSCRITA.includes(c.estado)) return { error: "No tienes ninguna suscripcion activa" };
  if (!stripeConfigurado()) return { error: "Los pagos todavia no estan activos" };
  const sub = await stripe().subscriptions.retrieve(c.sub);
  return { c, sub };
}

function lineaDelPlan(sub: Stripe.Subscription) {
  return sub.items.data.find((i) => i.price?.metadata?.plan && i.price.metadata.plan !== "cuenta_extra") ?? sub.items.data[0];
}

/** Comprueba que se le puede hacer una oferta (una por suscripcion, plan mensual, sin baja pedida). */
function puedeOferta(sub: Stripe.Subscription): string | null {
  if (sub.metadata?.retencion_usada) return "Ya usaste tu oferta para quedarte";
  const periodo = periodoDePrecio(lineaDelPlan(sub)?.price);
  if (periodo === "anual") return "El pago anual ya lleva 2 meses gratis";
  if (periodo === "trimestral") return "El pago trimestral ya lleva un 10 % menos";
  if (sub.schedule) return "Tu suscripcion ya tiene un cambio programado";
  return null;
}

async function asegurarCupon(): Promise<string> {
  const s = stripe();
  try {
    await s.coupons.retrieve(CUPON_RETENCION);
  } catch {
    await s.coupons.create({
      id: CUPON_RETENCION,
      name: `Quédate: ${RETENCION.descuento.porcentaje} % durante ${RETENCION.descuento.meses} meses`,
      percent_off: RETENCION.descuento.porcentaje,
      duration: "repeating",
      duration_in_months: RETENCION.descuento.meses,
    });
  }
  return CUPON_RETENCION;
}

/**
 * Plan al que puede bajar quien dice que le resulta caro: el inmediatamente inferior. Si ese
 * plan no admite cuentas extra (Inicio) y tiene alguna, no hay plan inferior posible.
 */
export function planInferiorDe(planId: string | null | undefined, cuentasExtra: number): ResumenFacturacion["planInferior"] {
  const i = PLANES_CATALOGO.findIndex((p) => p.id === planId);
  if (i <= 0) return null;
  const p = PLANES_CATALOGO[i - 1];
  if (p.extras === false && cuentasExtra > 0) return null;
  return { id: p.id, nombre: p.nombre, precio: p.precio, mensajesMes: p.mensajesMes };
}

/**
 * Oferta para quedarse si le resulta caro: bajar al plan inferior en vez de irse. El precio
 * nuevo se cobra desde la proxima renovacion (sin devoluciones ni cargos ahora) y los limites
 * del plan nuevo se aplican ya. Cuenta como su oferta para quedarse (una por suscripcion).
 */
export async function bajarDePlan(tenantId: string): Promise<{ ok: true; plan: string } | { error: string }> {
  const r = await suscripcionDe(tenantId);
  if ("error" in r) return { error: r.error };
  const no = puedeOferta(r.sub);
  if (no) return { error: no };
  const [t] = await db.select({ extra: tenants.cuentasExtra }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  const inferior = planInferiorDe(r.c.plan, t?.extra ?? 0);
  if (!inferior) return { error: "No hay un plan más pequeño para tu cuenta" };
  const precio = await precioDePlan(inferior.id, "mensual");
  if (!precio) return { error: "Ese plan todavia no esta disponible (sincroniza los precios)" };
  const linea = lineaDelPlan(r.sub);
  if (!linea) return { error: "No se pudo leer tu plan actual" };
  await stripe().subscriptions.update(r.sub.id, {
    items: [{ id: linea.id, price: precio, quantity: 1 }],
    proration_behavior: "none",
    cancel_at_period_end: false,
    metadata: { retencion_usada: "bajar", retencion_fecha: new Date().toISOString().slice(0, 10) },
  });
  return { ok: true, plan: inferior.nombre };
}

/**
 * Acepta el descuento: 30 % en los 3 proximos cobros (o los 3 primeros, si esta en la
 * prueba). Si habia pedido la baja, se anula: aceptar la oferta es quedarse.
 */
export async function aceptarDescuento(tenantId: string): Promise<{ ok: true } | { error: string }> {
  const r = await suscripcionDe(tenantId);
  if ("error" in r) return { error: r.error };
  const no = puedeOferta(r.sub);
  if (no) return { error: no };
  const cupon = await asegurarCupon();
  await stripe().subscriptions.update(r.sub.id, {
    discounts: [{ coupon: cupon }],
    cancel_at_period_end: false,
    metadata: { retencion_usada: "descuento", retencion_fecha: new Date().toISOString().slice(0, 10) },
  });
  return { ok: true };
}

/**
 * Modo pausa: hasta el final del periodo ya pagado todo sigue igual; despues, `meses`
 * meses a 1,99 € con la IA parada y todo guardado; al acabar, vuelve sola a su plan
 * (con el precio que tenia). Se hace con un calendario de Stripe (subscription schedule),
 * asi el cambio lo ejecuta Stripe aunque nadie entre en la app.
 */
export async function activarPausa(tenantId: string, meses: number): Promise<{ ok: true; desde: string; hasta: string } | { error: string }> {
  const n = Math.max(1, Math.min(Math.round(meses), RETENCION.pausa.meses));
  const r = await suscripcionDe(tenantId);
  if ("error" in r) return { error: r.error };
  if (r.c.estado !== "activa") return { error: "La pausa se puede activar cuando tu plan ya esta en marcha" };
  const no = puedeOferta(r.sub);
  if (no) return { error: no };
  const precioPausa = await precioDePlan("pausa");
  if (!precioPausa) return { error: "El modo pausa todavia no esta disponible (sincroniza los precios)" };

  const s = stripe();
  const linea = lineaDelPlan(r.sub);
  const fin = (linea as unknown as { current_period_end?: number })?.current_period_end;
  if (!linea?.price || !fin) return { error: "No se pudo leer tu periodo actual" };
  const actuales = r.sub.items.data.map((i) => ({ price: i.price.id, quantity: i.quantity ?? 1 }));

  const sch = await s.subscriptionSchedules.create({ from_subscription: r.sub.id });
  const inicio = sch.phases[0]?.start_date ?? Math.floor(Date.now() / 1000);
  await s.subscriptionSchedules.update(sch.id, {
    end_behavior: "release",
    metadata: { retencion: "pausa", tenant: tenantId },
    phases: [
      { items: actuales, start_date: inicio, end_date: fin, metadata: { fase: "actual" } },
      {
        items: [{ price: precioPausa, quantity: 1 }],
        duration: { interval: "month", interval_count: n },
        proration_behavior: "none",
        metadata: { fase: "pausa" },
      },
      // Vuelta: su plan de antes (las cuentas extra tambien), un periodo y luego sigue sola.
      { items: actuales, duration: { interval: "month", interval_count: 1 }, proration_behavior: "none", metadata: { fase: "vuelta" } },
    ],
  });
  await s.subscriptions.update(r.sub.id, {
    cancel_at_period_end: false,
    metadata: { retencion_usada: "pausa", retencion_fecha: new Date().toISOString().slice(0, 10) },
  });
  const hasta = new Date(fin * 1000);
  hasta.setUTCMonth(hasta.getUTCMonth() + n);
  return { ok: true, desde: new Date(fin * 1000).toISOString(), hasta: hasta.toISOString() };
}

/**
 * Salir de la pausa ya (o anularla antes de que empiece). Si ya estaba en pausa, vuelve a
 * su plan desde hoy y Stripe cobra la parte proporcional; si aun no habia empezado, no
 * cambia nada del cobro.
 */
export async function salirDePausa(tenantId: string): Promise<{ ok: true } | { error: string }> {
  const r = await suscripcionDe(tenantId);
  if ("error" in r) return { error: r.error };
  const s = stripe();
  const schId = typeof r.sub.schedule === "string" ? r.sub.schedule : r.sub.schedule?.id;
  if (!schId) return { error: "No tienes ninguna pausa programada" };
  const sch = await s.subscriptionSchedules.retrieve(schId);
  if (sch.metadata?.retencion !== "pausa") return { error: "No tienes ninguna pausa programada" };
  const vuelta = sch.phases.find((f) => f.metadata?.fase === "vuelta" || f.metadata?.fase === "actual");
  await s.subscriptionSchedules.release(schId);
  const lineaPausa = r.sub.items.data.find((i) => i.price?.metadata?.plan === "pausa");
  if (lineaPausa && vuelta) {
    // Esta en pausa: se cambia la linea por su plan de antes, cobrando la parte proporcional.
    const items: Stripe.SubscriptionUpdateParams.Item[] = [
      ...r.sub.items.data.map((i) => ({ id: i.id, deleted: true as const })),
      ...vuelta.items.map((i) => ({ price: typeof i.price === "string" ? i.price : i.price.id, quantity: i.quantity ?? 1 })),
    ];
    await s.subscriptions.update(r.sub.id, { items, proration_behavior: "always_invoice" });
  }
  return { ok: true };
}
