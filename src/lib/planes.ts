import "server-only";
import { db } from "@/db";
import { messages, tenants } from "@/db/schema";
import { and, eq, gte, sql } from "drizzle-orm";

/**
 * Planes de la plataforma (Mariona, 13 dic 2026). La IA y Zernio los paga la cuenta
 * principal, asi que cada plan limita cuantos mensajes de IA puede enviar una cuenta al
 * mes. Por ahora se eligen gratis; el precio se muestra para cuando se cobre.
 *
 * Coste estimado por mensaje de IA (Claude Haiku via OpenRouter, con cerebro y
 * documentos en el prompt): ~0,01 €. Asi el coste de IA de cada plan queda muy por
 * debajo del precio (ver `costeEstimadoMes`).
 */
export interface Plan {
  id: string;
  nombre: string;
  /** Euros al mes. 0 = interno o sin plan. */
  precio: number;
  /** Mensajes de IA al mes. null = sin limite. */
  mensajesMes: number | null;
  descripcion: string;
  elegible: boolean;
}

export const COSTE_ESTIMADO_MENSAJE_EUR = 0.01;

export const PLANES: Plan[] = [
  { id: "sin_plan", nombre: "Sin plan", precio: 0, mensajesMes: 0, descripcion: "La IA no responde hasta elegir un plan.", elegible: false },
  { id: "basico", nombre: "Basico", precio: 500, mensajesMes: 2000, descripcion: "Para empezar: hasta 2.000 respuestas de la IA al mes.", elegible: true },
  { id: "pro", nombre: "Pro", precio: 1000, mensajesMes: 5000, descripcion: "Para cuentas con movimiento: hasta 5.000 respuestas al mes.", elegible: true },
  { id: "premium", nombre: "Premium", precio: 2000, mensajesMes: 12000, descripcion: "Para mucho volumen: hasta 12.000 respuestas al mes.", elegible: true },
  { id: "interno", nombre: "Interno", precio: 0, mensajesMes: null, descripcion: "Cuenta de la plataforma, sin limite.", elegible: false },
];

export function planPorId(id: string | null | undefined): Plan {
  return PLANES.find((p) => p.id === id) ?? PLANES[0];
}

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

export interface UsoPlan {
  plan: Plan;
  usados: number;
  limite: number | null;
  restantes: number | null;
  agotado: boolean;
}

export async function usoDelPlan(tenantId: string): Promise<UsoPlan> {
  const [cuenta] = await db.select({ plan: tenants.plan }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  const plan = planPorId(cuenta?.plan);
  const usados = await mensajesIaDelMes(tenantId);
  const limite = plan.mensajesMes;
  return {
    plan,
    usados,
    limite,
    restantes: limite === null ? null : Math.max(0, limite - usados),
    agotado: limite !== null && usados >= limite,
  };
}

export function costeEstimadoMes(mensajes: number): number {
  return Math.round(mensajes * COSTE_ESTIMADO_MENSAJE_EUR * 100) / 100;
}
