/** Partes puras del analisis de conversaciones (sin base ni red): se prueban en tests/. */

export interface ResultadoAnalisis {
  comoHablas: string;
  expresiones: string[];
  preguntas: string[];
  objeciones: string[];
}

export class ErrorAnalisis extends Error {}

/** Quita emails, telefonos, @usuarios y enlaces: al analisis solo le interesa como se habla. */
export function anonimizar(texto: string): string {
  return texto
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/https?:\/\/\S+/g, "[enlace]")
    .replace(/@[\w.]{2,30}/g, "[usuario]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[telefono]");
}

function lista(v: unknown, max: number): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim().slice(0, 300)).slice(0, max) : [];
}

export function leerRespuesta(json: string): ResultadoAnalisis {
  let datos: Record<string, unknown>;
  try {
    datos = JSON.parse(json.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw new ErrorAnalisis("La IA no devolvio un resultado valido. Vuelve a intentarlo: no se ha gastado el analisis.");
  }
  const comoHablas = typeof datos.comoHablas === "string" ? datos.comoHablas.trim().slice(0, 4000) : "";
  if (comoHablas.length < 40) throw new ErrorAnalisis("No ha salido un resultado util. Vuelve a intentarlo: no se ha gastado el analisis.");
  return { comoHablas, expresiones: lista(datos.expresiones, 12), preguntas: lista(datos.preguntas, 10), objeciones: lista(datos.objeciones, 8) };
}

