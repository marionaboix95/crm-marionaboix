import "server-only";
import { db } from "@/db";
import { agentJobs, cerebros, contacts, conversations, messages } from "@/db/schema";
import { and, desc, eq, gt, inArray, isNotNull, sql } from "drizzle-orm";
import { conReintento, getAgentModel, getOpenRouterClient, modeloDeCuenta } from "./openrouter";
import { enqueueAgentJob } from "./queue";

/**
 * «Contestar mensajes pendientes»: al activar el setter, la IA responde a los leads que
 * ya habian escrito y siguen sin respuesta. Solo hilos dentro de la ventana de 24 h de
 * Meta (pasado ese plazo la IA no puede contestar) y solo leads: los amigos, alumnos,
 * equipo o conversaciones personales se dejan para la persona.
 */

/** Margen para que la respuesta llegue antes de que se cierre la ventana de 24 h. */
const VENTANA_MS = 23 * 60 * 60 * 1000;
const MAX_CANDIDATOS = 25;

export interface Pendiente {
  conversationId: string;
  nombre: string;
  canal: string;
  ultimoMensaje: string;
  hace: string;
  esLead: boolean;
  motivo: string;
}

function haceCuanto(d: Date): string {
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 60) return `hace ${Math.max(1, min)} min`;
  return `hace ${Math.round(min / 60)} h`;
}

export async function clasificar(negocio: string, hilo: { de: string; texto: string }[], modelo: string = getAgentModel()): Promise<{ esLead: boolean; motivo: string }> {
  const chat = hilo.map((m) => `${m.de}: ${m.texto}`).join("\n").slice(-3500);
  try {
    const r = await conReintento(() => getOpenRouterClient().chat.completions.create({
      model: modelo,
      temperature: 0,
      max_tokens: 120,
      messages: [
        {
          role: "system",
          content:
            "Clasificas conversaciones de Instagram/Facebook de un negocio. Responde SOLO un JSON: " +
            '{"lead": true|false, "motivo": "frase corta en español"}. ' +
            "lead=true: alguien que puede estar interesado en lo que ofrece el negocio (pregunta, pide info, escribe una palabra clave, responde a un anuncio o a una historia con interés, nuevo seguidor que pregunta). " +
            "lead=false: amigos, familia, alumnos o clientes actuales, equipo, proveedores, marcas, colaboraciones, spam, o conversación personal. Si dudas, false.",
        },
        { role: "user", content: `NEGOCIO:\n${negocio.slice(0, 1200)}\n\nCONVERSACIÓN (Cliente = la otra persona, Negocio = la cuenta):\n${chat}` },
      ],
    }));
    const texto = r.choices[0]?.message?.content ?? "";
    const j = JSON.parse(texto.slice(texto.indexOf("{"), texto.lastIndexOf("}") + 1)) as { lead?: boolean; motivo?: string };
    return { esLead: j.lead === true, motivo: (j.motivo ?? "").slice(0, 140) };
  } catch {
    return { esLead: false, motivo: "No se pudo revisar: se deja para ti." };
  }
}

/** Hilos de IG/FB cuyo ultimo mensaje es de la persona, dentro de la ventana, sin job en cola. */
export async function buscarPendientes(tenantId: string): Promise<Pendiente[]> {
  const desde = new Date(Date.now() - VENTANA_MS);
  const filas = await db
    .select({
      id: conversations.id,
      nombre: conversations.participantName,
      usuario: conversations.participantHandle,
      canal: conversations.channel,
      cuerpo: conversations.lastMessageBody,
      ultimoIn: conversations.lastInboundAt,
      contactId: conversations.contactId,
      iaContacto: contacts.aiEnabled,
    })
    .from(conversations)
    .leftJoin(contacts, eq(contacts.id, conversations.contactId))
    .where(
      and(
        eq(conversations.tenantId, tenantId),
        inArray(conversations.channel, ["instagram", "facebook"]),
        eq(conversations.lastDirection, "in"),
        eq(conversations.aiEnabled, true),
        isNotNull(conversations.contactId),
        gt(conversations.lastInboundAt, desde)
      )
    )
    .orderBy(desc(conversations.lastInboundAt))
    .limit(MAX_CANDIDATOS);

  const candidatos = filas.filter((f) => f.iaContacto !== false);
  if (!candidatos.length) return [];

  const conJob = new Set(
    (
      await db
        .select({ c: agentJobs.conversationId })
        .from(agentJobs)
        .where(and(inArray(agentJobs.conversationId, candidatos.map((c) => c.id)), inArray(agentJobs.status, ["pending", "processing"])))
    ).map((r) => r.c)
  );

  const [cerebro] = await db.select({ negocio: cerebros.negocio }).from(cerebros).where(eq(cerebros.tenantId, tenantId)).limit(1);
  const negocio = cerebro?.negocio ?? "";
  const modelo = await modeloDeCuenta(tenantId);

  const resultado: Pendiente[] = [];
  for (const c of candidatos.filter((x) => !conJob.has(x.id))) {
    const ult = await db
      .select({ dir: messages.direction, body: messages.body })
      .from(messages)
      .where(eq(messages.conversationId, c.id))
      .orderBy(desc(messages.createdAt))
      .limit(12);
    const hilo = ult.reverse().filter((m) => m.body).map((m) => ({ de: m.dir === "in" ? "Cliente" : "Negocio", texto: m.body as string }));
    const { esLead, motivo } = await clasificar(negocio, hilo, modelo);
    resultado.push({
      conversationId: c.id,
      nombre: c.nombre || (c.usuario ? `@${c.usuario}` : "Sin nombre"),
      canal: c.canal,
      ultimoMensaje: (c.cuerpo ?? "").slice(0, 120),
      hace: c.ultimoIn ? haceCuanto(c.ultimoIn) : "",
      esLead,
      motivo,
    });
  }
  return resultado;
}

/** Encola la respuesta de la IA en los hilos elegidos (como si acabaran de escribir). */
export async function contestarPendientes(tenantId: string, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const desde = new Date(Date.now() - VENTANA_MS);
  const hilos = await db
    .select({ id: conversations.id, contactId: conversations.contactId })
    .from(conversations)
    .where(
      and(
        eq(conversations.tenantId, tenantId),
        inArray(conversations.id, ids.slice(0, 20)),
        eq(conversations.lastDirection, "in"),
        gt(conversations.lastInboundAt, desde)
      )
    );
  const jobIds: string[] = [];
  for (const h of hilos) {
    if (!h.contactId) continue;
    const [ultimo] = await db
      .select({ id: messages.id, ext: messages.externalId })
      .from(messages)
      .where(and(eq(messages.conversationId, h.id), eq(messages.direction, "in")))
      .orderBy(desc(messages.createdAt))
      .limit(1);
    if (!ultimo) continue;
    // Lo ha elegido la persona: queda marcado como lead y el filtro de la IA no lo vuelve a mirar.
    await db
      .update(contacts)
      .set({ tags: sql`array(select distinct unnest(${contacts.tags} || array['Lead']::text[]))`, updatedAt: new Date() })
      .where(and(eq(contacts.id, h.contactId), eq(contacts.tenantId, tenantId)));
    const { jobId } = await enqueueAgentJob(tenantId, h.contactId, ultimo.ext ?? ultimo.id, h.id);
    jobIds.push(jobId);
  }
  return jobIds;
}
