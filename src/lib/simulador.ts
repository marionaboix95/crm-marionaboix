import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { contacts, conversations, deals, messages, pipelineStages } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/api-auth";
import { autorizadoPorSecreto } from "@/lib/secreto-worker";
import { listMembers } from "@/lib/team";
import { ingestMessage, linkExtraIdentity, upsertConversation } from "@/lib/channels/ingest";
import { resolveDefaultTenantId } from "@/lib/tenants";
import { emitContactCreated } from "@/lib/contacts/events";
import { assignContact } from "@/lib/contacts/assign";
import { getConversation } from "@/lib/conversations";
import { runAgentForConversation } from "@/lib/agent";
import { hasOpenRouterKey } from "@/lib/agent/openrouter";
import type { Channel } from "@/lib/channels/types";
import type { TeamMember } from "@/lib/team";

/**
 * Simulador de conversaciones: crea contactos y hilos sinteticos (provider
 * "simulador") y corre el agente de forma sincrona para que la respuesta vuelva en la
 * misma llamada. Lo usan /simulador (demos) y scripts/verificar-instancia.mjs.
 */

export const PROVEEDOR_SIMULADOR = "simulador";

/**
 * Quien puede usar el simulador: un admin con sesion, o un script con
 * AGENT_WORKER_SECRET como Bearer (scripts/verificar-instancia.mjs). En el segundo
 * caso el "miembro" es el primer admin activo de la instancia.
 */
export async function autorizarSimulador(
  request: NextRequest
): Promise<{ member: TeamMember } | { response: NextResponse }> {
  // Comparacion en tiempo constante (src/lib/secreto-worker.ts). Sin la variable no se
  // intenta, para no llenar el log en cada uso normal del simulador con sesion.
  if (process.env.AGENT_WORKER_SECRET && autorizadoPorSecreto(request)) {
    // Con el secreto del worker se simula en la cuenta original, como su primer admin.
    const cuenta = await resolveDefaultTenantId();
    const admin = cuenta
      ? (await listMembers({ tenantId: cuenta, onlyActive: true })).find((m) => m.role === "admin")
      : undefined;
    if (admin) return { member: admin };
    return { response: NextResponse.json({ error: "La instancia no tiene ningun administrador" }, { status: 409 }) };
  }
  return requireAdmin();
}

const NOMBRES_PRUEBA = ["Laura", "Marta", "Carla", "Sergio", "Lucía", "Javi", "Nuria", "Pablo", "Andrea", "Raquel"];

export async function crearConversacionSimulada(input: {
  canal: Channel;
  nombre?: string | null;
  member: TeamMember;
  /** palabra: escribe el seguidor con una palabra clave. seguidor: le escribimos nosotros (apertura). */
  modo?: "palabra" | "seguidor" | null;
  palabra?: string | null;
  /** A que llamada se entrena esta conversacion. */
  objetivo?: "call_setting" | "closing" | null;
}): Promise<{ conversationId: string; contactId: string }> {
  const tenantId = input.member.tenantId;

  const uuid = crypto.randomUUID();
  const externalId = `sim:${uuid}`;
  const nombre =
    input.nombre?.trim() ||
    (input.modo ? `${NOMBRES_PRUEBA[Math.floor(Math.random() * NOMBRES_PRUEBA.length)]} (prueba)` : `Cliente simulado ${uuid.slice(0, 4)}`);
  const now = new Date();
  const etiquetas = ["simulador"];
  if (input.modo === "seguidor") etiquetas.push("Nuevo seguidor");
  if (input.modo === "palabra" && input.palabra?.trim()) etiquetas.push(`Palabra clave: ${input.palabra.trim().toUpperCase().slice(0, 40)}`);

  const [contact] = await db
    .insert(contacts)
    .values({
      name: nombre,
      source: "simulador",
      tags: etiquetas,
      tenantId,
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: contacts.id, tenantId: contacts.tenantId });

  await linkExtraIdentity(tenantId, contact.id, input.canal, externalId, null);
  await emitContactCreated(contact.tenantId, contact.id, { name: nombre, source: "simulador" });
  // Quien simula se queda con el contacto: un asesor no ve los de otros, y el admin ve todo.
  await assignContact({ tenantId, contactId: contact.id, ownerId: input.member.id, by: { type: "member", member: input.member } });

  const conversation = await upsertConversation({
    tenantId,
    contactId: contact.id,
    accountId: null,
    channel: input.canal,
    provider: PROVEEDOR_SIMULADOR,
    externalId,
    participantId: externalId,
    participantName: nombre,
    participantHandle: null,
    participantPicture: null,
  });

  if (input.objetivo) {
    await db.update(conversations).set({ metadata: { objetivo: input.objetivo } }).where(eq(conversations.id, conversation.id));
  }

  // Nuevo seguidor: la conversacion empieza con nuestra apertura, como la envia Chrome.
  if (input.modo === "seguidor") {
    const { nombreUsable, textoApertura } = await import("@/lib/instagram-chrome-textos");
    const texto = textoApertura(nombreUsable(nombre));
    await db.insert(messages).values({
      conversationId: conversation.id,
      contactId: contact.id,
      tenantId,
      channel: input.canal,
      provider: PROVEEDOR_SIMULADOR,
      direction: "out",
      origin: "human",
      body: texto,
      status: "sent",
      sentAt: now,
      createdAt: now,
    });
    await db
      .update(conversations)
      .set({ lastMessageAt: now, lastMessageBody: texto, lastDirection: "out", updatedAt: now })
      .where(eq(conversations.id, conversation.id));
  }

  return { conversationId: conversation.id, contactId: contact.id };
}

