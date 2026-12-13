import "server-only";
import { db } from "@/db";
import { activities, campanasLead, contactIdentities, contacts, deals, entregasLead, pipelineStages } from "@/db/schema";
import { and, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { setDealStage } from "@/lib/deals/stage";
import { bloqueParaIA, campanaParaComentario, codigoEnlace, datosQueFaltan, renderMensaje } from "@/lib/lead-magnet-reglas";

/**
 * Campanas de palabra clave con lead magnet (specs/goodwood/lead-magnets.md).
 *
 *   comentario con la palabra -> respuesta privada de Meta (una por comentario, 7 dias)
 *   con el enlace, o pidiendo antes los datos -> si contesta, el setter de IA sabe de que
 *   campana viene (bloque LEAD MAGNET), pide lo que falte, entrega con entregar_lead_magnet
 *   y sigue con el setting (o solo entrega, segun la campana).
 *
 * El enlace que se manda es /d/<codigo>: cuenta las aperturas y redirige al documento.
 */

export type Campana = typeof campanasLead.$inferSelect;
export type Entrega = typeof entregasLead.$inferSelect;

/** URL publica de la app para los enlaces que salen por Instagram. */
export function urlPublica(): string {
  const base = process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  return base.replace(/\/$/, "");
}

export function enlaceDeEntrega(codigo: string, campana: Pick<Campana, "recursoTipo" | "recursoUrl">): string {
  const base = urlPublica();
  // Sin URL publica conocida no se puede contar la apertura: se manda el enlace tal cual.
  if (!base) return campana.recursoUrl ?? "";
  return `${base}/d/${codigo}`;
}

/** Campanas activas de la cuenta. Si la tabla aun no existe (migracion pendiente), ninguna. */
export async function campanasActivas(tenantId: string): Promise<Campana[]> {
  try {
    return await db.select().from(campanasLead).where(and(eq(campanasLead.tenantId, tenantId), eq(campanasLead.activa, true)));
  } catch (err) {
    console.warn("[lead-magnet] no se pudieron leer las campanas", err instanceof Error ? err.message : err);
    return [];
  }
}

/**
 * Comentario con la palabra de una campana: reserva la entrega (una por comentario) y
 * devuelve el mensaje privado que hay que mandar. null si no es de ninguna campana.
 */
export async function prepararEntrega(input: {
  tenantId: string;
  commentId: string;
  platform: string;
  texto: string;
  autor: { id?: string; username?: string; name?: string } | undefined;
}): Promise<{ entregaId: string; mensaje: string } | { yaRespondido: true } | null> {
  const campana = campanaParaComentario(input.texto, await campanasActivas(input.tenantId));
  if (!campana) return null;
  const pide = campana.pedirDatos.length > 0 || Boolean(campana.preguntaExtra);
  const codigo = codigoEnlace();
  const [fila] = await db
    .insert(entregasLead)
    .values({
      tenantId: input.tenantId,
      campanaId: campana.id,
      codigo,
      commentId: input.commentId,
      platform: input.platform,
      autorId: input.autor?.id ?? null,
      autorHandle: input.autor?.username?.replace(/^@/, "").toLowerCase() ?? null,
      autorNombre: input.autor?.name ?? null,
      comentario: input.texto.slice(0, 500),
      estado: pide ? "datos_pedidos" : "entregado",
      entregadoAt: pide ? null : new Date(),
    })
    .onConflictDoNothing()
    .returning({ id: entregasLead.id });
  if (!fila) return { yaRespondido: true };
  return { entregaId: fila.id, mensaje: renderMensaje(campana.mensaje, input.autor?.name, enlaceDeEntrega(codigo, campana), pide) };
}

export async function marcarErrorEntrega(entregaId: string, error: string) {
  await db.update(entregasLead).set({ estado: "error", error: error.slice(0, 300) }).where(eq(entregasLead.id, entregaId));
}

/**
 * Entrega de lead magnet de un contacto (la ultima de los 7 dias de Meta). Si aun no estaba
 * unida al contacto, se une por su id de Instagram/Facebook o su @, y se le pone la etiqueta
 * y la etapa de la campana.
 */
export async function entregaDelContacto(tenantId: string, contactId: string): Promise<{ entrega: Entrega; campana: Campana } | null> {
  try {
    const desde = new Date(Date.now() - 7 * 86_400_000);
    const identidades = await db
      .select({ externalId: contactIdentities.externalId, handle: contactIdentities.handle })
      .from(contactIdentities)
      .where(and(eq(contactIdentities.tenantId, tenantId), eq(contactIdentities.contactId, contactId)));
    const ids = identidades.map((i) => i.externalId.replace(/^pendiente:/, "")).filter(Boolean);
    const handles = identidades.map((i) => (i.handle ?? "").replace(/^@/, "").toLowerCase()).filter(Boolean);
    const sinUnir = and(
      isNull(entregasLead.contactId),
      or(
        ids.length ? inArray(entregasLead.autorId, ids) : sql`false`,
        handles.length ? inArray(entregasLead.autorHandle, handles) : sql`false`
      )
    );
    const [fila] = await db
      .select({ entrega: entregasLead, campana: campanasLead })
      .from(entregasLead)
      .innerJoin(campanasLead, eq(campanasLead.id, entregasLead.campanaId))
      .where(and(eq(entregasLead.tenantId, tenantId), gte(entregasLead.createdAt, desde), or(eq(entregasLead.contactId, contactId), sinUnir)))
      .orderBy(desc(entregasLead.createdAt))
      .limit(1);
    if (!fila) return null;
    if (!fila.entrega.contactId) {
      await db.update(entregasLead).set({ contactId }).where(eq(entregasLead.id, fila.entrega.id));
      fila.entrega.contactId = contactId;
      await unirContacto(tenantId, contactId, fila.campana);
    }
    return fila;
  } catch (err) {
    console.warn("[lead-magnet] entrega del contacto", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Etiqueta «lead magnet: <campana>», fuente y etapa de la campana. */
async function unirContacto(tenantId: string, contactId: string, campana: Campana) {
  const etiqueta = `lead magnet: ${campana.nombre}`.slice(0, 60);
  await db
    .update(contacts)
    .set({ tags: sql`array(select distinct unnest(array_append(${contacts.tags}, ${etiqueta})))`, updatedAt: new Date() })
    .where(and(eq(contacts.id, contactId), eq(contacts.tenantId, tenantId)));
  await db.insert(activities).values({ type: "note", description: `Llegó por la campaña «${campana.nombre}» (comentó la palabra clave)`, contactId, tenantId });
  if (campana.etapaId) await moverAEtapa(tenantId, contactId, campana.etapaId);
}

async function moverAEtapa(tenantId: string, contactId: string, stageId: string) {
  const [etapa] = await db
    .select({ id: pipelineStages.id, pipelineId: pipelineStages.pipelineId })
    .from(pipelineStages)
    .where(and(eq(pipelineStages.id, stageId), eq(pipelineStages.tenantId, tenantId)))
    .limit(1);
  if (!etapa) return;
  const [abierta] = await db
    .select({ id: deals.id })
    .from(deals)
    .innerJoin(pipelineStages, eq(deals.stageId, pipelineStages.id))
    .where(and(eq(deals.contactId, contactId), eq(pipelineStages.pipelineId, etapa.pipelineId), eq(pipelineStages.isWon, false), eq(pipelineStages.isLost, false)))
    .orderBy(desc(deals.updatedAt))
    .limit(1);
  if (abierta) {
    await setDealStage({ tenantId, dealId: abierta.id, stageId: etapa.id });
    return;
  }
  const [c] = await db.select({ name: contacts.name }).from(contacts).where(eq(contacts.id, contactId)).limit(1);
  const [nueva] = await db.insert(deals).values({ title: c?.name ?? "Operacion", stageId: etapa.id, contactId, tenantId }).returning({ id: deals.id });
  await setDealStage({ tenantId, dealId: nueva.id, stageId: etapa.id, justCreated: true });
}

const nombrePlaceholder = (name: string | null | undefined, handles: string[]) =>
  !name?.trim() || name.trim().startsWith("@") || handles.includes(name.trim().toLowerCase());

async function contactoYHandles(tenantId: string, contactId: string) {
  const [c] = await db
    .select({ name: contacts.name, email: contacts.email, phone: contacts.phone })
    .from(contacts)
    .where(and(eq(contacts.id, contactId), eq(contacts.tenantId, tenantId)))
    .limit(1);
  const ids = await db
    .select({ handle: contactIdentities.handle })
    .from(contactIdentities)
    .where(and(eq(contactIdentities.tenantId, tenantId), eq(contactIdentities.contactId, contactId)));
  return { c, handles: ids.map((i) => (i.handle ?? "").replace(/^@/, "").toLowerCase()).filter(Boolean) };
}

/** Bloque LEAD MAGNET del prompt (vacio si el contacto no viene de una campana). */
export async function bloqueLeadMagnet(tenantId: string, contactId: string): Promise<{ bloque: string; activa: boolean }> {
  const r = await entregaDelContacto(tenantId, contactId);
  if (!r) return { bloque: "", activa: false };
  const { c, handles } = await contactoYHandles(tenantId, contactId);
  const faltan = c ? datosQueFaltan(r.campana.pedirDatos, c, nombrePlaceholder(c.name, handles)) : [];
  const pide = r.campana.pedirDatos.length > 0 || Boolean(r.campana.preguntaExtra);
  const primerMensaje = renderMensaje(r.campana.mensaje, r.entrega.autorNombre, "[enlace]", pide);
  return {
    activa: true,
    bloque: bloqueParaIA({
      campana: r.campana,
      comentario: r.entrega.comentario,
      primerMensaje,
      entregado: Boolean(r.entrega.entregadoAt),
      faltan,
    }),
  };
}

/** Herramienta del agente: comprueba los datos y devuelve el enlace para mandarlo. */
export async function entregarLeadMagnet(tenantId: string, contactId: string): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const r = await entregaDelContacto(tenantId, contactId);
  if (!r) return { ok: false, error: "Este contacto no viene de ninguna campaña de lead magnet" };
  const { c, handles } = await contactoYHandles(tenantId, contactId);
  const faltan = c ? datosQueFaltan(r.campana.pedirDatos, c, nombrePlaceholder(c.name, handles)) : [];
  if (faltan.length) {
    return { ok: false, error: `Antes de entregarlo faltan: ${faltan.join(", ")}. Pídeselo y guárdalo con actualizar_contacto.` };
  }
  const enlace = enlaceDeEntrega(r.entrega.codigo, r.campana);
  if (!enlace) return { ok: false, error: "La campaña no tiene documento" };
  if (!r.entrega.entregadoAt) {
    await db.update(entregasLead).set({ estado: "entregado", entregadoAt: new Date() }).where(eq(entregasLead.id, r.entrega.id));
    await db.insert(activities).values({ type: "note", description: `Se le entregó «${r.campana.nombre}»`, contactId, tenantId });
  }
  return { ok: true, data: { enlace, instruccion: "Manda este enlace tal cual en tu mensaje, con una frase corta y termina con una pregunta." } };
}

/** Apertura del enlace /d/<codigo>: cuenta y devuelve a donde redirigir. */
export async function abrirEntrega(codigo: string): Promise<{ url: string } | null> {
  if (!/^[A-Za-z0-9]{6,20}$/.test(codigo)) return null;
  const [fila] = await db
    .select({ entrega: entregasLead, campana: campanasLead })
    .from(entregasLead)
    .innerJoin(campanasLead, eq(campanasLead.id, entregasLead.campanaId))
    .where(eq(entregasLead.codigo, codigo))
    .limit(1);
  if (!fila) return null;
  // Solo se abre si ya se entrego (si se pidieron datos, hasta que la IA lo entrega no vale).
  if (!fila.entrega.entregadoAt) return null;
  await db
    .update(entregasLead)
    .set({ aperturas: sql`${entregasLead.aperturas} + 1`, abiertoAt: fila.entrega.abiertoAt ?? new Date() })
    .where(eq(entregasLead.id, fila.entrega.id));
  if (!fila.entrega.abiertoAt && fila.entrega.contactId) {
    await db.insert(activities).values({ type: "note", description: `Abrió «${fila.campana.nombre}»`, contactId: fila.entrega.contactId, tenantId: fila.entrega.tenantId });
  }
  if (fila.campana.recursoTipo === "archivo" && fila.campana.archivoKey) {
    const { signDownload, storageConfigured } = await import("@/lib/storage");
    if (!storageConfigured()) return null;
    const url = await signDownload(fila.campana.archivoKey, {
      filename: fila.campana.archivoNombre ?? "documento.pdf",
      mime: fila.campana.archivoMime ?? "application/pdf",
      inline: true,
    });
    return { url };
  }
  return fila.campana.recursoUrl ? { url: fila.campana.recursoUrl } : null;
}

/** Resumen por campana para la pantalla: comentarios, entregados, abiertos (ultimos 30 dias). */
export async function metricasCampanas(tenantId: string) {
  const desde = new Date(Date.now() - 30 * 86_400_000);
  const filas = await db
    .select({
      campanaId: entregasLead.campanaId,
      comentarios: sql<number>`count(*)::int`,
      entregados: sql<number>`count(${entregasLead.entregadoAt})::int`,
      abiertos: sql<number>`count(${entregasLead.abiertoAt})::int`,
      errores: sql<number>`count(*) filter (where ${entregasLead.estado} = 'error')::int`,
    })
    .from(entregasLead)
    .where(and(eq(entregasLead.tenantId, tenantId), gte(entregasLead.createdAt, desde)))
    .groupBy(entregasLead.campanaId);
  return new Map(filas.map((f) => [f.campanaId, f]));
}
