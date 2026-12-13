/**
 * Catalogo de planes de GoodWood (zona del cliente: se cambia aqui y en ningun otro sitio).
 *
 * PROPUESTA del 13 dic 2026, pendiente de que Mariona decida los precios finales.
 * Dos modalidades con los mismos limites; la unica diferencia es el acompanamiento:
 *   autonomo    la cuenta lo configura todo por su cuenta
 *   acompanado  el equipo GoodWood monta el cerebro con su metodo y acompana cada mes
 *
 * Cambiar un precio aqui crea un precio nuevo en Stripe al pulsar "Sincronizar precios"
 * en el panel de administradora; los clientes que ya pagan siguen con el suyo.
 */

export type Modalidad = "autonomo" | "acompanado";

export interface PlanCatalogo {
  id: "basico" | "pro" | "premium";
  nombre: string;
  /** Respuestas de la IA al mes. */
  mensajesMes: number;
  /** Euros al mes, por modalidad. */
  precio: Record<Modalidad, number>;
  descripcion: string;
  destacado?: boolean;
}

export const MODALIDADES: Record<Modalidad, { nombre: string; incluye: string[] }> = {
  autonomo: {
    nombre: "Por tu cuenta",
    incluye: [
      "Setter de IA en Instagram y Facebook",
      "Estrategia de setting GoodWood de base",
      "Cerebro con tus instrucciones y documentos",
      "CRM con pipeline, contactos y conversaciones",
    ],
  },
  acompanado: {
    nombre: "Con acompanamiento",
    incluye: [
      "Todo lo de Por tu cuenta",
      "Montamos tu cerebro con nuestro metodo en una llamada de arranque",
      "Revision mensual de conversaciones y mejoras del cerebro",
      "Soporte directo por WhatsApp",
    ],
  },
};

export const PLANES_CATALOGO: PlanCatalogo[] = [
  {
    id: "basico",
    nombre: "Basico",
    mensajesMes: 1000,
    precio: { autonomo: 97, acompanado: 497 },
    descripcion: "Para empezar: unas 100 conversaciones al mes.",
  },
  {
    id: "pro",
    nombre: "Pro",
    mensajesMes: 4000,
    precio: { autonomo: 247, acompanado: 997 },
    descripcion: "Para cuentas con movimiento: unas 400 conversaciones al mes.",
    destacado: true,
  },
  {
    id: "premium",
    nombre: "Premium",
    mensajesMes: 12000,
    precio: { autonomo: 597, acompanado: 1997 },
    descripcion: "Para mucho volumen: unas 1.200 conversaciones al mes.",
  },
];

/** Dias de prueba gratis al contratar (0 = sin prueba). */
export const DIAS_PRUEBA = 7;

/** Dias de margen tras un cobro fallido antes de pausar la IA. */
export const DIAS_GRACIA_IMPAGO = 3;
