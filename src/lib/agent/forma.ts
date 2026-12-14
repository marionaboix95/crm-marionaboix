/**
 * Forma de los mensajes de la IA (sin base ni red; se prueba en tests/forma.test.ts).
 *
 * Reglas que el modelo a veces se salta aunque esten en el prompt, y que aqui se
 * aseguran en codigo:
 *  - sin signos de apertura (¿ ¡), como en Instagram;
 *  - mensajes cortos: cada bloque separado por una linea en blanco (o «|||») sale como un
 *    mensaje distinto, hasta 3;
 *  - si la respuesta es larga o lleva mas de una pregunta, se pide una version corta.
 */

export const MAX_MENSAJES = 3;
/** Caracteres a partir de los cuales un mensaje ya no es «corto» para Instagram. */
export const LARGO_MAXIMO = 280;

export function limpiarSignos(texto: string): string {
  return texto.replace(/[¿¡]/g, "");
}

/** Parte la respuesta en mensajes separados (linea en blanco o «|||»), maximo 3. */
export function partirMensajes(texto: string): string[] {
  const partes = texto
    .split(/\n\s*\|\|\|\s*\n|\s*\|\|\|\s*|\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (partes.length <= MAX_MENSAJES) return partes;
  return [...partes.slice(0, MAX_MENSAJES - 1), partes.slice(MAX_MENSAJES - 1).join("\n")];
}

const preguntas = (t: string) => (t.match(/\?/g) ?? []).length;

/** True si conviene pedir una version mas corta (mensaje largo, varias preguntas o demasiados bloques). */
export function necesitaAcortar(texto: string): boolean {
  const bloques = texto
    .split(/\n\s*\|\|\|\s*\n|\s*\|\|\|\s*|\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (bloques.length > MAX_MENSAJES) return true;
  if (bloques.some((b) => b.length > LARGO_MAXIMO)) return true;
  return preguntas(texto) > 1;
}

/** Instruccion para reescribir una respuesta demasiado larga sin cambiar lo que dice. */
export const INSTRUCCION_ACORTAR = `Te paso entre <mensaje> y </mensaje> un mensaje de Instagram. Reescribelo para que sea corto y natural, SIN cambiar lo que dice ni el idioma ni el tono:
- Maximo ${MAX_MENSAJES} mensajes, cada uno de 1 a 3 lineas. Separa cada mensaje con una linea en blanco.
- Una sola pregunta en total, al final del ultimo mensaje. Quita las demas preguntas (o conviertelas en frase).
- Sin signos de apertura (nada de ¿ ni ¡).
- Conserva los enlaces tal cual.
Devuelve SOLO el texto del mensaje final, tal cual lo leeria la persona: sin etiquetas, sin comillas y sin comentar estas reglas.`;

/**
 * Deja solo la ultima pregunta: quita las frases anteriores que acaban en «?» (ultimo
 * recurso si el modelo, incluso al reescribir, sigue haciendo varias preguntas).
 */
export function dejarUnaPregunta(texto: string): string {
  const frases = [...texto.matchAll(/[^.!?\n]*\?/g)];
  if (frases.length <= 1) return texto;
  // La que se queda: la que pide permiso para el enlace o para agendar (es la que mueve
  // la conversacion hacia la llamada); si no hay, la ultima.
  const clave = frases.findIndex((f) => /enlace|link|agendar|agendarla|reservar/i.test(f[0]));
  const queda = clave >= 0 ? clave : frases.length - 1;
  let salida = texto;
  frases.forEach((f, i) => {
    if (i !== queda) salida = salida.replace(f[0], "");
  });
  return salida
    .split("\n")
    .map((l) => l.replace(/\s{2,}/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** La version corta solo vale si no se cuela nada de la instruccion y no se ha alargado. */
export function versionCortaValida(original: string, corta: string): boolean {
  if (!corta.trim()) return false;
  if (corta.length > original.length * 1.1) return false;
  return !/una sola pregunta|reescrib|mensaje reescrito|<\/?mensaje>|instrucci/i.test(corta);
}
