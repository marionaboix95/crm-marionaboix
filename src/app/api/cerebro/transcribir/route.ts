import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { transcribirAudio } from "@/lib/agent/medios";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

/** Audio grabado en el panel -> texto (para dictar cambios al cerebro). */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof File) || audio.size === 0) return NextResponse.json({ error: "No ha llegado el audio" }, { status: 400 });
  // Se corta antes de leerlo entero en memoria (el limite de medios.ts mira el buffer ya leido).
  if (audio.size > MAX_AUDIO_BYTES) return NextResponse.json({ error: "El audio es demasiado largo. Graba uno más corto." }, { status: 413 });
  try {
    const texto = await transcribirAudio(Buffer.from(await audio.arrayBuffer()), audio.type || "audio/webm");
    if (!texto) return NextResponse.json({ error: "No se ha entendido el audio. Prueba otra vez." }, { status: 502 });
    return NextResponse.json({ texto });
  } catch (err) {
    console.error("[cerebro] transcribir", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "No se ha podido transcribir. Prueba otra vez." }, { status: 502 });
  }
}
