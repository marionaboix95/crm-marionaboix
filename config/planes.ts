/**
 * Catalogo de Settervia (zona del cliente: se cambia aqui y en ningun otro sitio).
 *
 * Decision de Mariona (13 dic 2026):
 *   - Los PLANES son para que cada cliente lo configure y lo use por su cuenta. Cambian las
 *     respuestas de la IA al mes y los limites progresivos de `limites` (equipo, pipelines,
 *     etapas y documentos), que la app aplica sola (src/lib/limites.ts).
 *   - El ACOMPANAMIENTO (montar y entrenar la IA, revisarla, soporte) es un SERVICIO APARTE,
 *     caro, que se contrata encima de cualquier plan: un pago de puesta en marcha y una cuota
 *     mensual. Se vende en llamada; desde la app se puede pedir esa llamada o contratarlo.
 *
 * PRECIOS PROPUESTOS, pendientes de que Mariona los confirme. Cambiar un precio aqui crea un
 * precio nuevo en Stripe al pulsar "Sincronizar precios"; quien ya paga sigue con el suyo.
 */

/** Limites de uso de cada plan. null = sin limite. */
export interface LimitesPlan {
  /** Personas con acceso a la cuenta (la propietaria cuenta). */
  equipo: number | null;
  /** Pipelines (embudos) de la cuenta. */
  pipelines: number | null;
  /** Etapas por pipeline. */
  etapas: number | null;
  /** Documentos en el cerebro de la IA. */
  documentos: number | null;
  /** Analisis de conversaciones al mes (aprende como habla el negocio). */
  analisisMes: number;
  /** Objetivos de llamada a la vez: 1 = elige call setting o closing; 2 = los dos, con reglas. */
  objetivos: 1 | 2;
  /** Cuentas de Instagram + Facebook incluidas (la principal cuenta). Comparten las respuestas. */
  cuentas: number;
}

export interface PlanCatalogo {
  id: "basico" | "pro" | "premium";
  nombre: string;
  /** Respuestas de la IA al mes. */
  mensajesMes: number;
  /** Euros al mes. */
  precio: number;
  descripcion: string;
  destacado?: boolean;
  limites: LimitesPlan;
}

/**
 * Pago anual (decision de Mariona, 13 dic 2026): se pagan 10 meses y se usan 12
 * ("2 meses gratis"), igual que la competencia. Las respuestas siguen siendo por mes.
 */
export const MESES_PAGADOS_ANUAL = 10;
export type Periodo = "mensual" | "anual";
export function precioAnual(p: { precio: number }): number {
  return p.precio * MESES_PAGADOS_ANUAL;
}

/** Lo que incluyen todos los planes. */
export const INCLUIDO_EN_PLANES = [
  "Setter de IA en Instagram y Facebook, contestando 24/7",
  "Seguimientos automaticos si el lead deja de contestar",
  "Estrategia de setting Settervia de base",
  "Cerebro con tus instrucciones y documentos",
  "CRM con pipeline, contactos y conversaciones",
  "Tu equipo dentro de la cuenta",
];

export const PLANES_CATALOGO: PlanCatalogo[] = [
  {
    id: "basico",
    nombre: "Básico",
    mensajesMes: 1000,
    precio: 97,
    descripcion: "Para empezar: unas 100 conversaciones al mes.",
    limites: { equipo: 5, pipelines: 3, etapas: 10, documentos: 20, analisisMes: 1, objetivos: 1, cuentas: 1 },
  },
  {
    id: "pro",
    nombre: "Pro",
    mensajesMes: 4000,
    precio: 247,
    descripcion: "Para cuentas con movimiento: unas 400 conversaciones al mes.",
    destacado: true,
    limites: { equipo: 15, pipelines: 10, etapas: 25, documentos: 50, analisisMes: 3, objetivos: 2, cuentas: 1 },
  },
  {
    id: "premium",
    nombre: "Premium",
    mensajesMes: 12000,
    precio: 597,
    descripcion: "Para mucho volumen: unas 1.200 conversaciones al mes.",
    limites: { equipo: null, pipelines: null, etapas: null, documentos: 150, analisisMes: 10, objetivos: 2, cuentas: 3 },
  },
];

/** Servicio de acompanamiento y entrenamiento de la IA (se suma a cualquier plan). */
export const ACOMPANAMIENTO = {
  nombre: "Acompanamiento y entrenamiento de la IA",
  resumen: "Nuestro equipo de ventas monta, entrena y mejora tu setter de IA contigo.",
  /** Pago unico de puesta en marcha, en euros. */
  alta: 1500,
  /** Cuota mensual, en euros. */
  mensual: 697,
  /** Meses minimos de compromiso (se explica en la llamada; Stripe no lo fuerza). */
  mesesMinimos: 3,
  incluye: [
    "Llamada de arranque: estudiamos tu oferta, tu cliente y tus conversaciones reales",
    "Montamos tu cerebro con nuestro metodo de setting y lo probamos antes de activarlo",
    "Revision cada semana de las conversaciones de la IA y reentrenamiento",
    "Una llamada al mes de resultados y mejoras",
    "Soporte directo por WhatsApp",
  ],
};

