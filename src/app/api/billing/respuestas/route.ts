import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { crearCheckoutRespuestas, stripeConfigurado } from "@/lib/stripe";
import { usoDelPlan } from "@/lib/planes";
import { precioRecarga } from "../../../../../config/planes";

export const dynamic = "force-dynamic";

/** Comprar 1.000 respuestas extra para este mes (pago unico, precio segun el plan). Solo admin de la cuenta. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  if (!stripeConfigurado()) return NextResponse.json({ error: "Los pagos todavia no estan activos" }, { status: 503 });
  // El precio depende del plan (de la cuenta principal, que es la que paga).
  const { plan } = await usoDelPlan(auth.member.tenantId);
  const precio = precioRecarga(plan.id);
  if (precio === null) return NextResponse.json({ error: "Tu plan no permite recargas: elige un plan" }, { status: 400 });
  const r = await crearCheckoutRespuestas({ tenantId: auth.member.tenantId, email: auth.member.email, origen: request.nextUrl.origin, precio });
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
