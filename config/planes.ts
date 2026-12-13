/**
 * Catalogo de GoodWood (zona del cliente: se cambia aqui y en ningun otro sitio).
 *
 * Decision de Mariona (13 dic 2026):
 *   - Los PLANES son para que cada cliente lo configure y lo use por su cuenta. Solo cambia
 *     cuantas respuestas de la IA tiene al mes.
 *   - El ACOMPANAMIENTO (montar y entrenar la IA, revisarla, soporte) es un SERVICIO APARTE,
 *     caro, que se contrata encima de cualquier plan: un pago de puesta en marcha y una cuota
 *     mensual. Se vende en llamada; desde la app se puede pedir esa llamada o contratarlo.
 *
 * PRECIOS PROPUESTOS, pendientes de que Mariona los confirme. Cambiar un precio aqui crea un
 * precio nuevo en Stripe al pulsar "Sincronizar precios"; quien ya paga sigue con el suyo.
 */

export interface PlanCatalogo {
  id: "basico" | "pro" | "premium";
  nombre: string;
  /** Respuestas de la IA al mes. */
  mensajesMes: number;
  /** Euros al mes. */
  precio: number;
  descripcion: string;
  destacado?: boolean;
}

/** Lo que incluyen todos los planes. */
export const INCLUIDO_EN_PLANES = [
  "Setter de IA en Instagram y Facebook",
  "Estrategia de setting GoodWood de base",
  "Cerebro con tus instrucciones y documentos",
  "CRM con pipeline, contactos y conversaciones",
  "Tu equipo dentro de la cuenta",
];

export const PLANES_CATALOGO: PlanCatalogo[] = [
  {
    id: "basico",
    nombre: "Basico",
    mensajesMes: 1000,
    precio: 97,
    descripcion: "Para empezar: unas 100 conversaciones al mes.",
  },
  {
    id: "pro",
    nombre: "Pro",
    mensajesMes: 4000,
    precio: 247,
    descripcion: "Para cuentas con movimiento: unas 400 conversaciones al mes.",
    destacado: true,
  },
  {
    id: "premium",
    nombre: "Premium",
    mensajesMes: 12000,
    precio: 597,
    descripcion: "Para mucho volumen: unas 1.200 conversaciones al mes.",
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
