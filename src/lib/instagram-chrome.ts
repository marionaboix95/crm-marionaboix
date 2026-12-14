import "server-only";
import { db } from "@/db";
import {
  activities,
  cerebros,
  chromeAjustes,
  contactIdentities,
  contacts,
  conversations,
  deals,
  enviosChrome,
  messages,
  pipelineStages,
  pipelines,
} from "@/db/schema";
import { and, asc, desc, eq, gt, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { moverEtapa } from "@/lib/agent/tools";
import { enListaNoSetear } from "@/lib/origen-lead-reglas";
import { conNombre, horaEspana, inicioDiaEspana, limiteAperturas, nombreUsable, textoApertura } from "@/lib/instagram-chrome-textos";

export { horaEspana, limiteAperturas } from "@/lib/instagram-chrome-textos";

/**
 * Instagram desde Chrome: SOLO la cuenta original (Mariona). Meta solo deja contestar
 * dentro de las 24 h; lo de despues (seguimientos a partir del dia 3, reactivacion a los
 * 60 dias y aperturas a nuevos seguidores) lo envia una tarea desde su Chrome.
 *
 * Reglas (decididas por Mariona el 15 dic 2026):
 * - Maximo 3 mensajes seguidos sin respuesta por persona (contando el de la IA).
 * - Se calla: "Heyy..." (IA, dentro de las 24 h) -> "[nombre]?" (dia 3) -> puerta abierta (dia 6).
 * - Enlace sin agendar: recordatorio 1 (IA) -> recordatorio 2 (dia 3) -> fulminante (dia 6).
 * - Apertura a nuevo seguidor: apertura -> dia 2 -> dia 5. Solo nuevos seguidores.
 * - Tras el 3.º sin respuesta: etapa "Seguimiento 60 días" y a los 60 dias, reactivacion.
 */

export const ETAPA_60 = "Seguimiento 60 días";
const DIA = 24 * 60 * 60 * 1000;

const TEXTOS = {
  se_calla: [
    "Heyy [nombre], me quedó pendiente saber esto último que te pregunté... con tanto mensaje se te habrá pasado",
    "[nombre]?",
    "Solo me paso para decirte que no soy ningún ogro jajaja, mi intención no era asustarte! Cualquier cosa en la que te pueda ayudar, aquí estoy 😉",
  ],
  enlace: [
    "Oye [nombre], al final has podido agendar? Que no me ha llegado ninguna captura tuya y a veces en el calendario me da error",
    "Buenos días [nombre]! cómo estás? que veo que nos quedó pendiente lo de la llamada, cómo lo tienes esta semana?",
    "Hola [nombre], me podrías confirmar que no te interesa? Así podemos pasar a otra cosa.",
  ],
  apertura2: { noVisto: "[nombre]?", visto: "Vaya visto jajajaja 🤣" },
  apertura3: {
    noVisto:
      "Bueno, al menos quizás algún día vas a ver este mensaje porque me sigues jaja. Nos tenemos en contacto por aquí, cualquier cosa en la que te pueda ayudar, aquí estoy 😉",
    visto:
      "Hey [nombre], solo quiero saber quiénes son las personas que me siguen, no sé si conoces mi historia pero me gusta dedicarle tiempo a la gente. Imagino que estarás a tope y por eso no has tenido tiempo de contestar. Cuando puedas ya me dices algo 😊",
  },
  reactivacionHablo:
    "Hola [nombre]! cuánto tiempo, nos quedamos a medias con la conversación jajaja qué tal te va todo?",
  reactivacionNunca: "Hola [nombre]! cuánto tiempo jajaja qué tal te va todo? sigues con ganas de generar ingresos online?",
};

export async function ajustesChrome(tenantId: string) {
  const [a] = await db.select().from(chromeAjustes).where(eq(chromeAjustes.tenantId, tenantId)).limit(1);
  if (a) return a;
  const [nuevo] = await db.insert(chromeAjustes).values({ tenantId }).onConflictDoNothing().returning();
  return nuevo ?? (await db.select().from(chromeAjustes).where(eq(chromeAjustes.tenantId, tenantId)).limit(1))[0];
}

async function proponer(
  tenantId: string,
  aprobar: boolean,
  v: Omit<typeof enviosChrome.$inferInsert, "tenantId" | "estado">
): Promise<void> {
  await db
    .insert(enviosChrome)
    .values({ ...v, tenantId, estado: aprobar ? "propuesto" : "aprobado", aprobadoAt: aprobar ? null : new Date() })
    .onConflictDoNothing();
}

async function etapaAbierta(tenantId: string, contactId: string) {
  const [d] = await db
    .select({ dealId: deals.id, nombre: pipelineStages.name, isWon: pipelineStages.isWon, isLost: pipelineStages.isLost, updatedAt: deals.updatedAt })
    .from(deals)
    .innerJoin(pipelineStages, eq(deals.stageId, pipelineStages.id))
    .innerJoin(pipelines, eq(pipelineStages.pipelineId, pipelines.id))
    .where(and(eq(deals.contactId, contactId), eq(deals.tenantId, tenantId), eq(pipelines.isDefault, true)))
    .orderBy(desc(deals.updatedAt))
    .limit(1);
  return d ?? null;
}

const NO_ESCRIBIR = /agend|no encaja|ya habl|cerrad|ganad|perdid|cliente/i;

/** Mete la etapa "Seguimiento 60 días" en el pipeline principal si no esta. */
export async function asegurarEtapa60(tenantId: string): Promise<void> {
  const [p] = await db.select().from(pipelines).where(and(eq(pipelines.tenantId, tenantId), eq(pipelines.isDefault, true))).limit(1);
  if (!p) return;
  const etapas = await db.select().from(pipelineStages).where(eq(pipelineStages.pipelineId, p.id)).orderBy(asc(pipelineStages.order));
  if (etapas.some((e) => e.name.toLowerCase().startsWith("seguimiento 60"))) return;
  const max = etapas.reduce((m, e) => Math.max(m, e.order), 0);
  await db.insert(pipelineStages).values({
    tenantId,
    pipelineId: p.id,
    key: "seguimiento_60",
    name: ETAPA_60,
    order: max + 1,
    instruccion: "Ha recibido 3 mensajes seguidos sin contestar. A los 60 días se le vuelve a escribir desde Chrome. Si contesta, vuelve a la etapa que toque.",
  } as typeof pipelineStages.$inferInsert).onConflictDoNothing();
}

async function moverA(tenantId: string, contactId: string, etapa: string, motivo: string) {
  try {
    await moverEtapa({ etapa, motivo }, { tenantId, contactId, contactPhone: null });
  } catch (err) {
    console.error("[chrome] mover etapa", err instanceof Error ? err.message : err);
  }
}

/**
 * Prepara la lista de hoy. Idempotente: cada propuesta tiene su clave y no se repite.
 */
async function listaNoSetear(tenantId: string): Promise<string[]> {
  const [c] = await db.select({ l: cerebros.noSetear }).from(cerebros).where(eq(cerebros.tenantId, tenantId)).limit(1);
  return c?.l ?? [];
}

export async function prepararLista(tenantId: string, ahora = new Date()): Promise<void> {
  const ajustes = await ajustesChrome(tenantId);
  await cancelarNoSetear(tenantId);
  await prepararSeguimientos(tenantId, ajustes.aprobar, ahora);
  await prepararAperturas(tenantId, ajustes.aprobar, ahora);
  await prepararReactivaciones(tenantId, ajustes.aprobar, ahora);
  await cancelarLosQueContestaron(tenantId);
}

async function prepararSeguimientos(tenantId: string, aprobar: boolean, ahora: Date) {
  const hilos = await db
    .select({
      id: conversations.id,
      contactId: conversations.contactId,
      handle: conversations.participantHandle,
      nombre: conversations.participantName,
      lastInboundAt: conversations.lastInboundAt,
      enlaceEnviadoAt: conversations.enlaceEnviadoAt,
      iaEnviados: conversations.seguimientosEnviados,
      iaRef: conversations.seguimientoRef,
      contacto: contacts.name,
    })
    .from(conversations)
    .innerJoin(contacts, eq(conversations.contactId, contacts.id))
    .where(
      and(
        eq(conversations.tenantId, tenantId),
        eq(conversations.channel, "instagram"),
        eq(conversations.lastDirection, "out"),
        lt(conversations.lastInboundAt, new Date(ahora.getTime() - 2 * DIA)),
        gt(conversations.lastInboundAt, new Date(ahora.getTime() - 30 * DIA))
      )
    )
    .limit(300);

  for (const h of hilos) {
    if (!h.contactId || !h.lastInboundAt || !h.handle) continue;
    const etapa = await etapaAbierta(tenantId, h.contactId);
    if (etapa && (etapa.isWon || etapa.isLost || NO_ESCRIBIR.test(etapa.nombre) || /seguimiento 60|no contesta/i.test(etapa.nombre))) continue;

    const ia = h.iaRef && h.iaRef.getTime() === h.lastInboundAt.getTime() ? h.iaEnviados : 0;
    const [{ n, ultimo }] = await db
      .select({ n: sql<number>`count(*)::int`, ultimo: sql<string | null>`max(${enviosChrome.enviadoAt})` })
      .from(enviosChrome)
      .where(and(eq(enviosChrome.conversationId, h.id), inArray(enviosChrome.tipo, ["seguimiento", "retomar"]), eq(enviosChrome.estado, "enviado"), gt(enviosChrome.enviadoAt, h.lastInboundAt)));
    const hechos = ia + n;
    if (hechos >= 3) continue;
    const dias = (ahora.getTime() - h.lastInboundAt.getTime()) / DIA;
    // Dia 3 y dia 6 desde su ultimo mensaje; si ya se le escribio desde Chrome, 3 dias desde ese envio.
    if (ultimo ? (ahora.getTime() - new Date(ultimo).getTime()) / DIA < 3 : dias < 3) continue;

    const flujo = h.enlaceEnviadoAt ? "enlace" : "se_calla";
    const nombre = nombreUsable(h.nombre) ?? nombreUsable(h.contacto);
    await proponer(tenantId, aprobar, {
      clave: `seg:${h.id}:${h.lastInboundAt.toISOString()}:${hechos + 1}`,
      tipo: "seguimiento",
      flujo,
      paso: hechos + 1,
      contactId: h.contactId,
      conversationId: h.id,
      usuarioIg: h.handle.replace(/^@/, ""),
      nombre,
      texto: conNombre(TEXTOS[flujo][hechos], nombre),
      motivo:
        flujo === "enlace"
          ? `Tiene el enlace y no ha agendado · mensaje ${hechos + 1} de 3${hechos + 1 === 3 ? " (fulminante)" : ""}`
          : `Se calló a mitad · mensaje ${hechos + 1} de 3 · ${Math.floor(dias)} días sin contestar`,
    });
  }
}

async function prepararAperturas(tenantId: string, aprobar: boolean, ahora: Date) {
  // Aperturas enviadas sin respuesta: dia 2 y dia 5.
  const enviadas = await db
    .select()
    .from(enviosChrome)
    .where(and(eq(enviosChrome.tenantId, tenantId), eq(enviosChrome.tipo, "apertura"), eq(enviosChrome.estado, "enviado"), gt(enviosChrome.enviadoAt, new Date(ahora.getTime() - 20 * DIA))))
    .orderBy(desc(enviosChrome.enviadoAt));
  const porUsuario = new Map<string, typeof enviadas>();
  for (const e of enviadas) porUsuario.set(e.usuarioIg, [...(porUsuario.get(e.usuarioIg) ?? []), e]);

  for (const [usuario, lista] of porUsuario) {
    const primera = lista.find((e) => e.paso === 1);
    if (!primera?.enviadoAt || !primera.contactId) continue;
    if (await haContestado(primera.contactId, primera.enviadoAt)) continue;
    const ultimo = Math.max(...lista.map((e) => e.paso));
    if (ultimo >= 3) continue;
    const dias = (ahora.getTime() - primera.enviadoAt.getTime()) / DIA;
    const siguiente = ultimo + 1;
    if ((siguiente === 2 && dias < 1) || (siguiente === 3 && dias < 4)) continue;
    const t = siguiente === 2 ? TEXTOS.apertura2 : TEXTOS.apertura3;
    await proponer(tenantId, aprobar, {
      clave: `ap:${usuario}:${siguiente}`,
      tipo: "apertura",
      flujo: "apertura",
      paso: siguiente,
      contactId: primera.contactId,
      usuarioIg: usuario,
      nombre: primera.nombre,
      texto: conNombre(t.noVisto, primera.nombre),
      textoVisto: conNombre(t.visto, primera.nombre),
      motivo: `Nuevo seguidor sin contestar · mensaje ${siguiente} de 3 (la tarea elige el texto según si lo ha visto)`,
    });
  }
}

async function prepararReactivaciones(tenantId: string, aprobar: boolean, ahora: Date) {
  const filas = await db
    .select({ contactId: deals.contactId, movido: deals.updatedAt, nombre: contacts.name })
    .from(deals)
    .innerJoin(pipelineStages, eq(deals.stageId, pipelineStages.id))
    .innerJoin(contacts, eq(deals.contactId, contacts.id))
    .where(and(eq(deals.tenantId, tenantId), sql`lower(${pipelineStages.name}) like 'seguimiento 60%'`, lt(deals.updatedAt, new Date(ahora.getTime() - 60 * DIA))))
    .limit(100);
  for (const f of filas) {
    if (!f.contactId) continue;
    const [id] = await db
      .select({ handle: contactIdentities.handle, externalId: contactIdentities.externalId })
      .from(contactIdentities)
      .where(and(eq(contactIdentities.contactId, f.contactId), eq(contactIdentities.channel, "instagram")))
      .limit(1);
    const [conv] = await db
      .select({ id: conversations.id, handle: conversations.participantHandle, lastInboundAt: conversations.lastInboundAt })
      .from(conversations)
      .where(and(eq(conversations.contactId, f.contactId), eq(conversations.channel, "instagram")))
      .orderBy(desc(conversations.updatedAt))
      .limit(1);
    const usuario = (conv?.handle ?? id?.handle ?? "").replace(/^@/, "");
    if (!usuario) continue;
    const nombre = nombreUsable(f.nombre);
    await proponer(tenantId, aprobar, {
      clave: `react:${f.contactId}:${f.movido.toISOString().slice(0, 10)}`,
      tipo: "reactivacion",
      flujo: "reactivacion",
      paso: 1,
      contactId: f.contactId,
      conversationId: conv?.id ?? null,
      usuarioIg: usuario,
      nombre,
      texto: conNombre(conv?.lastInboundAt ? TEXTOS.reactivacionHablo : TEXTOS.reactivacionNunca, nombre),
      motivo: "Lleva 60 días en «Seguimiento 60 días». Si no contesta a este, no se le escribe más.",
    });
  }
}

async function haContestado(contactId: string, desde: Date): Promise<boolean> {
  const [c] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(and(eq(conversations.contactId, contactId), gt(conversations.lastInboundAt, desde)))
    .limit(1);
  return Boolean(c);
}

/** Nadie de la lista de «no escribir nunca» se queda en la lista de envios. */
async function cancelarNoSetear(tenantId: string) {
  const lista = await listaNoSetear(tenantId);
  if (!lista.length) return;
  const pendientes = await db
    .select({ id: enviosChrome.id, nombre: enviosChrome.nombre, usuario: enviosChrome.usuarioIg })
    .from(enviosChrome)
    .where(and(eq(enviosChrome.tenantId, tenantId), inArray(enviosChrome.estado, ["propuesto", "aprobado"])));
  const fuera = pendientes.filter((p) => enListaNoSetear(lista, p.nombre, p.usuario)).map((p) => p.id);
  if (fuera.length) {
    await db.update(enviosChrome).set({ estado: "cancelado", motivo: "Está en «no escribir nunca»", updatedAt: new Date() }).where(inArray(enviosChrome.id, fuera));
  }
}

/** Si alguien contesta, se cancela todo lo que tenia pendiente. */
async function cancelarLosQueContestaron(tenantId: string) {
  const pendientes = await db
    .select({ id: enviosChrome.id, contactId: enviosChrome.contactId, createdAt: enviosChrome.createdAt, tipo: enviosChrome.tipo, paso: enviosChrome.paso })
    .from(enviosChrome)
    .where(and(eq(enviosChrome.tenantId, tenantId), inArray(enviosChrome.estado, ["propuesto", "aprobado"])));
  const cancelar: string[] = [];
  for (const p of pendientes) {
    if (!p.contactId) continue;
    if (p.tipo === "apertura" && p.paso === 1) continue;
    if (await haContestado(p.contactId, p.createdAt)) cancelar.push(p.id);
  }
  if (cancelar.length) {
    await db.update(enviosChrome).set({ estado: "cancelado", motivo: "Ha contestado: ya no hace falta", updatedAt: new Date() }).where(inArray(enviosChrome.id, cancelar));
  }
}

/**
 * Nuevos seguidores que la tarea ha visto en Instagram. Solo se propone apertura a quien
 * no esta ya en el CRM ni tiene apertura.
 */
export async function anadirSeguidores(tenantId: string, lista: { usuario: string; nombre?: string | null }[]) {
  const ajustes = await ajustesChrome(tenantId);
  const noSetear = await listaNoSetear(tenantId);
  let nuevos = 0;
  for (const s of lista.slice(0, 100)) {
    const usuario = s.usuario.replace(/^@/, "").trim().toLowerCase();
    if (!/^[a-z0-9._]{1,30}$/.test(usuario)) continue;
    if (enListaNoSetear(noSetear, s.nombre, usuario)) continue;
    const [ya] = await db
      .select({ id: contactIdentities.id })
      .from(contactIdentities)
      .where(and(eq(contactIdentities.tenantId, tenantId), eq(contactIdentities.channel, "instagram"), sql`lower(regexp_replace(${contactIdentities.handle}, '^@', '')) = ${usuario}`))
      .limit(1);
    if (ya) continue;
    const [conv] = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(eq(conversations.tenantId, tenantId), sql`lower(regexp_replace(${conversations.participantHandle}, '^@', '')) = ${usuario}`))
      .limit(1);
    if (conv) continue;
    const nombre = nombreUsable(s.nombre);
    const r = await db
      .insert(enviosChrome)
      .values({
        tenantId,
        clave: `ap:${usuario}:1`,
        tipo: "apertura",
        flujo: "apertura",
        paso: 1,
        usuarioIg: usuario,
        nombre,
        texto: textoApertura(nombre),
        motivo: "Nuevo seguidor",
        estado: ajustes.aprobar ? "propuesto" : "aprobado",
        aprobadoAt: ajustes.aprobar ? null : new Date(),
      })
      .onConflictDoNothing()
      .returning({ id: enviosChrome.id });
    if (r.length) nuevos++;
  }
  return { nuevos };
}

