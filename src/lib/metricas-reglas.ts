/**
 * Metricas de setting y diagnostico (sin dependencias: se prueba en tests/).
 *
 * El embudo cuenta CONVERSACIONES que empezaron en el periodo:
 *   Entraron -> Respondieron -> Llegaron a propuesta (enlace enviado) -> Agendaron -> Pagaron
 * «Respondieron» = la persona escribio despues de nuestro primer mensaje (hubo dialogo).
 * Outbound = escribimos nosotros primero (bienvenidas, palabra clave); inbound = ella.
 */

export type TipoEmbudo = "todos" | "outbound" | "inbound";
export const TIPOS_EMBUDO: Array<{ id: TipoEmbudo; nombre: string }> = [
  { id: "todos", nombre: "Todos" },
  { id: "outbound", nombre: "Outbound" },
  { id: "inbound", nombre: "Inbound" },
];

export interface Embudo {
  entraron: number;
  respondieron: number;
  contestoIa: number;
  propuesta: number;
  agendados: number;
  pagaron: number;
  /** Respondieron 1 o 2 veces y se quedaron ahi (sin enlace ni agenda). */
  seQuedan: number;
  /** Mas de 2 mensajes de la persona. */
  continuadas: number;
}

export const EMBUDO_VACIO: Embudo = { entraron: 0, respondieron: 0, contestoIa: 0, propuesta: 0, agendados: 0, pagaron: 0, seQuedan: 0, continuadas: 0 };

/** Porcentaje con un decimal; null si no hay base. */
export function pct(parte: number, total: number): number | null {
  return total > 0 ? Math.round((parte / total) * 1000) / 10 : null;
}

/** Tasa de tu IA: de los que respondieron, cuantos agendaron. */
export const tasaIa = (e: Embudo) => pct(e.agendados, e.respondieron);
/** Tasa total: de todo lo que entro, cuanto agendo. */
export const tasaTotal = (e: Embudo) => pct(e.agendados, e.entraron);

/** Variacion frente al periodo anterior: en % para cantidades. null si antes no habia nada. */
export function variacion(actual: number, anterior: number): number | null {
  if (anterior <= 0) return null;
  return Math.round(((actual - anterior) / anterior) * 100);
}

/** Variacion en puntos para tasas. */
export function variacionPuntos(actual: number | null, anterior: number | null): number | null {
  if (actual === null || anterior === null) return null;
  return Math.round((actual - anterior) * 10) / 10;
}

export interface Diagnostico {
  /** El paso donde mas se pierde, en palabras. */
  titulo: string;
  /** Que pasa, con numeros. */
  explicacion: string;
  /** Que cambiar en el cerebro o en el contenido. */
  acciones: string[];
  nivel: "bien" | "mejorable" | "urgente" | "pocos_datos";
}

/**
 * Lee el embudo y dice DONDE se pierden los leads y QUE cambiar. Las referencias salen de
 * los paneles publicos de la competencia (1,5-2,5 % de agenda sobre el total, 4-8 % sobre
 * los que responden) y de la metodologia de setting de Settervia.
 */
