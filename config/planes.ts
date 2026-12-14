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
 * PLAN DE PRECIOS CONFIRMADO por Mariona el 14 dic 2026 (spec: specs/goodwood/plan-precios.md).
 * Se mantiene 3 meses sin tocar y se revisa con datos segun las reglas de esa spec.
 * Cambiar un precio aqui crea un precio nuevo en Stripe al pulsar "Sincronizar precios";
 * quien ya paga sigue con el suyo.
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
  /** Variantes activas a la vez en el test A/B de la IA (0 = sin test A/B). */
  testAB: number;
}

export interface PlanCatalogo {
  id: "inicio" | "basico" | "pro" | "premium";
  nombre: string;
  /** Respuestas de la IA al mes. */
  mensajesMes: number;
  /** Euros al mes. */
  precio: number;
  descripcion: string;
  destacado?: boolean;
  /** false = sin recargas ni cuentas extra: para tener mas, se sube de plan (Inicio). */
  extras?: boolean;
  limites: LimitesPlan;
}

/**
 * Pago anual (decision de Mariona, 13 dic 2026): se pagan 10 meses y se usan 12
 * ("2 meses gratis"), igual que la competencia. Las respuestas siguen siendo por mes.
 */
export const MESES_PAGADOS_ANUAL = 10;
export type Periodo = "mensual" | "trimestral" | "anual";
export function precioAnual(p: { precio: number }): number {
  return p.precio * MESES_PAGADOS_ANUAL;
}

/**
 * Pago trimestral (plan de precios del 14 dic 2026, decidido por Mariona): NO sale en la web
 * ni al contratar. Se ofrece justo despues del primer cobro mensual («pasate a 3 meses y
 * ahorrate un 10 %»), que es cuando mas funciona segun los datos del sector. Redondeado a euros.
 */
export const DESCUENTO_TRIMESTRAL = 10;
export function precioTrimestral(p: { precio: number }): number {
  return Math.round(p.precio * 3 * (1 - DESCUENTO_TRIMESTRAL / 100));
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
    // Plan de entrada (14 dic 2026): por debajo de toda la competencia espanola. Tope fijo,
    // sin recargas ni cuentas extra, como el plan barato de SetSmart: quien crece, sube.
    id: "inicio",
    nombre: "Inicio",
    mensajesMes: 400,
    precio: 47,
    descripcion: "Para empezar: unas 40 conversaciones al mes.",
    extras: false,
    limites: { equipo: 2, pipelines: 1, etapas: 6, documentos: 5, analisisMes: 0, objetivos: 1, cuentas: 1, testAB: 0 },
  },
  {
    id: "basico",
    nombre: "Básico",
    mensajesMes: 1000,
    precio: 97,
    descripcion: "Para negocios en marcha: unas 100 conversaciones al mes.",
    limites: { equipo: 5, pipelines: 3, etapas: 10, documentos: 20, analisisMes: 1, objetivos: 1, cuentas: 1, testAB: 0 },
  },
  {
    id: "pro",
    nombre: "Pro",
    mensajesMes: 4000,
    precio: 247,
    descripcion: "Para cuentas con movimiento: unas 400 conversaciones al mes.",
    destacado: true,
    limites: { equipo: 15, pipelines: 10, etapas: 25, documentos: 50, analisisMes: 3, objetivos: 2, cuentas: 1, testAB: 1 },
  },
  {
    id: "premium",
    nombre: "Premium",
    mensajesMes: 12000,
    precio: 597,
    descripcion: "Para mucho volumen: unas 1.200 conversaciones al mes.",
    limites: { equipo: null, pipelines: null, etapas: null, documentos: 150, analisisMes: 10, objetivos: 2, cuentas: 3, testAB: 3 },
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
 * Cobros fallidos (plan de precios del 14 dic 2026, con los datos del sector): Stripe
 * reintenta el cobro durante 2 semanas (Smart Retries, 8 intentos) y mandamos 4 avisos, en
 * los dias en que mas cobros se recuperan (0, 3 y 7) y uno de ultima oportunidad (12). El
 * dia 3 la IA se pausa (DIAS_GRACIA_IMPAGO). El dia 14, si sigue sin pagar, la suscripcion se
 * cancela y los datos se guardan DIAS_CONSERVAR_CANCELADAS dias. Al cobrar, todo vuelve solo.
 */
export const COBROS_FALLIDOS = {
  avisos: [0, 3, 7, 12] as const,
  diasCancelar: 14,
};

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

/**
 * Respuestas extra: 1.000 para el mes en curso (no se acumulan). Se compran a mano o se
 * activan solas con un tope mensual que pone el cliente. Nunca se cobran sin que el cliente
 * lo haya activado.
 *
 * Precio segun el plan (decision de Mariona, 13 dic 2026, como hace SetSmart): la recarga es
 * para un pico puntual, no para sustituir al plan. Por eso cada respuesta de recarga sale un
 * poco MAS CARA que la del propio plan y que la del plan siguiente: si te pasa cada mes,
 * subir de plan siempre sale mejor. Antes era 49 € para todos y salia mas barato recargar
 * que subir de plan. La regla esta en tests/recargas.test.ts.
 *   Basico 97 € / 1.000 = 0,097 €  -> recarga 99 € (0,099 €)
 *   Pro    247 € / 4.000 = 0,062 € -> recarga 69 € (0,069 €)
 *   Premium 597 € / 12.000 = 0,050 € -> recarga 55 € (0,055 €)
 */
export const RECARGA_RESPUESTAS = {
  cantidad: 1000,
  // Inicio no tiene recargas: tope fijo, para mas se sube al Basico.
  precios: { basico: 99, pro: 69, premium: 55 } as Partial<Record<PlanCatalogo["id"], number>>,
  /** Tope de recargas automaticas al mes que puede elegir el cliente. */
  topeMaximo: 5,
};

/** Precio de una recarga de respuestas para un plan; null si ese plan no puede recargar. */
export function precioRecarga(planId: string | null | undefined): number | null {
  const precios = RECARGA_RESPUESTAS.precios as Record<string, number>;
  return planId && planId in precios ? precios[planId] : null;
}

/** Plan siguiente en el catalogo (para sugerir subir en vez de recargar); null si es el mas alto. */
export function planSiguiente(planId: string | null | undefined): PlanCatalogo | null {
  const i = PLANES_CATALOGO.findIndex((p) => p.id === planId);
  return i >= 0 && i < PLANES_CATALOGO.length - 1 ? PLANES_CATALOGO[i + 1] : null;
}

/**
 * Cuenta extra (decision de Mariona, 13 dic 2026): desde el Basico (Inicio no, 14 dic 2026) se puede conectar otra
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

/** Recarga de analisis de conversaciones (pago unico, se suma a los del plan). */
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

/**
 * Campanas de palabra clave con lead magnet (13-14 dic 2026). Analisis de la competencia
 * (14 dic 2026): ManyChat da 4 disparadores en el plan gratis y automatizaciones ilimitadas
 * desde Essential (14-17 $/mes); SetSmart dice que todos sus planes incluyen todas las
 * funciones y solo se paga por volumen. Por eso aqui van SIN LIMITE en todos los planes: lo
 * que se paga son las respuestas de la IA. `maximoPorCuenta` es solo un tope tecnico.
 */
export const LEAD_MAGNETS = {
  maximoPorCuenta: 50,
  /** Tamano maximo del documento subido (el bucket ya limita a 20 MB). */
  maximoMb: 20,
};
