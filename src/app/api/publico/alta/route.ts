import { NextRequest, NextResponse } from "next/server";
import { completarAlta, obtenerAlta } from "@/lib/altas-web";
import { stripeConfigurado } from "@/lib/stripe";
import { planPorId } from "@/lib/planes";

export const dynamic = "force-dynamic";

/** Estado del pago de la web (para la pagina /bienvenida). */
export async function GET(request: NextRequest) {
  if (!stripeConfigurado()) return NextResponse.json({ estado: "no_encontrada" });
  const id = request.nextUrl.searchParams.get("session_id") ?? "";
  const alta = await obtenerAlta(id);
  if (alta.estado === "pendiente") {
    return NextResponse.json({ ...alta, nombrePlan: planPorId(alta.plan).nombre });
  }
  return NextResponse.json(alta);
}

/** Crear la cuenta del pago de la web: { session_id, nombre, negocio, clave }. */
export async function POST(request: NextRequest) {
  if (!stripeConfigurado()) return NextResponse.json({ error: "No disponible" }, { status: 503 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const texto = (v: unknown) => (typeof v === "string" ? v : "");
  const r = await completarAlta({
    sessionId: texto(body?.session_id),
    nombre: texto(body?.nombre),
    negocio: texto(body?.negocio),
    clave: texto(body?.clave),
  });
  return "error" in r ? NextResponse.json({ error: r.error }, { status: r.status }) : NextResponse.json(r);
}