/** Lo que la tarea puede enviar ahora mismo, respetando horario, pausa y limites. */
export async function siguientesParaEnviar(tenantId: string, ahora = new Date()) {
  const ajustes = await ajustesChrome(tenantId);
  if (ajustes.pausadoHasta && ajustes.pausadoHasta > ahora) {
    return { enviar: [], motivo: `En pausa hasta ${ajustes.pausadoHasta.toISOString()}${ajustes.motivoPausa ? `: ${ajustes.motivoPausa}` : ""}` };
  }
  const hora = horaEspana(ahora);
  if (hora < 9 || hora >= 22) return { enviar: [], motivo: "Fuera de horario (solo de 9:00 a 22:00 de España)" };

  await prepararLista(tenantId, ahora);
  const hoy = inicioDiaEspana(ahora);
  const [{ aperturasHoy }] = await db
    .select({ aperturasHoy: sql<number>`count(*)::int` })
    .from(enviosChrome)
    .where(and(eq(enviosChrome.tenantId, tenantId), eq(enviosChrome.tipo, "apertura"), eq(enviosChrome.paso, 1), eq(enviosChrome.estado, "enviado"), gte(enviosChrome.enviadoAt, hoy)));
  const maxAperturas = limiteAperturas(ajustes.inicio, ahora);
  const quedan = Math.max(0, maxAperturas - aperturasHoy);

  const listos = await db
    .select()
    .from(enviosChrome)
    .where(and(eq(enviosChrome.tenantId, tenantId), eq(enviosChrome.estado, "aprobado")))
    .orderBy(asc(enviosChrome.createdAt))
    .limit(60);
  const seguimientos = listos.filter((e) => !(e.tipo === "apertura" && e.paso === 1));
  const aperturas = listos.filter((e) => e.tipo === "apertura" && e.paso === 1).slice(0, Math.min(quedan, 8));
  const enviar = [...seguimientos.slice(0, 15), ...aperturas].map((e) => ({
    id: e.id,
    usuario: e.usuarioIg,
    nombre: e.nombre,
    tipo: e.tipo,
    paso: e.paso,
    texto: e.texto,
    textoSiLoHaVisto: e.textoVisto,
  }));
  await db.update(chromeAjustes).set({ ultimaEjecucion: ahora }).where(eq(chromeAjustes.tenantId, tenantId));
  return { enviar, aperturasHoy, maxAperturas, motivo: null as string | null };
}

