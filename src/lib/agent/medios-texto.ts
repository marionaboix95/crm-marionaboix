/** Partes puras de notas de voz e imagenes (sin red): se prueban en tests/. */

export type TipoMedio = "audio" | "imagen";

/** Mensaje entrante que todavia no se ha transcrito o descrito. */
export function medioPendiente(tipo: string | null, body: string | null): TipoMedio | null {
  const b = (body ?? "").trim();
  if ((tipo === "audio" || b.startsWith("[audio]")) && b.startsWith("[audio]") && !b.includes("no se pudo")) return "audio";
  if ((tipo === "image" || b.startsWith("[imagen]")) && b.startsWith("[imagen]") && !b.includes("no se pudo")) return "imagen";
  return null;
}

/** URL y tipo MIME del primer adjunto guardado en el payload de Zernio. */
export function adjuntoDe(raw: unknown): { url: string; mime: string | null } | null {
  const msg = (raw as { message?: { attachments?: Array<{ url?: unknown; mimeType?: unknown }> } } | null)?.message;
  const a = msg?.attachments?.[0];
  if (!a || typeof a.url !== "string" || !/^https:\/\//.test(a.url)) return null;
  return { url: a.url, mime: typeof a.mimeType === "string" ? a.mimeType : null };
}

/** Formato de audio que entiende el modelo, sacado del MIME o de la URL. */
export function formatoAudio(mime: string | null, url: string): string {
  const m = (mime ?? "").toLowerCase();
  const pista = `${m} ${url.toLowerCase().split("?")[0]}`;
  if (pista.includes("mpeg") || pista.includes(".mp3")) return "mp3";
  if (pista.includes("wav")) return "wav";
  if (pista.includes("ogg") || pista.includes("opus")) return "ogg";
  if (pista.includes("aac")) return "aac";
  if (pista.includes("webm")) return "webm"; // grabaciones del navegador (Chrome)
  return "m4a"; // las notas de voz de Instagram llegan como mp4/aac
}

export function textoTranscrito(tipo: TipoMedio, texto: string): string {
  const limpio = texto.trim().replace(/\s+/g, " ").slice(0, 2000);
  return tipo === "audio" ? `🎤 Nota de voz: «${limpio}»` : `🖼️ Imagen: ${limpio}`;
}
