import "server-only";
import { db } from "@/db";
import { messages } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { adjuntoDe, formatoAudio, medioPendiente, textoTranscrito, type TipoMedio } from "./medios-texto";

/**
 * Notas de voz e imagenes de los leads. Antes de contestar, la IA transcribe los audios y
 * describe las imagenes que aun no tienen texto, y lo guarda en el propio mensaje: asi el
 * setter responde a lo que de verdad le dijeron y en el CRM se lee el audio como texto.
 */

const MAX_BYTES = 10 * 1024 * 1024;
const MODELO = () => process.env.MEDIA_MODEL || "google/gemini-2.5-flash";

export async function prepararMedios(conversationId: string, tenantId: string): Promise<void> {
  if (!process.env.OPENROUTER_API_KEY) return;
  const filas = await db
    .select({ id: messages.id, type: messages.type, body: messages.body, raw: messages.rawPayload })
    .from(messages)
    .where(and(eq(messages.conversationId, conversationId), eq(messages.tenantId, tenantId), eq(messages.direction, "in")))
    .orderBy(desc(messages.createdAt))
    .limit(6);
  for (const f of filas) {
    const tipo = medioPendiente(f.type, f.body);
    if (!tipo) continue;
    const adjunto = adjuntoDe(f.raw);
    let nuevo = tipo === "audio" ? "[audio] (no se pudo transcribir)" : "[imagen] (no se pudo ver)";
    if (adjunto) {
      try {
        const texto = await interpretar(tipo, adjunto.url, adjunto.mime);
        if (texto) nuevo = textoTranscrito(tipo, texto);
      } catch (err) {
        console.error("[medios]", tipo, err instanceof Error ? err.message : err);
      }
    }
    await db.update(messages).set({ body: nuevo }).where(eq(messages.id, f.id));
  }
}

async function interpretar(tipo: TipoMedio, url: string, mime: string | null): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`descarga ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.byteLength > MAX_BYTES) throw new Error("archivo demasiado grande");
  const base64 = buffer.toString("base64");
  const tipoMime = mime || res.headers.get("content-type") || (tipo === "audio" ? "audio/mp4" : "image/jpeg");

  const contenido =
    tipo === "audio"
      ? [
          { type: "text", text: "Transcribe literalmente esta nota de voz en el idioma en que se habla. Devuelve solo la transcripcion, sin comentarios." },
          { type: "input_audio", input_audio: { data: base64, format: formatoAudio(tipoMime, url) } },
        ]
      : [
          {
            type: "text",
            text: "Describe en una o dos frases, en espanol, que muestra esta imagen que un cliente ha mandado por mensaje directo. Si tiene texto, transcribelo. No inventes nada.",
          },
          { type: "image_url", image_url: { url: `data:${tipoMime};base64,${base64}` } },
        ];

  const { getOpenRouterClient } = await import("./openrouter");
  const r = await getOpenRouterClient().chat.completions.create({
    model: MODELO(),
    max_completion_tokens: 600,
    // El SDK solo tipa wav/mp3 en input_audio; OpenRouter acepta mas formatos segun el modelo.
    messages: [{ role: "user", content: contenido as never }],
  });
  return r.choices[0]?.message?.content?.trim() ?? "";
}

/** Transcribe un audio grabado en el panel (indicaciones de la duena para el cerebro). */
export async function transcribirAudio(buffer: Buffer, mime: string): Promise<string> {
  if (buffer.byteLength > MAX_BYTES) throw new Error("audio demasiado largo");
  const { getOpenRouterClient } = await import("./openrouter");
  const r = await getOpenRouterClient().chat.completions.create({
    model: MODELO(),
    max_completion_tokens: 1500,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "Transcribe literalmente este audio en el idioma en que se habla. Devuelve solo la transcripcion, sin comentarios." },
          { type: "input_audio", input_audio: { data: buffer.toString("base64"), format: formatoAudio(mime, "") } },
        ] as never,
      },
    ],
  });
  return r.choices[0]?.message?.content?.trim() ?? "";
}
