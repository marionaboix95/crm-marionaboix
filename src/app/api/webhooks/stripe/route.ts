import { NextRequest, NextResponse } from "next/server";
import { procesarEventoStripe, stripe, stripeConfigurado, webhookStripeConfigurado } from "@/lib/stripe";

export const dynamic = "force-dynamic";

/**
 * Webhook de Stripe. Publico por el prefijo /api/webhooks: lo protege la firma
 * (STRIPE_WEBHOOK_SECRET). Sin firma valida no se toca nada (falla cerrado).
 */
export async function POST(request: NextRequest) {
  if (!stripeConfigurado() || !webhookStripeConfigurado()) {
    return NextResponse.json({ error: "Stripe no configurado" }, { status: 503 });
  }
  const firma = request.headers.get("stripe-signature");
  if (!firma) return NextResponse.json({ error: "Sin firma" }, { status: 400 });
  const cuerpo = await request.text();
  let evento;
  try {
    evento = stripe().webhooks.constructEvent(cuerpo, firma, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    return NextResponse.json({ error: "Firma invalida" }, { status: 400 });
  }
  try {
    const nuevo = await procesarEventoStripe(evento);
    return NextResponse.json({ ok: true, duplicado: !nuevo });
  } catch (err) {
    console.error("[stripe] error procesando", evento.type, err instanceof Error ? err.message : err);
    // 500 = Stripe lo reintenta mas tarde.
    return NextResponse.json({ error: "Error procesando el evento" }, { status: 500 });
  }
}
