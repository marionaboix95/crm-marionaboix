import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { crearCheckoutRecarga, stripeConfigurado } from "@/lib/stripe";

export const dynamic = "force-dynamic";

/** Comprar analisis de conversaciones extra (pago unico). Solo admin de la cuenta. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  if (!stripeConfigurado()) {
    return NextResponse.json({ error: "Los pagos todavia no estan activos" }, { status: 503 });
  }
  const body = (await request.json().catch(() => null)) as { cantidad?: unknown } | null;
  const cantidad = typeof body?.cantidad === "number" ? body.cantidad : 1;
  const r = await crearCheckoutRecarga({ tenantId: auth.member.tenantId, email: auth.member.email, origen: request.nextUrl.origin, cantidad });
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