/** Dias de prueba gratis al contratar un plan (0 = sin prueba). */
export const DIAS_PRUEBA = 7;

/** Dias de margen tras un cobro fallido antes de pausar la IA. */
export const DIAS_GRACIA_IMPAGO = 3;

/**
 * Etapas con las que nace el pipeline de una cuenta nueva de cliente. Caben en el plan mas
 * pequeno (5 etapas). La clave "agendado" la usan el calendario y GoHighLevel.
 */
export const ETAPAS_BASE = [
  { clave: "nuevo", nombre: "Nuevo", color: "#6366f1", instruccion: "Ha escrito o ha contestado y todavia no sabemos si encaja." },
  { clave: "cualificado", nombre: "Cualificado", color: "#0ea5e9", instruccion: "Ya sabemos su situacion y su objetivo, y encaja con lo que ofrece el negocio." },
  { clave: "enlace_enviado", nombre: "Enlace enviado", color: "#f59e0b", instruccion: "Ha aceptado la llamada y le has mandado el enlace para reservar." },
  { clave: "agendado", nombre: "Agendado", color: "#10b981", ganada: true, instruccion: "Ha reservado la llamada." },
  { clave: "no_encaja", nombre: "No encaja", color: "#ef4444", perdida: true, instruccion: "No encaja con lo que ofrece el negocio o ha dicho claramente que no le interesa." },
];

/** Recarga de analisis de conversaciones (pago unico, se suma a los del plan). */
/**
 * Respuestas extra (decision de Mariona, 13 dic 2026): 1.000 por 49 €, solo para el mes en
 * curso (no se acumulan). Se compran a mano o se activan solas con un tope mensual que pone
 * el cliente. Nunca se cobran sin que el cliente lo haya activado.
 */
export const RECARGA_RESPUESTAS = {
  cantidad: 1000,
  precio: 49,
  /** Tope de recargas automaticas al mes que puede elegir el cliente. */
  topeMaximo: 5,
};

/**
 * Cuenta extra (decision de Mariona, 13 dic 2026): en cualquier plan se puede conectar otra
 * cuenta (otro Instagram con su pagina de Facebook, con su propio cerebro y su CRM) por 97 €
 * al mes. Cada cuenta extra suma 1.000 respuestas al mes a las del plan (todas se comparten).
 * En pago anual se cobra igual que el plan: 10 meses (970 € al año). Mas de `maximo` = plan
 * de agencias.
 */
export const CUENTA_EXTRA = {
  precio: 97,
  respuestas: 1000,
  maximo: 5,
};

/** Montaje express: pago unico, te lo dejamos montado en 48 h (decision de Mariona, 13 dic 2026). */
/** Apagado el 13 dic 2026 (Mariona): no hay equipo para montarlo. Con activo false no se ofrece ni se cobra. */
export const MONTAJE_EXPRESS = {
  activo: false,
  precio: 297,
  nombre: "Montaje express",
  descripcion: "Te lo dejamos montado en 48 h: cerebro, etapas y 3 conversaciones de prueba revisadas.",
};

export const RECARGA_ANALISIS = {
  /** Euros por cada analisis extra (sin IVA). */
  precio: 10,
  nombre: "Analisis de conversaciones extra",
};

/**
 * Ofertas para quedarse, en la baja (decision de Mariona, 13 dic 2026). Se ofrece UNA,
 * segun el motivo que da la persona (como SetSmart, Zendesk, Google Workspace o HighLevel):
 *   - Precio, resultados, configurar, otra herramienta u otro motivo -> descuento.
 *   - No lo usa o es temporal -> modo pausa: la IA deja de contestar, todo se queda
 *     guardado y conectado, y al acabar los meses vuelve sola a su plan.
 * Una sola oferta por suscripcion (no se puede encadenar). Solo planes mensuales.
 */
export const RETENCION = {
  descuento: { porcentaje: 30, meses: 3 },
  pausa: { precio: 1.99, meses: 3 },
};

/**
 * Cuentas canceladas (decision de Mariona, 13 dic 2026, como HighLevel): al terminar el plan
 * los datos se guardan estos dias por si vuelve; si vuelve antes, todo sigue tal cual.
 * Pasado ese plazo se borran (contactos, conversaciones, cerebro, equipo). Las facturas y
 * los cobros se conservan por obligacion contable.
 */
export const DIAS_CONSERVAR_CANCELADAS = 90;
