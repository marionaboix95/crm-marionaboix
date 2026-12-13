import { NextResponse } from "next/server";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireMember } from "@/lib/api-auth";
import { MODALIDADES, PLANES_CATALOGO, usoDelPlan } from "@/lib/planes";
import { stripeConfigurado } from "@/lib/stripe";
import { DIAS_PRUEBA } from "../../../../config/planes";

export const dynamic = "force-dynamic";

/**
 * Plan de la cuenta activa, uso del mes, estado de pago y catalogo. El plan se contrata
 * con Stripe (/api/billing/checkout) o lo asigna la administradora (accesos gratis).
 */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const [uso, [cuenta]] = await Promise.all([
    usoDelPlan(auth.member.tenantId),
    db
      .select({ customer: tenants.stripeCustomerId, nota: tenants.cortesiaNota })
      .from(tenants)
      .where(eq(tenants.id, auth.member.tenantId))
      .limit(1),
  ]);
  return NextResponse.json({
    ...uso,
    catalogo: PLANES_CATALOGO,
    modalidades: MODALIDADES,
    diasPrueba: DIAS_PRUEBA,
    pagosActivos: stripeConfigurado(),
    tieneCliente: Boolean(cuenta?.customer),
    notaCortesia: cuenta?.nota ?? null,
    puedeGestionar: auth.member.role === "admin",
  });
}