/** Mensajes de una conversacion del simulador (para pintar la apertura al crearla). */
export async function mensajesSimulados(tenantId: string, conversationId: string) {
  const { messages: lista } = await getConversation(conversationId, tenantId);
  return lista;
}

export interface EstadoContactoSimulado {
  nombre: string;
  etapa: string | null;
  operaciones: number;
  campos: Record<string, unknown>;
  resumen: string | null;
  etiquetas: string[];
}

export interface ResultadoSimulacion {
  agente: { ok: boolean; reason?: string; reply?: string; toolCalls?: number };
  messages: Awaited<ReturnType<typeof getConversation>>["messages"];
  /** Lo que el agente dejo en el CRM (para el panel y para la autoverificacion). */
  estado: EstadoContactoSimulado | null;
}

async function estadoContacto(contactId: string | null, tenantId: string): Promise<EstadoContactoSimulado | null> {
  if (!contactId) return null;
  const [c] = await db
    .select()
    .from(contacts)
    .where(and(eq(contacts.id, contactId), eq(contacts.tenantId, tenantId)))
    .limit(1);
  if (!c) return null;
  const ops = await db
    .select({ etapa: pipelineStages.name })
    .from(deals)
    .innerJoin(pipelineStages, eq(deals.stageId, pipelineStages.id))
    .where(eq(deals.contactId, contactId))
    .orderBy(desc(deals.updatedAt));
  return {
    nombre: c.name,
    etapa: ops[0]?.etapa ?? null,
    operaciones: ops.length,
    campos: (c.customFields as Record<string, unknown> | null) ?? {},
    resumen: c.aiSummary ?? null,
    etiquetas: c.tags ?? [],
  };
}

/**
 * El turno del agente, que nunca se lleva puesto el mensaje de quien escribe.
 *
 * Sin clave no hay a quien preguntarle; y con una clave vencida o mal copiada, el
 * proveedor contesta 401 y la excepcion llegaba hasta la ruta, que devolvia 500. En los
 * dos casos la persona veia "Error" y su mensaje desaparecia de la pantalla, cuando en
 * realidad el CRM habia hecho bien su parte.
 */
async function turnoDelAgente(conversationId: string): Promise<ResultadoSimulacion["agente"]> {
  if (!hasOpenRouterKey()) {
    return { ok: false, reason: "falta OPENROUTER_API_KEY en .env.local" };
  }
  try {
    return await runAgentForConversation(conversationId);
  } catch (err) {
    const detalle = err instanceof Error ? err.message : String(err);
    console.error("[simulador] el agente fallo:", detalle);
    return { ok: false, reason: detalle.slice(0, 200) };
  }
}

export async function enviarMensajeSimulado(input: {
  tenantId: string;
  conversationId: string;
  texto: string;
}): Promise<ResultadoSimulacion | { error: "no_simulada" | "no_encontrada" }> {
  const [conv] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, input.conversationId), eq(conversations.tenantId, input.tenantId)))
    .limit(1);
  if (!conv) return { error: "no_encontrada" };
  if (conv.provider !== PROVEEDOR_SIMULADOR) return { error: "no_simulada" };

  // Entrante como si viniera de un webhook, pero sin encolar: el agente corre aqui mismo.
  //
  // El mensaje se guarda ANTES de mirar si el agente puede contestar, y a proposito.
  // Sin clave de OpenRouter esto cortaba antes de guardar nada: el simulador no servia
  // para ver el CRM funcionando, que es justo lo que alguien quiere hacer cuando lo
  // prueba por primera vez. Ahora la conversacion entra a la bandeja, el contacto se
  // crea y la ficha se arma igual; lo unico que falta es la respuesta del agente.
  await ingestMessage({
    conversation: conv,
    direction: "in",
    externalId: `sim:in:${crypto.randomUUID()}`,
    body: input.texto.trim(),
    type: "text",
    enqueueAgent: false,
  });

  const agente = await turnoDelAgente(conv.id);
  const { messages } = await getConversation(conv.id, conv.tenantId);
  const estado = await estadoContacto(conv.contactId, conv.tenantId);
  return { agente, messages, estado };
}

export async function listarConversacionesSimuladas(tenantId: string, limit = 20) {
  return db
    .select({
      id: conversations.id,
      contactId: conversations.contactId,
      channel: conversations.channel,
      participantName: conversations.participantName,
      lastMessageAt: conversations.lastMessageAt,
      lastMessageBody: conversations.lastMessageBody,
    })
    .from(conversations)
    .where(and(eq(conversations.tenantId, tenantId), eq(conversations.provider, PROVEEDOR_SIMULADOR)))
    .orderBy(desc(conversations.lastMessageAt))
    .limit(limit);
}
