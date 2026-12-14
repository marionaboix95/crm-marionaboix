/**
 * Idioma de la IA de cada cuenta. El panel siempre va en espanol; lo que cambia es en que
 * idioma escribe la IA a los leads. Cada cuenta elige su idioma principal (paso de la guia
 * de inicio y seccion "Idioma" del cerebro) y si la IA puede cambiar al idioma en el que le
 * escriba la persona (por ejemplo, alguien que contesta en catalan).
 */
export const IDIOMAS = [
  { clave: "es", nombre: "Español", enIdioma: "español de España" },
  { clave: "ca", nombre: "Catalán", enIdioma: "catalán" },
  { clave: "en", nombre: "Inglés", enIdioma: "inglés" },
  { clave: "fr", nombre: "Francés", enIdioma: "francés" },
  { clave: "de", nombre: "Alemán", enIdioma: "alemán" },
  { clave: "pt", nombre: "Portugués", enIdioma: "portugués" },
  { clave: "it", nombre: "Italiano", enIdioma: "italiano" },
] as const;

export type Idioma = (typeof IDIOMAS)[number]["clave"];

export const IDIOMA_POR_DEFECTO: Idioma = "es";

export function esIdioma(v: unknown): v is Idioma {
  return typeof v === "string" && IDIOMAS.some((i) => i.clave === v);
}

export function nombreIdioma(v: string | null | undefined): string {
  return IDIOMAS.find((i) => i.clave === v)?.nombre ?? "Español";
}

/** Seccion IDIOMA del prompt del agente (va en todas las cuentas). */
export function bloqueIdioma(idioma: string | null | undefined, adaptar: boolean): string {
  const principal = IDIOMAS.find((i) => i.clave === idioma) ?? IDIOMAS[0];
  const otros = IDIOMAS.filter((i) => i.clave !== principal.clave).map((i) => i.enIdioma).join(", ");
  const lineas = [
    "# IDIOMA",
    `- Tu idioma principal es el ${principal.enIdioma}. Empiezas siempre las conversaciones y los seguimientos en ${principal.enIdioma}.`,
  ];
  if (adaptar) {
    lineas.push(
      `- Si la persona te escribe en otro idioma (${otros}), sigues la conversacion en SU idioma desde ese mensaje, con el mismo tono, estilo y objetivo. Por ejemplo, si te contesta en catalan, sigues en catalan.`,
      "- Si cambia de idioma a mitad de la conversacion, cambias con ella. Si mezcla idiomas, usas el que mas use. Un saludo o una palabra suelta en otro idioma no es motivo para cambiar.",
      "- Los ejemplos y frases de estas instrucciones pueden estar en otro idioma: adaptalos al idioma de la conversacion, no los copies tal cual.",
      `- Si escribe en un idioma que no es ninguno de estos, contestas en ${principal.enIdioma}.`
    );
  } else {
    lineas.push(
      `- Contestas SIEMPRE en ${principal.enIdioma}, aunque la persona te escriba en otro idioma. Los ejemplos de estas instrucciones, si estan en otro idioma, los adaptas al ${principal.enIdioma}.`
    );
  }
  return lineas.join("\n");
}
