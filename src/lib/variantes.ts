import "server-only";
import { db } from "@/db";
import { conversations, variantesIa } from "@/db/schema";
import { and, asc, eq, isNull } from "drizzle-orm";
import { BASE, bloqueVariante, elegirVariante } from "@/lib/variantes-reglas";

/** Test A/B de la IA de cada cuenta. Reglas en src/lib/variantes-reglas.ts. */

export async function listarVariantes(tenantId: string) {
  return db.select().from(variantesIa).where(eq(variantesIa.tenantId, tenantId)).orderBy(asc(variantesIa.createdAt));
}

/**
 * Version de la IA de esta conversacion. La primera vez se sortea y se guarda; despues
 * siempre la misma. Devuelve el bloque que hay que anadir al prompt ("" para la base).
 */
export async function bloqueVarianteDeConversacion(tenantId: string, conversationId: string, actual: string | null): Promise<string> {
  // Plan sin test A/B (o que ha bajado de plan): todas las conversaciones con la base.
  const { variantesPermitidas } = await import("@/lib/limites");
  if ((await variantesPermitidas(tenantId)) === 0) return "";
  const variantes = await listarVariantes(tenantId);
  let id = actual;
  if (!id) {
    // Sin variantes activas no se apunta nada: la conversacion entrara en el sorteo si
    // mas adelante se crea un test.
    if (!variantes.some((v) => v.activa)) return "";
    id = elegirVariante(variantes);
    const [hecho] = await db
      .update(conversations)
      .set({ varianteId: id })
      .where(and(eq(conversations.id, conversationId), isNull(conversations.varianteId)))
      .returning({ id: conversations.varianteId });
    if (!hecho) {
      const [ya] = await db.select({ v: conversations.varianteId }).from(conversations).where(eq(conversations.id, conversationId)).limit(1);
      id = ya?.v ?? BASE;
    }
  }
  if (id === BASE) return "";
  const v = variantes.find((x) => x.id === id);
  // Una variante pausada sigue atendiendo sus conversaciones (si no, el test se ensucia);
  // una borrada ya no existe y esas conversaciones vuelven a la base.
  return v ? bloqueVariante(v.instrucciones) : "";
}
