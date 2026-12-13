import "server-only";
import { db } from "@/db";
import { messages, tenants } from "@/db/schema";
import { and, eq, gte, sql } from "drizzle-orm";
import {
  DIAS_GRACIA_IMPAGO,
  MODALIDADES,
  PLANES_CATALOGO,
  type Modalidad,
} from "../../config/planes";

/**
 * Planes y uso. La IA y Zernio los paga la cuenta principal, asi que cada plan limita
 * las respuestas de la IA al mes. El catalogo (precios y limites) vive en config/planes.ts.
 *
 * Coste estimado por respuesta de la IA (Claude Haiku via OpenRouter, con cerebro y
 * documentos en el prompt): ~0,01 € (a proposito por lo alto).
 */
export interface Plan {
  id: string;
  nombre: string;
  /** Euros al mes de la modalidad pedida (0 si interno o sin plan). */
  precio: number;
  /** Respuestas de la IA al mes. null = sin limite. */
  mensajesMes: number | null;
  descripcion: string;
  elegible: boolean;
}

export const COSTE_ESTIMADO_MENSAJE_EUR = 0.01;

const SIN_PLAN: Plan = {
  id: "sin_plan",
  nombre: "Sin plan",
  precio: 0,
  mensajesMes: 0,
  descripcion: "La IA no responde hasta tener un plan.",
  elegible: false,
};
const INTERNO: Plan = {
  id: "interno",
  nombre: "Interno",
  precio: 0,
  mensajesMes: null,
  descripcion: "Cuenta de la plataforma, sin limite.",
  elegible: false,
};

export function esModalidad(valor: unknown): valor is Modalidad {
  return valor === "autonomo" || valor === "acompanado";
}

export function planPorId(id: string | null | undefined, modalidad: Modalidad = "autonomo"): Plan {
  if (id === "interno") return INTERNO;
  const p = PLANES_CATALOGO.find((x) => x.id === id);
  if (!p) return SIN_PLAN;
  return {
    id: p.id,
    nombre: p.nombre,
    precio: p.precio[modalidad],
    mensajesMes: p.mensajesMes,
    descripcion: p.descripcion,
    elegible: true,
  };
}

/** Todos los planes que se pueden asignar (para validar entradas). */
export const PLANES: Plan[] = [SIN_PLAN, ...PLANES_CATALOGO.map((p) => planPorId(p.id)), INTERNO];

export { MODALIDADES, PLANES_CATALOGO };

/** Primer instante del mes en curso (UTC). */
export function inicioDeMes(ahora = new Date()): Date {
  return new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), 1));
}

/** Respuestas de la IA enviadas este mes por una cuenta. */
export async function mensajesIaDelMes(tenantId: string): Promise<number> {
  const [fila] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(messages)
    .where(
      and(
        eq(messages.tenantId, tenantId),
        eq(messages.origin, "agent"),
        eq(messages.direction, "out"),
        gte(messages.createdAt, inicioDeMes())
      )
    );
  return Number(fila?.n ?? 0);
}

export type EstadoPago = "sin_suscripcion" | "prueba" | "activa" | "impago" | "pausada" | "cancelada";

export interface Facturacion {
  estado: EstadoPago;
  cortesia: boolean;
  /** Dias que quedan antes de pausar la IA por impago (solo en estado impago). */
  diasParaPausa: number | null;
  /** true si la IA esta parada por el pago. */
  bloqueadaPorPago: boolean;
}

/**
 * Regla de cobro (como las apps del sector): un cobro fallido deja 3 dias de margen con
 * aviso; despues la IA se pausa (los datos se quedan); al pagar vuelve sola.
 * Las cuentas de cortesia y la interna nunca se bloquean por pago.
 */
export function evaluarFacturacion(
  cuenta: {
    plan: string;
    cortesia: boolean;
    estadoPago: string;
    pagoFallidoDesde: Date | null;
  },
  ahora = new Date()
): Facturacion {
  const estado = (cuenta.estadoPago as EstadoPago) ?? "sin_suscripcion";
  const exenta = cuenta.cortesia || cuenta.plan === "interno";
  if (exenta) return { estado, cortesia: cuenta.cortesia, diasParaPausa: null, bloqueadaPorPago: false };

  if (estado === "impago") {
    const desde = cuenta.pagoFallidoDesde ?? ahora;
    const limite = desde.getTime() + DIAS_GRACIA_IMPAGO * 86_400_000;
    const quedan = Math.ceil((limite - ahora.getTime()) / 86_400_000);
    return {
      estado,
      cortesia: false,
      diasParaPausa: Math.max(0, quedan),
      bloqueadaPorPago: ahora.getTime() >= limite,
    };
  }
  // Sin suscripcion: solo vale si se lo asigno la administradora (plan de pago sin
  // Stripe todavia = se trata como cortesia implicita mientras no haya cobros).
  const bloqueada = estado === "pausada" || estado === "cancelada";
  return { estado, cortesia: false, diasParaPausa: null, bloqueadaPorPago: bloqueada };
}

export interface UsoPlan {
  plan: Plan;
  modalidad: Modalidad;
  usados: number;
  limite: number | null;
  restantes: number | null;
  agotado: boolean;
  facturacion: Facturacion;
  /** Motivo si la IA no puede responder. */
  motivoBloqueo: string | null;
}

export async function usoDelPlan(tenantId: string): Promise<UsoPlan> {
  const [cuenta] = await db
    .select({
      plan: tenants.plan,
      modalidad: tenants.modalidad,
      cortesia: tenants.cortesia,
      estadoPago: tenants.estadoPago,
      pagoFallidoDesde: tenants.pagoFallidoDesde,
    })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  const modalidad: Modalidad = esModalidad(cuenta?.modalidad) ? cuenta.modalidad : "autonomo";
  const plan = planPorId(cuenta?.plan, modalidad);
  const facturacion = evaluarFacturacion({
    plan: cuenta?.plan ?? "sin_plan",
    cortesia: cuenta?.cortesia ?? false,
    estadoPago: cuenta?.estadoPago ?? "sin_suscripcion",
    pagoFallidoDesde: cuenta?.pagoFallidoDesde ?? null,
  });
  const usados = await mensajesIaDelMes(tenantId);
  const limite = plan.mensajesMes;
  const sinMensajes = limite !== null && usados >= limite;

  let motivoBloqueo: string | null = null;
  if (plan.id === "sin_plan") motivoBloqueo = "La cuenta no tiene plan";
  else if (facturacion.bloqueadaPorPago) motivoBloqueo = "IA pausada por falta de pago";
  else if (sinMensajes) motivoBloqueo = "Limite de mensajes del plan alcanzado";

  return {
    plan,
    modalidad,
    usados,
    limite,
    restantes: limite === null ? null : Math.max(0, limite - usados),
    agotado: motivoBloqueo !== null,
    facturacion,
    motivoBloqueo,
  };
}

export function costeEstimadoMes(mensajes: number): number {
  return Math.round(mensajes * COSTE_ESTIMADO_MENSAJE_EUR * 100) / 100;
}
