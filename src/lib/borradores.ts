import "server-only";
import { db } from "@/db";
import { borradoresIa, cerebros } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { deliverMessage, type DeliverResult } from "@/lib/channels/deliver";

/**
 * Modo supervisado: con la cuenta en este modo, lo que la IA iba a enviar se guarda como
 * borrador (uno por conversacion: el nuevo sustituye al anterior) y se avisa al equipo.
 * Una persona lo envia tal cual, lo edita o lo descarta desde la conversacion.
 */

export async function modoSupervisado(tenantId: string): Promise<boolean> {
  const [c] = await db.select({ s: cerebros.modoSupervisado }).from(cerebros).where(eq(cerebros.tenantId, tenantId)).limit(1);
  return c?.s ?? false;
}

export async function guardarBorrador(tenantId: string, conversationId: string, texto: string): Promise<void> {
  const [previo] = await db
    .select({ id: borradoresIa.id })
    .from(borradoresIa)
    .where(and(eq(borradoresIa.tenantId, tenantId), eq(borradoresIa.conversationId, conversationId), eq(borradoresIa.estado, "pendiente")))
    .limit(1);
  if (previo) {
    await db.update(borradoresIa).set({ texto, createdAt: new Date() }).where(eq(borradoresIa.id, previo.id));
    return;
  }
  await db.insert(borradoresIa).values({ tenantId, conversationId, texto });
  try {
    const { avisarEquipo } = await import("@/lib/recargas");
    await avisarEquipo(tenantId, {
      title: "Tu setter tiene una respuesta para revisar",
      body: texto.slice(0, 120),
      url: `/conversations/${conversationId}`,
      tag: `borrador-${conversationId}`,
      kind: "borrador",
    });
  } catch (err) {
    console.error("[borradores] aviso", err instanceof Error ? err.message : err);
  }
}

/**
 * Lo que la IA quiere enviar: si la cuenta esta en modo supervisado (y no es el simulador),
 * queda como borrador; si no, sale por el camino normal.
 */
export async function enviarOGuardar(
  tenantId: string,
  conversationId: string,
  provider: string | null,
  texto: string
): Promise<DeliverResult & { borrador?: boolean }> {
  if (provider !== "simulador" && (await modoSupervisado(tenantId))) {
    await guardarBorrador(tenantId, conversationId, texto);
    return { ok: true, messageId: null, borrador: true };
  }
  return deliverMessage(conversationId, { text: texto }, "agent");
}
