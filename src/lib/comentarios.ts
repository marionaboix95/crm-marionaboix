import "server-only";
import { db } from "@/db";
import { cerebros, comentariosRespondidos } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getAccountByZernioId } from "@/lib/channels/accounts";
import { zernioFetch } from "@/lib/zernio/client";
import type { ZernioWebhookPayload } from "@/lib/zernio/types";
import { coincide, dentroDePlazo, leerPalabras, mensajeDeRegla, mensajePrivado, reglaParaComentario, type ReglaComentario } from "@/lib/comentarios-reglas";

/**
 * Comentario a mensaje privado: cuando alguien comenta un post o reel (con una de las
 * palabras clave, si la cuenta las puso), se le manda un mensaje privado con la respuesta
 * privada oficial de Meta. Una por comentario y en 7 dias, como permite Meta. Si contesta,
 * la conversacion sigue con el setter de IA como cualquier otro mensaje. Apagado por defecto.
 */

interface ComentarioPayload {
  id?: string;
  platformPostId?: string | null;
  postId?: string | null;
  platform?: string;
  text?: string;
  createdAt?: string;
  isReply?: boolean;
  author?: { id?: string; username?: string; name?: string; isOwnAccount?: boolean };
}

export async function procesarComentario(payload: ZernioWebhookPayload): Promise<{ status: "processed" | "ignored"; reason?: string }> {
  const c = (payload as { comment?: ComentarioPayload }).comment;
  const ignorar = (reason: string) => ({ status: "ignored" as const, reason });
  if (!c?.id) return ignorar("comentario sin id");
  const plataforma = (c.platform ?? payload.account?.platform ?? "").toLowerCase();
  if (plataforma !== "instagram" && plataforma !== "facebook") return ignorar(`plataforma ${plataforma}`);
  if (c.author?.isOwnAccount) return ignorar("comentario propio");
  if (c.isReply) return ignorar("respuesta a otro comentario");
  if (!dentroDePlazo(c.createdAt)) return ignorar("fuera de los 7 dias");

  const zernioAccountId = payload.account?.accountId ?? payload.account?.id;
  const cuenta = await getAccountByZernioId(zernioAccountId);
  if (!cuenta) return ignorar("cuenta no registrada");

  const post = c.platformPostId ?? c.postId;

  // 1) Campanas de lead magnet: si el comentario lleva la palabra de una, va primero.
  const { prepararEntrega, marcarErrorEntrega } = await import("@/lib/lead-magnet");
  const entrega = await prepararEntrega({ tenantId: cuenta.tenantId, commentId: c.id, platform: plataforma, texto: c.text ?? "", autor: c.author });
  if (entrega && "yaRespondido" in entrega) return ignorar("ya respondido");
  if (entrega) {
    if (!post || !zernioAccountId) {
      await marcarErrorEntrega(entrega.entregaId, "sin post o cuenta");
      return ignorar("sin post");
    }
    const r = await zernioFetch<{ status?: string }>(
      `/inbox/comments/${encodeURIComponent(post)}/${encodeURIComponent(c.id)}/private-reply`,
      { method: "POST", body: { accountId: zernioAccountId, message: entrega.mensaje }, noRetry: true }
    );
    if (!r.success) {
      await marcarErrorEntrega(entrega.entregaId, r.error.message);
      return ignorar(`no se pudo responder: ${r.error.message}`);
    }
    return { status: "processed" };
  }

  // 2) Regla general de comentario a mensaje privado.
  const [cfg] = await db
    .select({ activos: cerebros.comentariosActivos, palabras: cerebros.comentariosPalabras, mensaje: cerebros.comentariosMensaje, reglas: cerebros.comentariosReglas })
    .from(cerebros)
    .where(eq(cerebros.tenantId, cuenta.tenantId))
    .limit(1);
  if (!cfg?.activos) return ignorar("desactivado en la cuenta");
  // Palabras una a una (cada una con su mensaje y documento); si no hay, la lista de antes.
  const reglas = (cfg.reglas ?? []) as ReglaComentario[];
  const regla = reglas.length ? reglaParaComentario(c.text ?? "", reglas) : null;
  if (reglas.length && !regla) return ignorar("sin palabra clave");
  if (!reglas.length && (!cfg.palabras?.trim() || !coincide(c.text ?? "", leerPalabras(cfg.palabras)))) return ignorar("sin palabra clave");

  // Una sola vez por comentario, aunque el webhook llegue repetido.
  const reservado = await db
    .insert(comentariosRespondidos)
    .values({ tenantId: cuenta.tenantId, commentId: c.id, platform: plataforma, autor: c.author?.username ?? c.author?.name ?? null, texto: (c.text ?? "").slice(0, 500) })
    .onConflictDoNothing()
    .returning({ id: comentariosRespondidos.id });
  if (!reservado.length) return ignorar("ya respondido");

  if (!post || !zernioAccountId) {
    await db.update(comentariosRespondidos).set({ estado: "error", error: "sin post o cuenta" }).where(eq(comentariosRespondidos.id, reservado[0].id));
    return ignorar("sin post");
  }
  const r = await zernioFetch<{ status?: string }>(
    `/inbox/comments/${encodeURIComponent(post)}/${encodeURIComponent(c.id)}/private-reply`,
    { method: "POST", body: { accountId: zernioAccountId, message: regla ? mensajeDeRegla(regla, c.author?.name) : mensajePrivado(cfg.mensaje, c.author?.name) }, noRetry: true }
  );
  if (!r.success) {
    await db.update(comentariosRespondidos).set({ estado: "error", error: r.error.message.slice(0, 300) }).where(eq(comentariosRespondidos.id, reservado[0].id));
    return ignorar(`no se pudo responder: ${r.error.message}`);
  }
  return { status: "processed" };
}