/** La tarea marca cada mensaje: enviado o error. */
export async function marcarEnviado(tenantId: string, id: string, ok: boolean, detalle?: { error?: string; textoEnviado?: string }) {
  const [e] = await db.select().from(enviosChrome).where(and(eq(enviosChrome.id, id), eq(enviosChrome.tenantId, tenantId))).limit(1);
  if (!e) return null;
  const ahora = new Date();
  if (!ok) {
    await db.update(enviosChrome).set({ estado: "error", error: (detalle?.error ?? "error").slice(0, 500), updatedAt: ahora }).where(eq(enviosChrome.id, id));
    return e;
  }
  const texto = detalle?.textoEnviado?.trim() || e.texto;
  await db.update(enviosChrome).set({ estado: "enviado", texto, enviadoAt: ahora, error: null, updatedAt: ahora }).where(eq(enviosChrome.id, id));

  let contactId = e.contactId;
  if (e.tipo === "apertura" && e.paso === 1 && !contactId) {
    // Se crea el contacto con su etiqueta: cuando conteste, cae aqui (por el @).
    const [c] = await db
      .insert(contacts)
      .values({ name: e.nombre ?? `@${e.usuarioIg}`, source: "instagram", score: 40, tags: ["Nuevo seguidor"], tenantId, createdAt: ahora, updatedAt: ahora })
      .returning({ id: contacts.id });
    contactId = c.id;
    await db.insert(contactIdentities).values({ tenantId, contactId, channel: "instagram", externalId: `pendiente:${e.usuarioIg}`, handle: e.usuarioIg }).onConflictDoNothing();
    await db.update(enviosChrome).set({ contactId }).where(eq(enviosChrome.id, id));
    await db.insert(activities).values({ type: "note", description: `Apertura a nuevo seguidor enviada desde Chrome: "${texto}"`, contactId, tenantId });
    await moverA(tenantId, contactId, "Mensaje enviado", "apertura a nuevo seguidor");
    return e;
  }

  if (contactId) {
    await db.insert(activities).values({ type: "note", description: `Mensaje enviado desde Chrome (${e.tipo}, ${e.paso}/3): "${texto}"`, contactId, tenantId });
    if (e.conversationId) {
      await db.insert(messages).values({
        conversationId: e.conversationId,
        contactId,
        tenantId,
        channel: "instagram",
        provider: "zernio",
        direction: "out",
        origin: "human",
        body: texto,
        status: "sent",
        sentAt: ahora,
        createdAt: ahora,
      });
      await db.update(conversations).set({ lastMessageAt: ahora, lastMessageBody: texto, lastDirection: "out", updatedAt: ahora }).where(eq(conversations.id, e.conversationId));
    }
    if (e.tipo === "retomar") {
      const { asegurarEnPipeline } = await import("@/lib/origen-lead");
      await asegurarEnPipeline(tenantId, contactId, e.conversationId).catch(() => {});
    }
    if ((e.tipo === "seguimiento" && e.paso >= 3) || (e.tipo === "apertura" && e.paso >= 3)) {
      await asegurarEtapa60(tenantId);
      await moverA(tenantId, contactId, ETAPA_60, "3 mensajes sin respuesta: se le vuelve a escribir a los 60 días");
    }
  }
  return e;
}

