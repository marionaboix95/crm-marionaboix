import { NextResponse } from "next/server";
import { requireAdmin, requireMember } from "@/lib/api-auth";
import { creditosAnalisis, ejecutarAnalisis, ErrorAnalisis, ultimoAnalisis } from "@/lib/analisis";
import { stripeConfigurado } from "@/lib/stripe";
import { RECARGA_ANALISIS } from "../../../../../config/planes";

export const dynamic = "force-dynamic";
// Traer historial de Zernio + una llamada a la IA: hasta ~50 s.
export const maxDuration = 60;

export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const [creditos, ultimo] = await Promise.all([creditosAnalisis(auth.member.tenantId), ultimoAnalisis(auth.member.tenantId)]);
  return NextResponse.json({ creditos, ultimo, recarga: { precio: RECARGA_ANALISIS.precio, disponible: stripeConfigurado() } });
}

export async function POST() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  try {
    const analisis = await ejecutarAnalisis(auth.member.tenantId, auth.member.id);
    return NextResponse.json({ analisis, creditos: await creditosAnalisis(auth.member.tenantId) });
  } catch (err) {
    if (err instanceof ErrorAnalisis) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error("[analisis] error", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "No se pudo hacer el analisis. Vuelve a intentarlo: no se ha gastado." }, { status: 500 });
  }
}
