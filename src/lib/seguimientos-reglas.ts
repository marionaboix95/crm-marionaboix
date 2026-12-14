/**
 * Reglas puras de los seguimientos automaticos (sin base ni red: se prueban en tests/).
 *
 * Meta solo deja escribir a un lead en las 24 h siguientes a SU ultimo mensaje. Por eso los
 * seguimientos se cuentan desde el ultimo mensaje del lead y el ultimo sale como muy tarde a
 * las 23 h. Si el lead contesta, la cuenta vuelve a empezar.
 */

export const MAX_SEGUIMIENTOS = 2;
/** Margen antes de que se cierre la ventana de 24 h. */
export const HORA_LIMITE = 23;
export const HORAS_POR_DEFECTO = [4, 22];
export const OPCIONES_PRIMERO = [1, 2, 4, 6, 8, 12, 23];
export const OPCIONES_SEGUNDO = [12, 16, 20, 22, 23];

/** Limpia las horas elegidas: enteras, crecientes, entre 1 y 23, como mucho 2. */
export function normalizarHoras(horas: unknown): number[] {
  if (!Array.isArray(horas)) return HORAS_POR_DEFECTO;
  const limpias = [...new Set(horas.map((h) => Math.round(Number(h))).filter((h) => h >= 1 && h <= HORA_LIMITE))]
    .sort((a, b) => a - b)
    .slice(0, MAX_SEGUIMIENTOS);
  return limpias.length ? limpias : HORAS_POR_DEFECTO;
}

export interface EstadoHilo {
  /** Ultimo mensaje del lead. */
  ultimoEntrante: Date | null;
  /** Direccion del ultimo mensaje del hilo. */
  ultimaDireccion: string | null;
  enviados: number;
  /** A que mensaje del lead se refieren los `enviados`. */
  referencia: Date | null;
}

/**
 * Que seguimiento toca ahora (1 o 2) o null. Solo si el ultimo mensaje es nuestro (el lead
 * no ha contestado), ya paso la hora del siguiente y la ventana de 24 h sigue abierta.
 */
export function seguimientoQueToca(estado: EstadoHilo, horas: number[], ahora: Date): number | null {
  if (!estado.ultimoEntrante || estado.ultimaDireccion !== "out") return null;
  const mismoMensaje = estado.referencia && estado.referencia.getTime() === estado.ultimoEntrante.getTime();
  const enviados = mismoMensaje ? estado.enviados : 0;
  if (enviados >= horas.length) return null;
  const horasPasadas = (ahora.getTime() - estado.ultimoEntrante.getTime()) / 3_600_000;
  if (horasPasadas >= HORA_LIMITE + 0.5) return null; // la ventana esta a punto de cerrarse
  return horasPasadas >= horas[enviados] ? enviados + 1 : null;
}

/** Instruccion para la IA al escribir el seguimiento numero `n` de `total`. */
export function instruccionSeguimiento(n: number, total: number): string {
  const ultimo = n >= total;
  return `\n\n# SEGUIMIENTO AUTOMATICO (${n} de ${total})
El cliente no ha contestado a tu ultimo mensaje. Escribe UN solo mensaje de seguimiento, en tu mismo tono:
- Corto: una o dos frases, como lo escribiria una persona desde el movil.
- Retoma lo ultimo que hablasteis (su situacion, su objetivo o la pregunta que quedo en el aire). No repitas tu mensaje anterior ni empieces con "solo queria saber si viste mi mensaje".
- Sin presion, sin urgencias inventadas, sin descuentos y sin hablar de precio.
- Termina con una pregunta facil de contestar.
${ultimo ? "- Es el ultimo seguimiento: deja la puerta abierta (que te escriba cuando le venga bien) y no insistas mas." : "- Si en la conversacion ya mandaste el enlace de la llamada, preguntale si pudo elegir hueco en vez de volver a mandarlo."}
Devuelve solo el texto del mensaje.`;
}