/**
 * Cuando alguien contesta a una apertura: se mete la apertura en el historial para que
 * la IA sepa que le pregunto. Lo llama la ingesta de Zernio.
 */
export async function vincularAperturas(tenantId: string, contactId: string, conversationId: string): Promise<void> {
  const ap = await db
    .select()
    .from(enviosChrome)
    .where(and(eq(enviosChrome.tenantId, tenantId), eq(enviosChrome.contactId, contactId), eq(enviosChrome.tipo, "apertura"), eq(enviosChrome.estado, "enviado"), isNull(enviosChrome.conversationId)))
    .orderBy(asc(enviosChrome.enviadoAt));
  if (!ap.length) return;
  for (const e of ap) {
    const [ya] = await db
      .select({ id: messages.id })
      .from(messages)
      .where(and(eq(messages.conversationId, conversationId), eq(messages.direction, "out"), eq(messages.body, e.texto)))
      .limit(1);
    if (!ya) {
      await db.insert(messages).values({
        conversationId,
        contactId,
        tenantId,
        channel: "instagram",
        provider: "zernio",
        direction: "out",
        origin: "human",
        body: e.texto,
        status: "sent",
        sentAt: e.enviadoAt,
        createdAt: e.enviadoAt ?? new Date(),
      });
    }
    await db.update(enviosChrome).set({ conversationId }).where(eq(enviosChrome.id, e.id));
  }
  // Por si el contacto llego sin la etiqueta.
  await db
    .update(contacts)
    .set({ tags: sql`array(select distinct unnest(${contacts.tags} || array['Nuevo seguidor']::text[]))` })
    .where(eq(contacts.id, contactId));
  await moverA(tenantId, contactId, "Ha contestado", "contestó a la apertura de nuevo seguidor");
}

