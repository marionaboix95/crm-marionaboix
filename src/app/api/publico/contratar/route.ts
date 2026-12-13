import { MONTAJE_EXPRESS } from "../../../../../config/planes";
import { NextRequest, NextResponse } from "next/server";
import { stripeConfigurado } from "@/lib/stripe";
import { crearCheckoutWeb, esPlanDeWeb, urlWeb } from "@/lib/altas-web";

export const dynamic = "force-dynamic";

/**
 * Boton "Empezar" de la web: /api/publico/contratar?plan=pro[&periodo=anual] lleva a la pagina de pago
 * de Stripe. Si los pagos aun no estan activos, vuelve a la web con aviso.
 */
export async function GET(request: NextRequest) {
  const plan = request.nextUrl.searchParams.get("plan");
  const web = urlWeb() || request.nextUrl.origin;
  if (!esPlanDeWeb(plan)) return NextResponse.redirect(`${web}/precios`, 303);
  if (!stripeConfigurado()) return NextResponse.redirect(`${web}/contacto?pronto=1`, 303);
  try {
    const periodo = request.nextUrl.searchParams.get("periodo") === "anual" ? "anual" : "mensual";
    const montaje = MONTAJE_EXPRESS.activo && request.nextUrl.searchParams.get("montaje") === "1";
    const r = await crearCheckoutWeb(plan, request.nextUrl.origin, periodo, montaje);
    if ("error" in r) return NextResponse.redirect(`${web}/contacto?pronto=1`, 303);
    return NextResponse.redirect(r.url, 303);
  } catch (err) {
    console.error("[contratar]", err instanceof Error ? err.message : err);
    return NextResponse.redirect(`${web}/contacto?error=1`, 303);
  }
}
