import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { generarInstrucciones } from "@/lib/generar-instrucciones";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

/** Propuesta de instrucciones de call setting o closing a partir de los documentos. No guarda nada. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = (await request.json().catch(() => ({}))) as { objetivo?: string };
  const objetivo = b.objetivo === "closing" ? "closing" : "call_setting";
  try {
    const r = await generarInstrucciones(auth.member.tenantId, objetivo);
    if (!r.texto) return NextResponse.json({ error: "La IA no ha devuelto nada. Prueba otra vez." }, { status: 502 });
    return NextResponse.json(r);
  } catch (err) {
    console.error("[cerebro] generar", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "No se ha podido leer ahora. Prueba otra vez en un minuto." }, { status: 502 });
  }
}
