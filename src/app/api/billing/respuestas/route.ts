import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { crearCheckoutRespuestas, stripeConfigurado } from "@/lib/stripe";

export const dynamic = "force-dynamic";

/** Comprar 1.000 respuestas extra para este mes (pago unico). Solo admin de la cuenta. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  if (!stripeConfigurado()) return NextResponse.json({ error: "Los pagos todavia no estan activos" }, { status: 503 });
  const r = await crearCheckoutRespuestas({ tenantId: auth.member.tenantId, email: auth.member.email, origen: request.nextUrl.origin });
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
