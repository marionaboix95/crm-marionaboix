import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { crearPortal, stripeConfigurado } from "@/lib/stripe";

export const dynamic = "force-dynamic";

/** Portal de Stripe: tarjeta, facturas, cambiar o cancelar el plan. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  if (!stripeConfigurado()) {
    return NextResponse.json({ error: "Los pagos todavia no estan activos" }, { status: 503 });
  }
  const r = await crearPortal(auth.member.tenantId, request.nextUrl.origin);
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
