import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { billingPrecios } from "@/db/schema";
import { requireSuperadmin } from "@/lib/api-auth";
import {
  EVENTOS_STRIPE,
  sincronizarPrecios,
  stripe,
  stripeConfigurado,
  urlApp,
  webhookStripeConfigurado,
} from "@/lib/stripe";

export const dynamic = "force-dynamic";

/** Estado de la conexion con Stripe (panel de administradora). */
export async function GET(request: NextRequest) {
  const auth = await requireSuperadmin();
  if ("response" in auth) return auth.response;
  const precios = await db.select().from(billingPrecios);
  return NextResponse.json({
    clave: stripeConfigurado(),
    webhook: webhookStripeConfigurado(),
    impuestos: process.env.STRIPE_TAX === "true",
    modoPrueba: (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_test_"),
    precios: precios.length,
    urlWebhook: `${urlApp(request.nextUrl.origin)}/api/webhooks/stripe`,
  });
}

/**
 * Acciones: { accion: "precios" } crea productos y precios segun config/planes.ts;
 * { accion: "webhook" } crea el webhook en Stripe y devuelve su secreto UNA vez, para
 * pegarlo en Vercel como STRIPE_WEBHOOK_SECRET.
 */
export async function POST(request: NextRequest) {
  const auth = await requireSuperadmin();
  if ("response" in auth) return auth.response;
  if (!stripeConfigurado()) {
    return NextResponse.json({ error: "Falta STRIPE_SECRET_KEY en Vercel" }, { status: 400 });
  }
  const body = (await request.json().catch(() => null)) as { accion?: unknown } | null;
  try {
    if (body?.accion === "precios") {
      return NextResponse.json({ ok: true, ...(await sincronizarPrecios()) });
    }
    if (body?.accion === "webhook") {
      const url = `${urlApp(request.nextUrl.origin)}/api/webhooks/stripe`;
      const existentes = await stripe().webhookEndpoints.list({ limit: 100 });
      const ya = existentes.data.find((w) => w.url === url && w.status === "enabled");
      if (ya) {
        // Si se han añadido eventos nuevos (p. ej. devoluciones), se ponen al dia sin cambiar el secreto.
        const faltan = EVENTOS_STRIPE.some((e) => !ya.enabled_events.includes(e) && !ya.enabled_events.includes("*"));
        if (faltan) await stripe().webhookEndpoints.update(ya.id, { enabled_events: EVENTOS_STRIPE });
        return NextResponse.json({ ok: true, yaExistia: true, actualizado: faltan });
      }
      const w = await stripe().webhookEndpoints.create({
        url,
        enabled_events: EVENTOS_STRIPE,
        description: "CRM Settervia (cobros)",
      });
      return NextResponse.json({ ok: true, secreto: w.secret });
    }
  } catch (err) {
    return NextResponse.json(
      { error: `Stripe respondio: ${err instanceof Error ? err.message : "error"}` },
      { status: 502 }
    );
  }
  return NextResponse.json({ error: "Accion desconocida" }, { status: 400 });
}
