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
