/** De donde viene un lead (sin base): etiquetas de origen y deteccion de la palabra clave. */

export const ORIGEN_SEGUIDOR = "Nuevo seguidor";
export const ORIGEN_DIRECTO = "Mensaje directo";
export const ORIGEN_RETOMADO = "Retomado";

const quitarTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function tieneOrigen(tags: string[]): boolean {
  return tags.some((t) => {
    const x = t.toLowerCase();
    return x === "nuevo seguidor" || x.startsWith("palabra clave") || x === "mensaje directo";
  });
}

/** La palabra clave que contiene el primer mensaje (palabra entera, sin tildes ni mayusculas). */
export function detectarPalabra(texto: string, palabras: string[]): string | null {
  const t = ` ${quitarTildes(texto).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  for (const p of palabras) {
    const q = quitarTildes(p).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (q && t.includes(` ${q} `)) return p.trim().toUpperCase();
  }
  return null;
}

export function etiquetaOrigen(tags: string[], palabra: string | null): string {
  if (tags.some((t) => t.toLowerCase() === "nuevo seguidor")) return ORIGEN_SEGUIDOR;
  const lm = tags.find((t) => t.toLowerCase().startsWith("lead magnet:"));
  if (palabra) return `Palabra clave: ${palabra}`;
  if (lm) return `Palabra clave: ${lm.slice("lead magnet:".length).trim()}`;
  return ORIGEN_DIRECTO;
}

/**
 * ¿Esta persona esta en la lista de «no escribir nunca»? Cada entrada es un nombre
 * («Marta Gonzalez») o un usuario («@kikoboix»): coincide si todas sus palabras estan
 * en el nombre, o si junta aparece en el usuario.
 */
export function enListaNoSetear(lista: string[], nombre: string | null | undefined, usuario: string | null | undefined): boolean {
  const palabras = new Set(quitarTildes(nombre ?? "").split(/[^a-z0-9]+/).filter(Boolean));
  const user = quitarTildes(usuario ?? "").replace(/[^a-z0-9]/g, "");
  return lista.some((e) => {
    const partes = quitarTildes(e).replace(/^@/, "").split(/[^a-z0-9]+/).filter(Boolean);
    if (!partes.length) return false;
    if (partes.every((p) => palabras.has(p))) return true;
    const junta = partes.join("");
    return junta.length >= 4 && user.includes(junta);
  });
}
