/**
 * Reglas puras de los cobros fallidos (sin base de datos, con tests). Spec:
 * specs/goodwood/plan-precios.md › Cobros fallidos. Los dias se cuentan desde el primer
 * cobro fallido (`tenants.pago_fallido_desde`).
 *
 *   Dia 0  · aviso: no hemos podido cobrar, tu setter sigue contestando 3 dias.
 *   Dia 3  · aviso: tu setter esta en pausa hasta que se cobre.
 *   Dia 7  · aviso: seguimos intentandolo; el dia 14 se cancela.
 *   Dia 12 · ultimo aviso: en 2 dias se cancela.
 *   Dia 14 · se cancela la suscripcion; datos guardados 90 dias.
 */
import { COBROS_FALLIDOS, DIAS_CONSERVAR_CANCELADAS, DIAS_GRACIA_IMPAGO } from "../../config/planes";

export type NivelImpago = 0 | 3 | 7 | 12 | 14;

const DIA = 86_400_000;

/** Dias enteros desde el primer cobro fallido. */
export function diasDeImpago(desde: Date, ahora = new Date()): number {
  return Math.max(0, Math.floor((ahora.getTime() - desde.getTime()) / DIA));
}

/** Nivel que toca segun los dias: el ultimo aviso alcanzado, o 14 (cancelar). */
export function nivelImpago(dias: number): NivelImpago {
  if (dias >= COBROS_FALLIDOS.diasCancelar) return 14;
  let nivel: NivelImpago = 0;
  for (const d of COBROS_FALLIDOS.avisos) if (dias >= d) nivel = d as NivelImpago;
  return nivel;
}

/**
 * Aviso que hay que mandar ahora, o null si ya se mando. Si el barrido no paso algun dia, se
 * manda solo el mas reciente (no se acumulan varios correos el mismo dia).
 */
export function avisoPendiente(dias: number, ultimo: string | null | undefined): NivelImpago | null {
  const nivel = nivelImpago(dias);
  const previo = ultimo === null || ultimo === undefined || ultimo === "" ? -1 : Number(ultimo);
  return nivel > previo ? nivel : null;
}

export interface TextoAviso {
  /** Asunto del correo y titulo del aviso en la app. */
  asunto: string;
  /** Texto corto para la campana y el movil. */
  corto: string;
  /** Parrafos del correo. */
  parrafos: string[];
  /** Texto del boton. */
  boton: string;
}

const fecha = (d: Date) => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" }).format(d);

/** Textos de cada aviso, en el tono de la marca (cercano, claro, sin culpar a nadie). */
export function textoAviso(nivel: NivelImpago, desde: Date): TextoAviso {
  const cancelaEl = fecha(new Date(desde.getTime() + COBROS_FALLIDOS.diasCancelar * DIA));
  const pausaEl = fecha(new Date(desde.getTime() + DIAS_GRACIA_IMPAGO * DIA));
  switch (nivel) {
    case 0:
      return {
        asunto: "No hemos podido cobrar tu plan de Settervia",
        corto: `Revisa tu tarjeta: tu setter sigue contestando hasta el ${pausaEl}.`,
        parrafos: [
          "Hoy hemos intentado cobrar tu plan y el banco no lo ha aceptado. Suele ser una tarjeta caducada, sin saldo o un bloqueo puntual del banco.",
          `Tu setter sigue contestando con normalidad hasta el ${pausaEl}. Volveremos a intentarlo estos días, pero lo más rápido es que revises tu tarjeta ahora: se tarda un minuto.`,
        ],
        boton: "Revisar mi tarjeta",
      };
    case 3:
      return {
        asunto: "Tu setter de Settervia está en pausa",
        corto: "Tu setter no contesta hasta que se cobre el plan. Revisa tu tarjeta.",
        parrafos: [
          "Seguimos sin poder cobrar tu plan, así que tu setter ha dejado de contestar a los mensajes nuevos.",
          "No has perdido nada: contactos, conversaciones, cerebro y conexiones siguen tal cual. En cuanto se cobre, vuelve a contestar solo.",
        ],
        boton: "Actualizar mi tarjeta",
      };
    case 7:
      return {
        asunto: "Seguimos sin poder cobrar tu plan de Settervia",
        corto: `Si no se cobra, tu plan se cancela el ${cancelaEl}.`,
        parrafos: [
          "Llevamos una semana intentando cobrar tu plan sin éxito y tu setter sigue en pausa.",
          `Si el cobro no entra, el ${cancelaEl} se cancelará tu suscripción. Para evitarlo, actualiza tu tarjeta o paga la factura pendiente.`,
        ],
        boton: "Pagar ahora",
      };
    case 12:
      return {
        asunto: "Último aviso: tu plan de Settervia se cancela en 2 días",
        corto: `Tu plan se cancela el ${cancelaEl} si no se cobra.`,
        parrafos: [
          `Es el último aviso: si el cobro no entra, el ${cancelaEl} se cancela tu suscripción.`,
          `Después guardaremos tus datos ${DIAS_CONSERVAR_CANCELADAS} días por si vuelves, y pasado ese plazo se borran.`,
        ],
        boton: "Pagar ahora",
      };
    case 14:
      return {
        asunto: "Hemos cancelado tu plan de Settervia",
        corto: `Tu plan se ha cancelado por falta de pago. Tus datos se guardan ${DIAS_CONSERVAR_CANCELADAS} días.`,
        parrafos: [
          "No hemos podido cobrar tu plan en dos semanas, así que hemos cancelado tu suscripción.",
          `Tus contactos, conversaciones y cerebro se guardan ${DIAS_CONSERVAR_CANCELADAS} días. Si eliges un plan antes, lo recuperas todo tal cual.`,
        ],
        boton: "Volver a Settervia",
      };
  }
}
