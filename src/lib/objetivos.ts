import "server-only";
import { db } from "@/db";
import { pipelineStages, pipelines } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { puedeCrear } from "@/lib/limites";

/**
 * Con el objetivo "ambos", cada llamada tiene su etapa: «Agendado» (llamada de conocimiento)
 * y «Agendado a venta». Se crea sola si falta y el plan tiene sitio.
 */
export async function asegurarEtapaVenta(tenantId: string): Promise<void> {
  const [p] = await db.select({ id: pipelines.id }).from(pipelines)
    .where(and(eq(pipelines.tenantId, tenantId), eq(pipelines.isDefault, true))).limit(1);
  if (!p) return;
  const [existe] = await db.select({ id: pipelineStages.id }).from(pipelineStages)
    .where(and(eq(pipelineStages.pipelineId, p.id), eq(pipelineStages.key, "agendado_venta"))).limit(1);
  if (existe) return;
  if (!(await puedeCrear(tenantId, "etapas", { pipelineId: p.id })).ok) return;
  const [agendado] = await db.select({ order: pipelineStages.order }).from(pipelineStages)
    .where(and(eq(pipelineStages.pipelineId, p.id), eq(pipelineStages.key, "agendado"))).limit(1);
  const orden = (agendado?.order ?? 3) + 1;
  await db.update(pipelineStages).set({ order: sql`${pipelineStages.order} + 1` })
    .where(and(eq(pipelineStages.pipelineId, p.id), sql`${pipelineStages.order} >= ${orden}`));
  await db.insert(pipelineStages).values({
    tenantId,
    pipelineId: p.id,
    key: "agendado_venta",
    name: "Agendado a venta",
    color: "#14b8a6",
    order: orden,
    isWon: true,
    llamada: "closing",
    instruccion: "Ha reservado la llamada de venta (closing).",
  });
  await db.update(pipelineStages)
    .set({ instruccion: "Ha reservado la llamada de conocimiento (call setting).", llamada: "setting" })
    .where(and(eq(pipelineStages.pipelineId, p.id), eq(pipelineStages.key, "agendado"), sql`${pipelineStages.instruccion} = 'Ha reservado la llamada.'`));
}
