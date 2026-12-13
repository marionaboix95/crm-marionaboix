import "server-only";
import type Stripe from "stripe";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import { CUENTA_EXTRA, DESCUENTO_TRIMESTRAL, PLANES_CATALOGO, precioTrimestral } from "../../config/planes";
import { avisarAdministradores } from "@/lib/recargas";
import { enviarCorreo, htmlCorreo } from "@/lib/correo";

/**
 * Pago trimestral (spec: specs/goodwood/plan-precios.md). No se vende en la web: se ofrece
 * UNA vez, justo despues del primer cobro mensual, que es cuando mas funciona en las marcas
 * de suscripcion. Si acepta, la suscripcion pasa a cobrarse cada 3 meses con un 10 % menos:
 * se cobra hoy el trimestre y se descuenta lo que quedaba del mes ya pagado.
 */

const eur = (n: number) => `${n.toLocaleString("es-ES", { maximumFractionDigits: 2 })} €`;

/** Lo que pagaria cada 3 meses en mensual y en trimestral (plan + cuentas extra). */
export function importesTrimestre(planId: string, cuentasExtra: number): { mensual3: number; trimestral: number; ahorro: number } | null {
  const p = PLANES_CATALOGO.find((x) => x.id === planId);
  if (!p) return null;
  const extras = Math.max(0, cuentasExtra);
  const mensual3 = (p.precio + extras * CUENTA_EXTRA.precio) * 3;
  const trimestral = precioTrimestral(p) + extras * precioTrimestral({ precio: CUENTA_EXTRA.precio });
  return { mensual3, trimestral, ahorro: mensual3 - trimestral };
}

/** Tras el primer cobro mensual: aviso (campana, movil y correo) con la oferta. Una sola vez. */
export async function ofrecerTrimestral(tenantId: string): Promise<boolean> {
  const [c] = await db
    .select({ plan: tenants.plan, periodo: tenants.periodo, extra: tenants.cuentasExtra, principal: tenants.cuentaPrincipalId, cortesia: tenants.cortesia })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!c || c.cortesia || c.principal || c.periodo !== "mensual") return false;
  const imp = importesTrimestre(c.plan, c.extra);
  if (!imp) return false;
  const marcada = await db
    .update(tenants)
    .set({ ofertaTrimestralEn: new Date() })
    .where(and(eq(tenants.id, tenantId), isNull(tenants.ofertaTrimestralEn)))
    .returning({ id: tenants.id });
  if (!marcada.length) return false;

  const asunto = `Pásate a pago trimestral y ahórrate un ${DESCUENTO_TRIMESTRAL} %`;
  const parrafos = [
    "Gracias por seguir con Settervia. Ya tienes tu primer mes en marcha.",
    `Si te pasas a pago cada 3 meses, pagas ${eur(imp.trimestral)} en vez de ${eur(imp.mensual3)}: te ahorras ${eur(imp.ahorro)} cada trimestre, con el mismo plan y sin permanencia.`,
    "Se hace con un botón desde «Plan y facturación» y descontamos lo que te quede del mes que ya has pagado.",
  ];
  await avisarAdministradores(tenantId, {
    title: asunto,
    body: `${eur(imp.trimestral)} cada 3 meses en vez de ${eur(imp.mensual3)}.`,
    url: "/settings/facturacion",
    tag: "oferta-trimestral",
    kind: "system",
  });
  const baseUrl = (process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
  const { correosDeAdministradoras } = await import("@/lib/impagos");
  await enviarCorreo({
    para: await correosDeAdministradoras(tenantId),
    asunto,
    html: htmlCorreo({ titulo: asunto, parrafos, boton: baseUrl ? { texto: "Pasarme a trimestral", url: `${baseUrl}/settings/facturacion` } : undefined }),
    texto: [...parrafos, baseUrl ? `${baseUrl}/settings/facturacion` : ""].filter(Boolean).join("\n\n"),
  });
  return true;
}

/**
 * Cambia la suscripcion a pago trimestral: el plan y las cuentas extra a sus precios de 3
 * meses. Se cobra hoy el trimestre, descontando la parte no usada del mes pagado.
 */
export async function pasarATrimestral(tenantId: string): Promise<{ ok: true } | { error: string }> {
  const { stripe, stripeConfigurado, precioDePlan, periodoDePrecio } = await import("@/lib/stripe");
  if (!stripeConfigurado()) return { error: "Los pagos todavia no estan activos" };
  const [c] = await db
    .select({ sub: tenants.stripeSubscriptionId, estado: tenants.estadoPago, cortesia: tenants.cortesia })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!c?.sub || c.cortesia) return { error: "No tienes ninguna suscripcion" };
  if (c.estado !== "activa") return { error: "Se puede cambiar cuando tu plan ya esta en marcha y al dia" };
  const s = stripe();
  const sub = await s.subscriptions.retrieve(c.sub);
  if (sub.schedule) return { error: "Tu suscripcion ya tiene un cambio programado" };
  const items: Stripe.SubscriptionUpdateParams.Item[] = [];
  for (const i of sub.items.data) {
    if (periodoDePrecio(i.price) !== "mensual") return { error: "Tu plan ya no es mensual" };
    const plan = i.price?.metadata?.plan;
    if (!plan || plan === "pausa") return { error: "Ahora mismo no se puede cambiar el pago de tu plan" };
    const precio = await precioDePlan(plan, "trimestral");
    if (!precio) return { error: "El pago trimestral todavia no esta disponible (sincroniza los precios)" };
    items.push({ id: i.id, price: precio, quantity: i.quantity ?? 1 });
  }
  await s.subscriptions.update(sub.id, {
    items,
    billing_cycle_anchor: { type: "now" },
    proration_behavior: "always_invoice",
    metadata: { ...sub.metadata, trimestral_desde: new Date().toISOString().slice(0, 10) },
  });
  return { ok: true };
}