export function diagnosticar(e: Embudo, tipo: TipoEmbudo): Diagnostico[] {
  if (e.entraron < 20) {
    return [
      {
        titulo: "Aún hay pocos datos",
        explicacion: `Con ${e.entraron} conversaciones en el periodo cualquier porcentaje engaña. A partir de unas 50 ya se ven patrones.`,
        acciones: ["Amplía el periodo (90 días) o espera a tener más conversaciones antes de cambiar el cerebro."],
        nivel: "pocos_datos",
      },
    ];
  }
  const salida: Diagnostico[] = [];
  const resp = pct(e.respondieron, e.entraron) ?? 0;
  const quedan = pct(e.seQuedan, e.respondieron) ?? 0;
  const propuesta = pct(e.propuesta, e.respondieron) ?? 0;
  const cierreEnlace = pct(e.agendados, e.propuesta) ?? 0;
  const pago = e.agendados > 0 ? pct(e.pagaron, e.agendados) : null;

  const umbralResp = tipo === "inbound" ? 60 : 15;
  if (resp < umbralResp) {
    salida.push({
      titulo: tipo === "inbound" ? "Mucha gente escribe y luego no contesta" : "Pocas respuestas al primer mensaje",
      explicacion: `Solo respondió el ${resp} % (${e.respondieron} de ${e.entraron}).`,
      acciones:
        tipo === "inbound"
          ? ["Primer mensaje más corto y con una pregunta fácil de contestar.", "Contestar en menos de 1 minuto (revisa que la IA esté encendida en ese canal)."]
          : [
              "Bienvenida más personal: menciona algo de su perfil o por qué te sigue, sin vender nada.",
              "Termina con una pregunta abierta y sencilla («¿qué te llamó la atención de mi contenido?»).",
              "Activa el seguimiento de bienvenida a las 20-23 h si no contestan.",
            ],
      nivel: resp < umbralResp / 2 ? "urgente" : "mejorable",
    });
  }
  if (e.respondieron >= 10 && quedan > 45) {
    salida.push({
      titulo: "Se quedan en 1 o 2 mensajes",
      explicacion: `El ${quedan} % de los que responden (${e.seQuedan}) se para enseguida. Aquí es donde entra tu IA.`,
      acciones: [
        "Que la IA haga siempre referencia a lo que dijo la persona antes de preguntar.",
        "Una sola pregunta por mensaje y mensajes cortos, como en un chat real.",
        "Revisa 5 de esas conversaciones en Conversaciones y copia en el cerebro cómo lo habrías hecho tú.",
      ],
      nivel: "mejorable",
    });
  }
  if (e.respondieron >= 10 && propuesta < 20) {
    salida.push({
      titulo: "Pocas conversaciones llegan al enlace",
      explicacion: `Solo el ${propuesta} % de los que responden recibe el enlace de agenda.`,
      acciones: [
        "Revisa en el cerebro cuándo debe proponer la llamada: tras saber su situación y su objetivo, no esperar a que lo pida.",
        "Comprueba que el enlace de agenda está puesto en Cerebro → Objetivo.",
      ],
      nivel: propuesta < 10 ? "urgente" : "mejorable",
    });
  }
  if (e.propuesta >= 5 && cierreEnlace < 35) {
    salida.push({
      titulo: "Reciben el enlace pero no agendan",
      explicacion: `Agenda el ${cierreEnlace} % de los que reciben el enlace (${e.agendados} de ${e.propuesta}).`,
      acciones: [
        "Antes de mandar el enlace, pregunta si puede agendar ahora («son 2 minutos»).",
        "Pide la captura cuando reserve y recuérdaselo si no llega.",
        "Comprueba que el calendario tiene huecos en los próximos 2-3 días.",
      ],
      nivel: "mejorable",
    });
  }
  if (pago !== null && e.agendados >= 10 && pago < 10) {
    salida.push({
      titulo: "Agendan, pero pocos compran",
      explicacion: `Ha pagado el ${pago} % de los agendados. Puede ser la llamada o que lleguen poco cualificados.`,
      acciones: [
        "Endurece la cualificación en el cerebro (presupuesto, urgencia, compromiso) antes del enlace.",
        "Si no tienes conectadas las ventas, conéctalas en Ventas: si no, aquí faltan pagos.",
      ],
      nivel: "mejorable",
    });
  }
  if (!salida.length) {
    salida.push({
      titulo: "Vas bien",
      explicacion: `Agenda el ${tasaIa(e) ?? 0} % de los que responden y el ${tasaTotal(e) ?? 0} % del total.`,
      acciones: ["Prueba una variante en Cerebro → Test A/B para seguir mejorando sin arriesgar."],
      nivel: "bien",
    });
  }
  return salida;
}

/** Retorno: lo generado frente a lo que costaria un setter humano (estimacion editable). */
export const COSTE_SETTER_MES = 150_000; // 1.500 € en centimos