/**
 * Conversaciones que se quedaron sin contestar hace mas de 24 h (la IA ya no puede).
 * La IA mira si es un posible cliente y, si lo es, escribe el mensaje para retomarla
 * («ostras perdona, se me quedo tu mensaje abajo...») siguiendo el punto en que se quedo.
 * Siempre se proponen: Mariona los revisa antes.
 */
export async function buscarParaRetomar(tenantId: string, ahora = new Date()) {
  const desdeZernio = await retomarDesdeZernio(tenantId, ahora).catch((err) => {
    console.error("[chrome] retomar zernio", err instanceof Error ? err.message : err);
    return { revisados: 0, propuestos: 0, noLeads: 0 };
  });
  const delCrm = await retomarDelCrm(tenantId, ahora);
  return {
    revisados: desdeZernio.revisados + delCrm.revisados,
    propuestos: desdeZernio.propuestos + delCrm.propuestos,
    noLeads: desdeZernio.noLeads + delCrm.noLeads,
  };
}

/**
 * Las conversaciones que nunca entraron al CRM (antes solo se guardaba a quien ya estaba
 * dado de alta) se miran en el historial de Zernio; solo se importa a quien es un lead.
 */
async function retomarDesdeZernio(tenantId: string, ahora: Date) {
  const { iterateConversations, listMessages } = await import("@/lib/zernio/inbox");
  const { hasZernioKey } = await import("@/lib/zernio/client");
  const { importarUnaConversacion } = await import("@/lib/channels/backfill");
  const { getAccountByZernioId } = await import("@/lib/channels/accounts");
  const { redactarRetomar } = await import("@/lib/agent/retomar");
  const res = { revisados: 0, propuestos: 0, noLeads: 0 };
  if (!hasZernioKey()) return res;
  const inicio = Date.now();
  const [cerebro] = await db.select({ instrucciones: cerebros.instrucciones, negocio: cerebros.negocio }).from(cerebros).where(eq(cerebros.tenantId, tenantId)).limit(1);

  const candidatos = [];
  for await (const pagina of iterateConversations({ platform: "instagram" }, 5)) {
    for (const conv of pagina) {
      const t = conv.updatedTime ? new Date(conv.updatedTime).getTime() : 0;
      if (!t || ahora.getTime() - t < 23 * 3600 * 1000 || ahora.getTime() - t > 30 * DIA) continue;
      const cuenta = await getAccountByZernioId(conv.accountId);
      if (!cuenta || cuenta.tenantId !== tenantId) continue;
      const [ya] = await db
        .select({ id: conversations.id, lastDirection: conversations.lastDirection })
        .from(conversations)
        .where(and(eq(conversations.tenantId, tenantId), eq(conversations.provider, "zernio"), eq(conversations.externalId, conv.id)))
        .limit(1);
      if (ya) continue; // ya esta en el CRM: lo mira retomarDelCrm
      candidatos.push(conv);
    }
    if (candidatos.length >= 40) break;
  }

  for (const conv of candidatos.slice(0, 40)) {
    if (Date.now() - inicio > 200_000) break;
    const r = await listMessages(conv.id, { accountId: conv.accountId, limit: 16, sortOrder: "desc" });
    if (!r.success) continue;
    const lista = (r.data.messages ?? r.data.data ?? []).filter((m) => !m.isDeleted);
    if (!lista.length || lista[0].direction !== "incoming") continue;
    if (enListaNoSetear(await listaNoSetear(tenantId), conv.participantName, (conv as { participantUsername?: string }).participantUsername)) continue;
    res.revisados++;
    const chat = lista
      .slice()
      .reverse()
      .map((m) => ({ de: m.direction === "incoming" ? "Cliente" : "Mariona", texto: m.message?.trim() || "[adjunto]" }));
    const nombre = nombreUsable(conv.participantName);
    const borrador = await redactarRetomar({ tenantId, instrucciones: cerebro?.instrucciones ?? "", negocio: cerebro?.negocio ?? "", nombre, chat });
    if (!borrador.esLead) {
      res.noLeads++;
      continue;
    }
    await importarUnaConversacion(tenantId, conv, 60);
    const [fila] = await db
      .select({ id: conversations.id, contactId: conversations.contactId, lastInboundAt: conversations.lastInboundAt, handle: conversations.participantHandle })
      .from(conversations)
      .where(and(eq(conversations.tenantId, tenantId), eq(conversations.provider, "zernio"), eq(conversations.externalId, conv.id)))
      .limit(1);
    if (!fila?.contactId) continue;
    const ultimo = new Date(lista[0].sentAt ?? lista[0].createdAt ?? conv.updatedTime ?? ahora);
    const usuario = (fila.handle ?? (conv as { participantUsername?: string }).participantUsername ?? conv.participantName ?? "").replace(/^@/, "");
    if (!usuario) continue;
    await db
      .insert(enviosChrome)
      .values({
        tenantId,
        clave: `ret:${fila.id}:${(fila.lastInboundAt ?? ultimo).toISOString()}`,
        tipo: "retomar",
        flujo: "retomar",
        paso: 1,
        contactId: fila.contactId,
        conversationId: fila.id,
        usuarioIg: usuario,
        nombre,
        texto: borrador.mensaje,
        motivo: `Sin contestar desde hace ${Math.floor((ahora.getTime() - ultimo.getTime()) / DIA)} días · ${borrador.motivo}${fila.handle ? "" : " · búscala por su nombre en Instagram"}`,
        estado: "propuesto",
      })
      .onConflictDoNothing();
    res.propuestos++;
  }
  return res;
}

