/** Reglas puras de «comentario a mensaje privado» (sin base ni red). */

export const MENSAJE_POR_DEFECTO =
  "¡Hola{nombre}! Gracias por tu comentario 😊 Te escribo por aquí para contarte mejor. ¿A qué te dedicas ahora mismo?";

const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Palabras clave separadas por comas. Lista vacía = cualquier comentario. */
export function leerPalabras(texto: string | null | undefined): string[] {
  return (texto ?? "")
    .split(/[,\n]/)
    .map((p) => normalizar(p.trim()))
    .filter(Boolean)
    .slice(0, 20);
}

export function coincide(comentario: string, palabras: string[]): boolean {
  if (palabras.length === 0) return true;
  const t = ` ${normalizar(comentario).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  return palabras.some((p) => t.includes(` ${p.replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `));
}

export function mensajePrivado(plantilla: string | null | undefined, nombre: string | null | undefined): string {
  const primerNombre = (nombre ?? "").trim().split(/\s+/)[0] ?? "";
  return (plantilla?.trim() || MENSAJE_POR_DEFECTO).replace(/\{nombre\}/g, primerNombre ? ` ${primerNombre}` : "").slice(0, 900);
}

/** Meta solo deja una respuesta privada por comentario y en los 7 dias siguientes. */
export function dentroDePlazo(creado: string | null | undefined, ahora = new Date()): boolean {
  const t = creado ? new Date(creado).getTime() : ahora.getTime();
  return Number.isFinite(t) && ahora.getTime() - t < 7 * 86_400_000 - 3_600_000;
}

/** Una palabra clave con su mensaje privado y, si es un lead magnet, el documento a enviar. */
export interface ReglaComentario {
  id: string;
  palabra: string;
  mensaje: string;
  /** Enlace del documento (Drive, Canva, Notion, web...). Opcional. */
  documentoUrl: string | null;
}

/**
 * Enlace del documento que se manda por privado a quien comenta: solo https, sin espacios
 * ni caracteres de control y de largo razonable. Devuelve el enlace limpio o null si no vale.
 */
export function enlaceDocumentoValido(url: string): string | null {
  const u = url.trim();
  if (!u || u.length > 500 || !/^https:\/\/[^\s\u0000-\u001f\u007f]+$/i.test(u)) return null;
  try {
    return new URL(u).protocol === "https:" ? u : null;
  } catch {
    return null;
  }
}

/** Cuantas palabras clave de comentario incluye cada plan. */
export const LIMITE_PALABRAS: Record<string, number> = { inicio: 3, basico: 10, pro: 25, premium: 50, interno: 100 };
export const limitePalabras = (plan: string | null | undefined) => LIMITE_PALABRAS[plan ?? ""] ?? 3;

/** La regla cuya palabra lleva el comentario (palabra entera, sin tildes ni mayusculas). */
export function reglaParaComentario(comentario: string, reglas: ReglaComentario[]): ReglaComentario | null {
  return reglas.find((r) => coincide(comentario, [normalizar(r.palabra.trim())].filter(Boolean))) ?? null;
}

export function mensajeDeRegla(r: ReglaComentario, nombre: string | null | undefined): string {
  const base = mensajePrivado(r.mensaje, nombre);
  return r.documentoUrl ? `${base}\n${r.documentoUrl}`.slice(0, 1000) : base;
}

/** Las palabras de antes (una lista y un mensaje) pasan a una regla por palabra. */
export function reglasDesdeAntiguas(palabras: string | null | undefined, mensaje: string | null | undefined): ReglaComentario[] {
  return (palabras ?? "")
    .split(/[,\n]/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 20)
    .map((palabra, i) => ({ id: `antigua-${i}-${palabra.toLowerCase()}`, palabra: palabra.toUpperCase(), mensaje: mensaje ?? "", documentoUrl: null }));
}
