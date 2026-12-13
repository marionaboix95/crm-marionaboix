import "server-only";
import { db } from "@/db";
import { messages, tenants } from "@/db/schema";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { fechaDeBorrado } from "@/lib/retencion";
import {
  ACOMPANAMIENTO,
  DIAS_CONSERVAR_CANCELADAS,
  DIAS_GRACIA_IMPAGO,
  INCLUIDO_EN_PLANES,
  PLANES_CATALOGO,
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
  /** Euros al mes (0 si interno o sin plan). */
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
/** Modo pausa (oferta para quedarse): la IA no contesta, todo se guarda. Ver config/planes.ts › RETENCION. */
export const PLAN_PAUSA: Plan = {
  id: "pausa",
  nombre: "Modo pausa",
  precio: 1.99,
  mensajesMes: 0,
  descripcion: "Tu setter descansa: no contesta, pero todo sigue guardado y conectado.",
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

export function planPorId(id: string | null | undefined): Plan {
  if (id === "interno") return INTERNO;
  if (id === "pausa") return PLAN_PAUSA;
  const p = PLANES_CATALOGO.find((x) => x.id === id);
  if (!p) return SIN_PLAN;
  return {
    id: p.id,
    nombre: p.nombre,
    precio: p.precio,
    mensajesMes: p.mensajesMes,
    descripcion: p.descripcion,
    elegible: true,
  };
}

/** Todos los planes que se pueden asignar (para validar entradas). */
export const PLANES: Plan[] = [SIN_PLAN, ...PLANES_CATALOGO.map((p) => planPorId(p.id)), INTERNO];

export { ACOMPANAMIENTO, INCLUIDO_EN_PLANES, PLANES_CATALOGO };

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
  /** Cuenta cancelada: dia en que se borran sus datos si no vuelve (ISO). */
  borradoEl?: string | null;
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
  /** true si tiene contratado el servicio de acompanamiento. */
  acompanamiento: boolean;
  usados: number;
  /** Respuestas del plan + recargas del mes. */
  limite: number | null;
  /** Respuestas extra compradas este mes. */
  extra: number;
  restantes: number | null;
  agotado: boolean;
  facturacion: Facturacion;
  /** Motivo si la IA no puede responder. */
  motivoBloqueo: string | null;
}

export async function usoDelPlan(tenantId: string): Promise<UsoPlan> {
  // Varias cuentas por plan: el plan, el pago y las respuestas son de la cuenta principal y
  // se comparten entre todas sus cuentas (src/lib/multicuenta.ts).
  const { principalDe, idsDelGrupo, cuentaSinPlaza } = await import("@/lib/multicuenta");
  const { respuestasDeExtras } = await import("@/lib/multicuenta-reglas");
  const principalId = await principalDe(tenantId);
  const [cuenta] = await db
    .select({
      plan: tenants.plan,
      modalidad: tenants.modalidad,
      cortesia: tenants.cortesia,
      estadoPago: tenants.estadoPago,
      pagoFallidoDesde: tenants.pagoFallidoDesde,
      cuentasExtra: tenants.cuentasExtra,
      stripeSubscriptionId: tenants.stripeSubscriptionId,
      suscripcionHasta: tenants.suscripcionHasta,
    })
    .from(tenants)
    .where(eq(tenants.id, principalId))
    .limit(1);
  const plan = planPorId(cuenta?.plan);
  const facturacion = evaluarFacturacion({
    plan: cuenta?.plan ?? "sin_plan",
    cortesia: cuenta?.cortesia ?? false,
    estadoPago: cuenta?.estadoPago ?? "sin_suscripcion",
    pagoFallidoDesde: cuenta?.pagoFallidoDesde ?? null,
  });
  if (cuenta?.estadoPago === "cancelada" && cuenta.stripeSubscriptionId && cuenta.suscripcionHasta && !cuenta.cortesia) {
    facturacion.borradoEl = fechaDeBorrado(cuenta.suscripcionHasta, DIAS_CONSERVAR_CANCELADAS).toISOString();
  }
  const { extrasDelMes } = await import("@/lib/recargas");
  const ids = await idsDelGrupo(principalId);
  const [usados, { extra }, sinPlaza] = await Promise.all([
    mensajesIaDelGrupo(ids),
    extrasDelMes(principalId),
    principalId === tenantId ? Promise.resolve(false) : cuentaSinPlaza(tenantId),
  ]);
  const limite = plan.mensajesMes === null ? null : plan.mensajesMes + respuestasDeExtras(cuenta?.cuentasExtra ?? 0) + extra;
  const sinMensajes = limite !== null && usados >= limite;

  let motivoBloqueo: string | null = null;
  if (plan.id === "sin_plan") motivoBloqueo = "La cuenta no tiene plan";
  else if (plan.id === "pausa") motivoBloqueo = "Modo pausa: tu setter no contesta hasta que vuelvas a tu plan";
  else if (facturacion.bloqueadaPorPago) motivoBloqueo = "IA pausada por falta de pago";
  else if (sinPlaza) motivoBloqueo = "Esta cuenta extra no esta incluida en el plan";
  else if (sinMensajes) motivoBloqueo = "Limite de mensajes del plan alcanzado";

  return {
    plan,
    acompanamiento: cuenta?.modalidad === "acompanado",
    usados,
    limite,
    extra,
    restantes: limite === null ? null : Math.max(0, limite - usados),
    agotado: motivoBloqueo !== null,
    facturacion,
    motivoBloqueo,
  };
}

/** Respuestas de la IA de este mes sumando varias cuentas (las de un mismo plan). */
export async function mensajesIaDelGrupo(ids: string[]): Promise<number> {
  if (ids.length === 1) return mensajesIaDelMes(ids[0]);
  const [fila] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(messages)
    .where(
      and(
        inArray(messages.tenantId, ids),
        eq(messages.origin, "agent"),
        eq(messages.direction, "out"),
        gte(messages.createdAt, inicioDeMes())
      )
    );
  return Number(fila?.n ?? 0);
}

export function costeEstimadoMes(mensajes: number): number {
  return Math.round(mensajes * COSTE_ESTIMADO_MENSAJE_EUR * 100) / 100;
}

/**
 * Uso del plan para cuando la IA va a contestar: manda el aviso del 80/100 % y, si se acabo
 * y el cliente tiene la recarga automatica activada, recarga antes de rendirse.
 */
export async function usoParaResponder(tenantId: string): Promise<UsoPlan> {
  const { intentarRecargaAuto, revisarAvisoUso } = await import("@/lib/recargas");
  const { principalDe } = await import("@/lib/multicuenta");
  // Recargas y avisos van a la cuenta principal: es la que paga y la que comparte respuestas.
  const principalId = await principalDe(tenantId);
  let uso = await usoDelPlan(tenantId);
  if (uso.agotado && uso.motivoBloqueo === "Limite de mensajes del plan alcanzado") {
    if (await intentarRecargaAuto(principalId)) uso = await usoDelPlan(tenantId);
  }
  revisarAvisoUso(principalId, uso.usados, uso.limite).catch(() => {});
  return uso;
}
