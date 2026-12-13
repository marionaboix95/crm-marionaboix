import { NextResponse } from "next/server";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireMember } from "@/lib/api-auth";
import { ACOMPANAMIENTO, INCLUIDO_EN_PLANES, PLANES_CATALOGO, usoDelPlan } from "@/lib/planes";
import { stripeConfigurado } from "@/lib/stripe";
import { resumenLimites } from "@/lib/limites";
import { DIAS_PRUEBA, MONTAJE_EXPRESS, RECARGA_RESPUESTAS } from "../../../../config/planes";

export const dynamic = "force-dynamic";

/**
 * Plan de la cuenta activa, uso del mes, estado de pago y catalogo. El plan se contrata
 * con Stripe (/api/billing/checkout) o lo asigna la administradora (accesos gratis).
 */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const [uso, [cuenta], limites] = await Promise.all([
    usoDelPlan(auth.member.tenantId),
    db
      .select({ customer: tenants.stripeCustomerId, nota: tenants.cortesiaNota, solicitado: tenants.acompanamientoSolicitadoEn, recargaAuto: tenants.recargaAuto, recargaTope: tenants.recargaTopeMes, montaje: tenants.montajeEstado })
      .from(tenants)
      .where(eq(tenants.id, auth.member.tenantId))
      .limit(1),
    resumenLimites(auth.member.tenantId),
  ]);
  return NextResponse.json({
    ...uso,
    limitesCuenta: limites,
    catalogo: PLANES_CATALOGO,
    incluido: INCLUIDO_EN_PLANES,
    servicio: ACOMPANAMIENTO,
    acompanamientoSolicitado: Boolean(cuenta?.solicitado),
    diasPrueba: DIAS_PRUEBA,
    pagosActivos: stripeConfigurado(),
    tieneCliente: Boolean(cuenta?.customer),
    notaCortesia: cuenta?.nota ?? null,
    puedeGestionar: auth.member.role === "admin",
    recarga: { ...RECARGA_RESPUESTAS, auto: cuenta?.recargaAuto ?? false, tope: cuenta?.recargaTope ?? 1 },
    montaje: { ...MONTAJE_EXPRESS, estado: cuenta?.montaje ?? null },
  });
}
