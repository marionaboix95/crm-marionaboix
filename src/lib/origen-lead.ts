import "server-only";
import { db } from "@/db";
import { activities, campanasLead, cerebros, contacts, deals, messages, pipelineStages, pipelines } from "@/db/schema";
import { and, asc, desc, eq } from "drizzle-orm";
import { setDealStage } from "@/lib/deals/stage";
import { detectarPalabra, etiquetaOrigen, tieneOrigen } from "@/lib/origen-lead-reglas";

/**
 * Todo lead acaba en el MISMO pipeline (el principal), con una etiqueta que dice de
 * donde viene: «Nuevo seguidor» (le escribimos nosotros), «Palabra clave: X» (escribio
 * o comento una palabra) o «Mensaje directo» (escribio sin mas). Se llama cuando la IA
 * ya ha decidido que es un posible cliente, asi los amigos no entran al pipeline.
 */
export async function palabrasClave(tenantId: string): Promise<string[]> {
  const campanas = await db
    .select({ palabras: campanasLead.palabras })
    .from(campanasLead)
    .where(and(eq(campanasLead.tenantId, tenantId), eq(campanasLead.activa, true)));
  const [c] = await db.select({ p: cerebros.comentariosPalabras, reglas: cerebros.comentariosReglas }).from(cerebros).where(eq(cerebros.tenantId, tenantId)).limit(1);
  return [...campanas.map((x) => x.palabras), c?.p ?? "", ...(c?.reglas ?? []).map((r) => r.palabra)]
    .flatMap((t) => t.split(/[,;\n]/))
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);
}

/** Etapa de entrada: «Ha contestado» si existe; si no, la primera abierta. */
async function etapaEntrada(tenantId: string) {
  const [p] = await db.select().from(pipelines).where(and(eq(pipelines.tenantId, tenantId), eq(pipelines.isDefault, true))).limit(1);
  if (!p) return null;
  const etapas = await db.select().from(pipelineStages).where(eq(pipelineStages.pipelineId, p.id)).orderBy(asc(pipelineStages.order));
  const abiertas = etapas.filter((e) => !e.isWon && !e.isLost);
  return { pipelineId: p.id, etapa: abiertas.find((e) => /ha contestado/i.test(e.name)) ?? abiertas.find((e) => !/mensaje enviado/i.test(e.name)) ?? abiertas[0] ?? null };
}

export async function asegurarEnPipeline(tenantId: string, contactId: string, conversationId: string | null): Promise<void> {
  const [c] = await db.select({ name: contacts.name, tags: contacts.tags }).from(contacts).where(and(eq(contacts.id, contactId), eq(contacts.tenantId, tenantId))).limit(1);
  if (!c) return;
  const tags = c.tags ?? [];

  if (!tieneOrigen(tags)) {
    let primero = "";
    if (conversationId) {
      const [m] = await db
        .select({ body: messages.body })
        .from(messages)
        .where(and(eq(messages.conversationId, conversationId), eq(messages.direction, "in")))
        .orderBy(asc(messages.createdAt))
        .limit(1);
      primero = m?.body ?? "";
    }
    const palabra = detectarPalabra(primero, await palabrasClave(tenantId));
    const etiqueta = etiquetaOrigen(tags, palabra);
    await db.update(contacts).set({ tags: [...tags, etiqueta], updatedAt: new Date() }).where(eq(contacts.id, contactId));
  }

  const entrada = await etapaEntrada(tenantId);
  if (!entrada?.etapa) return;
  const [abierta] = await db
    .select({ id: deals.id })
    .from(deals)
    .innerJoin(pipelineStages, eq(deals.stageId, pipelineStages.id))
    .where(and(eq(deals.contactId, contactId), eq(pipelineStages.pipelineId, entrada.pipelineId)))
    .orderBy(desc(deals.updatedAt))
    .limit(1);
  if (abierta) return;
  const [nueva] = await db
    .insert(deals)
    .values({ title: c.name, stageId: entrada.etapa.id, contactId, tenantId })
    .returning({ id: deals.id });
  await setDealStage({ tenantId, dealId: nueva.id, stageId: entrada.etapa.id, justCreated: true });
  await db.insert(activities).values({ type: "note", description: `Entra al pipeline en «${entrada.etapa.name}»`, contactId, tenantId });
}
