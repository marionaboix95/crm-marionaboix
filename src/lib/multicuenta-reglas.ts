/**
 * Reglas puras de varias cuentas por plan y de los ingresos (sin base de datos, con tests).
 * Spec: Premium incluye 3 cuentas; desde el Basico, cuenta extra por 97 €/mes con 1.000
 * respuestas mas al mes. Todas las cuentas de un grupo comparten las respuestas del plan.
 */
import {
  ACOMPANAMIENTO,
  CUENTA_EXTRA,
  MESES_PAGADOS_ANUAL,
  PLANES_CATALOGO,
  precioTrimestral,
  type Periodo,
} from "../../config/planes";

/** false si el plan no admite cuentas extra ni recargas (Inicio: para mas, se sube de plan). */
export function planConExtras(planId: string | null | undefined): boolean {
  const p = PLANES_CATALOGO.find((x) => x.id === planId);
  return p ? p.extras !== false : true;
}

export interface Capacidad {
  /** Incluidas en el plan (la principal cuenta). */
  incluidas: number;
  /** Extra pagadas o regaladas. */
  extra: number;
  /** Cuentas del grupo ahora mismo (principal + adicionales activas). */
  usadas: number;
  /** Total permitido = incluidas + extra. */
  total: number;
  /** Se puede crear otra sin pagar nada (queda hueco incluido o ya pagado). */
  hayHueco: boolean;
  /** Se puede comprar otra cuenta extra (no se ha llegado al maximo). */
  puedeComprarExtra: boolean;
  /** El plan no admite cuentas extra (Inicio): para tener mas, se sube de plan. */
  planSinExtras: boolean;
}

export function cuentasIncluidas(planId: string | null | undefined): number {
  if (planId === "interno") return 50;
  return PLANES_CATALOGO.find((p) => p.id === planId)?.limites.cuentas ?? 1;
}

export function capacidadCuentas(planId: string | null | undefined, extra: number, usadas: number): Capacidad {
  const incluidas = cuentasIncluidas(planId);
  const total = incluidas + Math.max(0, extra);
  return {
    incluidas,
    extra: Math.max(0, extra),
    usadas,
    total,
    hayHueco: usadas < total,
    puedeComprarExtra: planId !== "interno" && planConExtras(planId) && extra < CUENTA_EXTRA.maximo,
    planSinExtras: !planConExtras(planId),
  };
}

/** Respuestas al mes que suman las cuentas extra. */
export function respuestasDeExtras(extra: number): number {
  return Math.max(0, extra) * CUENTA_EXTRA.respuestas;
}

/**
 * Cuentas adicionales que se quedan sin IA porque hay mas cuentas que plazas (por ejemplo,
 * si se bajo de plan o se quito una cuenta extra desde el portal de Stripe). Se queda sin
 * plaza la mas nueva. `adicionales` en orden de creacion; la principal siempre tiene plaza.
 */
export function adicionalesSinPlaza(adicionales: string[], total: number): Set<string> {
  const plazas = Math.max(0, total - 1);
  return new Set(adicionales.slice(plazas));
}

/** Cuota mensual equivalente (en euros) de una cuenta principal, para el MRR del panel. */
export function cuotaMensual(c: {
  plan: string;
  periodo: string;
  cuentasExtra: number;
  acompanamiento: boolean;
  cortesia: boolean;
  estadoPago: string;
}): number {
  if (c.cortesia || c.plan === "interno") return 0;
  if (!["activa", "impago"].includes(c.estadoPago)) return 0;
  const p = PLANES_CATALOGO.find((x) => x.id === c.plan);
  const periodo = c.periodo as Periodo;
  // Equivalente mensual: anual = 10 meses / 12; trimestral = precio de 3 meses / 3.
  const mensual = (precio: number) =>
    periodo === "anual" ? (precio * MESES_PAGADOS_ANUAL) / 12 : periodo === "trimestral" ? precioTrimestral({ precio }) / 3 : precio;
  const plan = p ? mensual(p.precio) : 0;
  const extras = Math.max(0, c.cuentasExtra) * mensual(CUENTA_EXTRA.precio);
  const acomp = c.acompanamiento ? ACOMPANAMIENTO.mensual : 0;
  return Math.round((plan + extras + acomp) * 100) / 100;
}

export type TipoCobro =
  | "plan"
  | "cuenta_extra"
  | "recarga_respuestas"
  | "analisis_extra"
  | "acompanamiento"
  | "montaje"
  | "devolucion"
  | "otro";

export const NOMBRE_COBRO: Record<TipoCobro, string> = {
  plan: "Planes",
  cuenta_extra: "Cuentas extra",
  recarga_respuestas: "Respuestas extra",
  analisis_extra: "Análisis extra",
  acompanamiento: "Acompañamiento",
  montaje: "Montaje express",
  devolucion: "Devoluciones",
  otro: "Otros",
};

/** Las compras que no son la cuota del plan: lo que en el panel se llama «recompras». */
export const RECOMPRAS: TipoCobro[] = ["cuenta_extra", "recarga_respuestas", "analisis_extra", "montaje"];

/**
 * Tipo de una linea de factura de Stripe, por los metadatos de su precio o, si no tiene
 * precio propio (pagos unicos), por los metadatos de la factura.
 */
export function clasificarLinea(linea: { metaPrecio?: Record<string, string> | null }, metaFactura?: Record<string, string> | null): TipoCobro {
  const plan = linea.metaPrecio?.plan;
  if (plan === "cuenta_extra") return "cuenta_extra";
  if (plan === "acompanamiento") return "acompanamiento";
  if (plan && PLANES_CATALOGO.some((p) => p.id === plan)) return "plan";
  const tipo = metaFactura?.tipo ?? "";
  if (tipo.startsWith("recarga_respuestas")) return "recarga_respuestas";
  if (tipo === "recarga_analisis") return "analisis_extra";
  if (tipo === "montaje") return "montaje";
  if (tipo === "acompanamiento") return "acompanamiento";
  if (tipo === "plan") return "plan";
  return "otro";
}
