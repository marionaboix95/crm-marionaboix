import "server-only";
import { db } from "@/db";
import { cerebroDocumentos, pipelineStages, pipelines, tenantMembers, tenants } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { PLANES_CATALOGO, type LimitesPlan } from "../../config/planes";

/**
 * Limites de cada plan (config/planes.ts). Se comprueban en el servidor al crear: si la
 * cuenta ya esta en el limite, no se crea y se devuelve un mensaje para mejorar de plan.
 * Bajar de plan nunca borra nada: solo impide crear mas hasta quedar por debajo.
 */
export type Recurso = "equipo" | "pipelines" | "etapas" | "documentos";

const SIN_LIMITE: LimitesPlan = { equipo: null, pipelines: null, etapas: null, documentos: 50, analisisMes: 10, objetivos: 2, cuentas: 50, testAB: 3 };

export function limitesDePlan(planId: string | null | undefined): LimitesPlan {
  if (planId === "interno") return SIN_LIMITE;
  const p = PLANES_CATALOGO.find((x) => x.id === planId);
  // Sin plan (alta a medias): los limites del plan mas pequeno.
  return p?.limites ?? PLANES_CATALOGO[0].limites;
}

const NOMBRES: Record<Recurso, [string, string]> = {
  equipo: ["persona en el equipo", "personas en el equipo"],
  pipelines: ["pipeline", "pipelines"],
  etapas: ["etapa por pipeline", "etapas por pipeline"],
  documentos: ["documento en el cerebro", "documentos en el cerebro"],
};

export function mensajeLimite(recurso: Recurso, limite: number, plan: string): string {
  const [uno, varios] = NOMBRES[recurso];
  return `Tu plan ${plan} incluye hasta ${limite} ${limite === 1 ? uno : varios}. Mejora tu plan en «Mi plan» para añadir más.`;
}

export async function planDeCuenta(tenantId: string): Promise<string> {
  const [t] = await db.select({ plan: tenants.plan }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  return t?.plan ?? "sin_plan";
}

export async function usoDeRecurso(tenantId: string, recurso: Recurso, pipelineId?: string): Promise<number> {
  const contar = async (q: Promise<Array<{ n: number }>>) => (await q)[0]?.n ?? 0;
  switch (recurso) {
    case "equipo":
      return contar(db.select({ n: sql<number>`count(*)::int` }).from(tenantMembers)
        .where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.active, true))));
    case "pipelines":
      return contar(db.select({ n: sql<number>`count(*)::int` }).from(pipelines).where(eq(pipelines.tenantId, tenantId)));
    case "etapas":
      if (!pipelineId) return 0;
      return contar(db.select({ n: sql<number>`count(*)::int` }).from(pipelineStages)
        .where(and(eq(pipelineStages.tenantId, tenantId), eq(pipelineStages.pipelineId, pipelineId))));
    case "documentos":
      return contar(db.select({ n: sql<number>`count(*)::int` }).from(cerebroDocumentos).where(eq(cerebroDocumentos.tenantId, tenantId)));
  }
}

/** ¿Se puede crear uno mas? Si no, `error` trae el mensaje para la persona. */
export async function puedeCrear(
  tenantId: string,
  recurso: Recurso,
  opts?: { pipelineId?: string }
): Promise<{ ok: true } | { ok: false; error: string; limite: number; usado: number }> {
  const plan = await planDeCuenta(tenantId);
  const limite = limitesDePlan(plan)[recurso];
  if (limite === null) return { ok: true };
  const usado = await usoDeRecurso(tenantId, recurso, opts?.pipelineId);
  if (usado < limite) return { ok: true };
  const nombre = PLANES_CATALOGO.find((p) => p.id === plan)?.nombre ?? "actual";
  return { ok: false, error: mensajeLimite(recurso, limite, nombre), limite, usado };
}

/** Uso y limites de todo, para «Mi plan» y la guia de inicio. */
export async function resumenLimites(tenantId: string) {
  const plan = await planDeCuenta(tenantId);
  const limites = limitesDePlan(plan);
  const [principal] = await db.select({ id: pipelines.id }).from(pipelines)
    .where(and(eq(pipelines.tenantId, tenantId), eq(pipelines.isDefault, true))).limit(1);
  const [equipo, nPipelines, etapas, documentos] = await Promise.all([
    usoDeRecurso(tenantId, "equipo"),
    usoDeRecurso(tenantId, "pipelines"),
    usoDeRecurso(tenantId, "etapas", principal?.id),
    usoDeRecurso(tenantId, "documentos"),
  ]);
  return {
    limites,
    uso: { equipo, pipelines: nPipelines, etapas, documentos },
  };
}

/**
 * Puede separar call setting y closing en el pipeline y en el panel: planes con las dos
 * llamadas (Pro y Premium) y las superadministradoras (plan interno).
 */
export async function veLasDosLlamadas(tenantId: string, esSuperadmin = false): Promise<boolean> {
  if (esSuperadmin) return true;
  return limitesDePlan(await planDeCuenta(tenantId)).objetivos === 2;
}

/** Variantes activas que permite el test A/B del plan (0 = el plan no tiene test A/B). */
export async function variantesPermitidas(tenantId: string): Promise<number> {
  return limitesDePlan(await planDeCuenta(tenantId)).testAB;
}
