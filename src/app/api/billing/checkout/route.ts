import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { MONTAJE_EXPRESS } from "../../../../../config/planes";
import { crearCheckout, crearCheckoutAcompanamiento, crearCheckoutMontaje, stripeConfigurado } from "@/lib/stripe";
import { usoDelPlan } from "@/lib/planes";

export const dynamic = "force-dynamic";

/** Contratar un plan: devuelve la pagina de pago de Stripe. Solo admin de la cuenta. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  if (!stripeConfigurado()) {
    return NextResponse.json({ error: "Los pagos todavia no estan activos" }, { status: 503 });
  }
  const body = (await request.json().catch(() => null)) as { plan?: unknown; periodo?: unknown } | null;
  const plan = typeof body?.plan === "string" ? body.plan : "";
  const uso = await usoDelPlan(auth.member.tenantId);

  // Montaje express: pago unico, con o sin plan.
  if (plan === "montaje") {
    if (!MONTAJE_EXPRESS.activo) return NextResponse.json({ error: "El montaje express ya no esta disponible" }, { status: 400 });
    const r = await crearCheckoutMontaje({ tenantId: auth.member.tenantId, email: auth.member.email, origen: request.nextUrl.origin });
    return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
  }

  // El acompanamiento es un servicio aparte: se contrata con o sin plan de pago.
  if (plan === "acompanamiento") {
    if (uso.acompanamiento) return NextResponse.json({ error: "Ya tienes el acompanamiento" }, { status: 400 });
    const r = await crearCheckoutAcompanamiento({
      tenantId: auth.member.tenantId,
      email: auth.member.email,
      origen: request.nextUrl.origin,
    });
    return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
  }

  if (uso.plan.id === "interno" || uso.facturacion.cortesia) {
    return NextResponse.json({ error: "Esta cuenta no necesita pagar" }, { status: 400 });
  }
  if (uso.plan.id === "pausa") {
    return NextResponse.json(
      { error: "Estas en modo pausa: pulsa «Volver ya a mi plan» en Configuracion › Plan y facturacion" },
      { status: 400 }
    );
  }
  if (["prueba", "activa", "impago"].includes(uso.facturacion.estado)) {
    return NextResponse.json(
      { error: "Ya tienes una suscripcion. Cambia de plan desde Gestionar pago." },
      { status: 400 }
    );
  }
  const r = await crearCheckout({
    tenantId: auth.member.tenantId,
    email: auth.member.email,
    plan,
    origen: request.nextUrl.origin,
    periodo: body?.periodo === "anual" ? "anual" : "mensual",
  });
  return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
}