async function retomarDelCrm(tenantId: string, ahora: Date) {
  const hilos = await db
    .select({
      id: conversations.id,
      contactId: conversations.contactId,
      handle: conversations.participantHandle,
      nombre: conversations.participantName,
      lastInboundAt: conversations.lastInboundAt,
      contacto: contacts.name,
    })
    .from(conversations)
    .innerJoin(contacts, eq(conversations.contactId, contacts.id))
    .where(
      and(
        eq(conversations.tenantId, tenantId),
        eq(conversations.channel, "instagram"),
        eq(conversations.lastDirection, "in"),
        lt(conversations.lastInboundAt, new Date(ahora.getTime() - 23 * 3600 * 1000)),
        gt(conversations.lastInboundAt, new Date(ahora.getTime() - 30 * DIA)),
        eq(contacts.aiEnabled, true)
      )
    )
    .orderBy(desc(conversations.lastInboundAt))
    .limit(20);

  const [cerebro] = await db.select({ instrucciones: cerebros.instrucciones, negocio: cerebros.negocio }).from(cerebros).where(eq(cerebros.tenantId, tenantId)).limit(1);
  const { redactarRetomar } = await import("@/lib/agent/retomar");
  let propuestos = 0;
  let noLeads = 0;
  const pendientes = [];
  for (const h of hilos) {
    if (!h.contactId || !h.handle || !h.lastInboundAt) continue;
    if (enListaNoSetear(await listaNoSetear(tenantId), h.nombre ?? h.contacto, h.handle)) continue;
    const clave = `ret:${h.id}:${h.lastInboundAt.toISOString()}`;
    const [ya] = await db.select({ id: enviosChrome.id }).from(enviosChrome).where(and(eq(enviosChrome.tenantId, tenantId), eq(enviosChrome.clave, clave))).limit(1);
    if (!ya) pendientes.push(h);
  }
  for (let i = 0; i < pendientes.length; i += 2) {
    const tanda = pendientes.slice(i, i + 2);
    await Promise.all(
      tanda.map(async (h) => {
        const hilo = await db
          .select({ dir: messages.direction, body: messages.body })
          .from(messages)
          .where(eq(messages.conversationId, h.id))
          .orderBy(desc(messages.createdAt))
          .limit(16);
        const chat = hilo.reverse().filter((m) => m.body).map((m) => ({ de: m.dir === "in" ? "Cliente" : "Mariona", texto: m.body as string }));
        if (!chat.length) return;
        const nombre = nombreUsable(h.nombre) ?? nombreUsable(h.contacto);
        const r = await redactarRetomar({ tenantId, instrucciones: cerebro?.instrucciones ?? "", negocio: cerebro?.negocio ?? "", nombre, chat });
        if (!r.esLead) {
          noLeads++;
          return;
        }
        await db
          .insert(enviosChrome)
          .values({
            tenantId,
            clave: `ret:${h.id}:${h.lastInboundAt!.toISOString()}`,
            tipo: "retomar",
            flujo: "retomar",
            paso: 1,
            contactId: h.contactId,
            conversationId: h.id,
            usuarioIg: h.handle!.replace(/^@/, ""),
            nombre,
            texto: r.mensaje,
            motivo: `Sin contestar desde hace ${Math.floor((ahora.getTime() - h.lastInboundAt!.getTime()) / DIA)} días · ${r.motivo}`,
            estado: "propuesto",
          })
          .onConflictDoNothing();
        propuestos++;
      })
    );
  }
  return { revisados: pendientes.length, propuestos, noLeads };
}
