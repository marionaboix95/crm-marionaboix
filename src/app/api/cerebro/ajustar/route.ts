import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { ajustarInstrucciones } from "@/lib/generar-instrucciones";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Aplica una indicacion (escrita o dictada) a unas instrucciones. Devuelve la propuesta; no guarda. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = (await request.json().catch(() => ({}))) as { texto?: unknown; indicacion?: unknown; parte?: unknown };
  const indicacion = typeof b.indicacion === "string" ? b.indicacion.trim().slice(0, 4000) : "";
  if (!indicacion) return NextResponse.json({ error: "Escribe o graba lo que quieres cambiar" }, { status: 400 });
  const texto = typeof b.texto === "string" ? b.texto.slice(0, 40_000) : "";
  const parte = b.parte === "closing" ? "instrucciones de closing" : b.parte === "call_setting" ? "instrucciones de call setting" : "cómo habla (general)";
  try {
    const nuevo = await ajustarInstrucciones(auth.member.tenantId, texto, indicacion, parte);
    if (!nuevo) return NextResponse.json({ error: "La IA no ha devuelto nada. Prueba otra vez." }, { status: 502 });
    // Red de seguridad: si devuelve mucho menos texto, algo se ha comido.
    if (texto.length > 400 && nuevo.length < texto.length * 0.7) {
      return NextResponse.json({ error: "La IA ha quitado demasiado texto. Prueba otra vez o escribe el cambio más concreto." }, { status: 502 });
    }
    return NextResponse.json({ texto: nuevo });
  } catch (err) {
    console.error("[cerebro] ajustar", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "No se ha podido ahora. Prueba otra vez en un minuto." }, { status: 502 });
  }
}
