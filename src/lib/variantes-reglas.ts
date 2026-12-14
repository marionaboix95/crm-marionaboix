/**
 * Test A/B de la IA (sin dependencias: se prueba en tests/).
 *
 * La version «base» es el cerebro tal cual. Cada variante anade unas instrucciones encima
 * y se lleva un porcentaje de las conversaciones NUEVAS; la base se queda el resto (como
 * minimo el 10 %, para tener siempre con que comparar). Una conversacion se queda con su
 * version para siempre: si no, el resultado no se podria atribuir a ninguna.
 */

export const BASE = "base";
export const MAX_VARIANTES = 3;
export const MIN_BASE = 10;
export const MENSAJE_SIN_TEST = "El test A/B está en los planes Pro (1 variante) y Premium (hasta 3). Mejora tu plan en «Mi plan» para usarlo.";

export interface VarianteReparto {
  id: string;
  porcentaje: number;
  activa: boolean;
}

/** Porcentaje que se queda la base con estas variantes activas. */
export function porcentajeBase(variantes: VarianteReparto[]): number {
  const usado = variantes.filter((v) => v.activa).reduce((s, v) => s + Math.max(0, v.porcentaje), 0);
  return Math.max(0, 100 - usado);
}

/** ¿Es valido este reparto? Devuelve el motivo si no. */
export function validarReparto(variantes: VarianteReparto[]): string | null {
  const activas = variantes.filter((v) => v.activa);
  if (activas.length > MAX_VARIANTES) return `Como mucho ${MAX_VARIANTES} variantes activas a la vez.`;
  if (activas.some((v) => !Number.isInteger(v.porcentaje) || v.porcentaje < 5 || v.porcentaje > 90)) {
    return "Cada variante tiene que llevarse entre el 5 % y el 90 % de las conversaciones.";
  }
  if (porcentajeBase(activas) < MIN_BASE) return `La version base tiene que quedarse al menos con el ${MIN_BASE} % para poder comparar.`;
  return null;
}

/** Elige version para una conversacion nueva segun el reparto. */
export function elegirVariante(variantes: VarianteReparto[], aleatorio: () => number = Math.random): string {
  const activas = variantes.filter((v) => v.activa && v.porcentaje > 0);
  let tirada = aleatorio() * 100;
  for (const v of activas) {
    if (tirada < v.porcentaje) return v.id;
    tirada -= v.porcentaje;
  }
  return BASE;
}

/** Bloque que se anade al prompt cuando la conversacion la lleva una variante. */
export function bloqueVariante(instrucciones: string): string {
  const t = instrucciones.trim();
  if (!t) return "";
  return `\n\n# AJUSTES DE ESTA VERSION (tienen prioridad sobre las instrucciones anteriores si chocan)\n${t}`;
}

export interface ResultadoVariante {
  conversaciones: number;
  respondieron: number;
  agendados: number;
}

/**
 * Comparacion honesta: con pocas conversaciones no hay ganador. Devuelve la tasa
 * (agendados / respondieron) y si ya hay datos suficientes para fiarse.
 */
export function tasaVariante(r: ResultadoVariante): { tasa: number | null; suficiente: boolean } {
  const tasa = r.respondieron > 0 ? Math.round((r.agendados / r.respondieron) * 1000) / 10 : null;
  return { tasa, suficiente: r.respondieron >= 50 };
}
