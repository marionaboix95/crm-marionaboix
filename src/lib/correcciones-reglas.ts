/**
 * Correcciones del simulador separadas por objetivo (sin base). Las de call setting y las
 * de closing van en secciones distintas del cerebro, y a cada conversacion solo le llega
 * la de su objetivo, para que la IA no mezcle una llamada con la otra.
 */

export type ObjetivoLlamada = "call_setting" | "closing";

export const TITULO_CORRECCIONES_CS =
  "CORRECCIONES DE MARIONA · PARA LLEVAR A CALL SETTING (solo cuando el objetivo es call setting)";
export const TITULO_CORRECCIONES_CL =
  "CORRECCIONES DE MARIONA · PARA LLEVAR A CLOSING (solo cuando el objetivo es closing)";

export const tituloDe = (o: ObjetivoLlamada) => (o === "closing" ? TITULO_CORRECCIONES_CL : TITULO_CORRECCIONES_CS);

/** Mete las lineas al final de la seccion de ese objetivo (la crea si no esta). */
export function anadirCorrecciones(texto: string, objetivo: ObjetivoLlamada, lineas: string[]): string {
  const titulo = tituloDe(objetivo);
  const filas = texto.split("\n");
  const i = filas.findIndex((f) => f.trim() === titulo);
  if (i < 0) return `${texto.trimEnd()}\n\n${titulo}\n${lineas.join("\n")}\n`;
  let fin = i + 1;
  while (fin < filas.length && filas[fin].startsWith("- ")) fin++;
  filas.splice(fin, 0, ...lineas);
  return filas.join("\n");
}

/** Quita la seccion del otro objetivo. Con «ambos» (o sin objetivo claro) deja las dos. */
export function filtrarCorrecciones(texto: string, objetivo: ObjetivoLlamada | "ambos"): string {
  if (objetivo === "ambos") return texto;
  const otro = tituloDe(objetivo === "closing" ? "call_setting" : "closing");
  const filas = texto.split("\n");
  const i = filas.findIndex((f) => f.trim() === otro);
  if (i < 0) return texto;
  let fin = i + 1;
  while (fin < filas.length && filas[fin].startsWith("- ")) fin++;
  filas.splice(i, fin - i);
  return filas.join("\n");
}

export function bloqueObjetivoConversacion(objetivo: ObjetivoLlamada): string {
  return objetivo === "closing"
    ? "\n\n# OBJETIVO DE ESTA CONVERSACIÓN: CLOSING\nLlévala a la llamada de venta (closing). Antes de proponerla, cualifica por chat: situación, objetivo con cifra y plazo, obstáculo, importancia y si está dispuesto a invertir (nunca preguntes cuánto). Sigue solo las correcciones de closing."
    : "\n\n# OBJETIVO DE ESTA CONVERSACIÓN: CALL SETTING\nLlévala a la llamada corta de conocimiento (call setting). Chat corto y cercano: conecta, entiende su situación y propón la llamada. NO hables de dinero ni de inversión ni cualifiques como en closing. Sigue solo las correcciones de call setting.";
}
