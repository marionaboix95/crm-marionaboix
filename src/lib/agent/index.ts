import type OpenAI from "openai";
import { db } from "@/db";
import { cerebros, contacts, conversations, messages } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { deliverMessage, getConversationRow } from "@/lib/channels/deliver";
import { isChannel, type Channel } from "@/lib/channels/types";
import { displayName, listMembers } from "@/lib/team";
import { getConfig } from "@/lib/config";
import { getAgentConfig } from "./config";
import { usoParaResponder } from "@/lib/planes";
import { bloqueConocimiento } from "@/lib/cerebro";
import { bloqueIdiomaDeCuenta, renderContexto, renderSystemPrompt } from "./prompt";
import { bloqueObjetivoConversacion, filtrarCorrecciones, type ObjetivoLlamada } from "@/lib/correcciones-reglas";
import { executeTool, getEnabledToolDefinitions, type ToolContext, type ToolResult } from "./tools";
import { getOpenRouterClient, getAgentModel, hasOpenRouterKey } from "./openrouter";
import { INSTRUCCION_ACORTAR, dejarUnaPregunta, limpiarSignos, necesitaAcortar, partirMensajes, versionCortaValida } from "./forma";

const MAX_TOOL_ROUNDS = 6;
const HISTORY_LIMIT = 30;

export interface RunAgentResult {
  ok: boolean;
  reason?: string;
  reply?: string;
  toolCalls?: number;
}

/**
 * Ejecuta el agente para UNA conversacion:
 * 1. Carga el historial de ese hilo (no del contacto: WhatsApp e Instagram no se mezclan)
 * 2. Resuelve prompt, tools y modelo del canal; agrega CONTEXTO (cliente, pipeline,
 *    datos a averiguar) y EQUIPO (si puede asignar)
 * 3. Loop de tool_calls hasta finish_reason=stop (o hasta una tool con `stop`)
 * 4. Responde por `deliverMessage`, el unico camino de salida: el conector de la
 *    conversacion decide si eso es Zernio, Meta o el simulador.
 */
const TOOL_ENTREGAR_LEAD_MAGNET: OpenAI.Chat.Completions.ChatCompletionFunctionTool = {
  type: "function",
  function: {
    name: "entregar_lead_magnet",
    description:
      "Entrega el documento de la campaña de lead magnet de la que viene esta persona. Comprueba que ya tienes los datos " +
      "que pide la campaña y devuelve el enlace que tienes que mandar tal cual. Si faltan datos, te dice cuáles.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
};

export async function runAgentForConversation(conversationId: string): Promise<RunAgentResult> {
  const conversation = await getConversationRow(conversationId);
  if (!conversation) return { ok: false, reason: "conversation_not_found" };
  if (!conversation.contactId) return { ok: false, reason: "conversation_without_contact" };

  const tenantId = conversation.tenantId;
  const [contact] = await db
    .select()
    .from(contacts)
    .where(and(eq(contacts.id, conversation.contactId), eq(contacts.tenantId, tenantId)))
    .limit(1);
  if (!contact) return { ok: false, reason: "contact_not_found" };

  // El contacto es el kill-switch global; la conversacion pausa solo este hilo.
  if (!contact.aiEnabled) return { ok: false, reason: "ai_disabled" };
  if (contact.needsHuman) return { ok: false, reason: "needs_human" };
  if (!conversation.aiEnabled) return { ok: false, reason: "ai_disabled_conversation" };
  if (conversation.needsHuman) return { ok: false, reason: "needs_human_conversation" };

  const channel: Channel = isChannel(conversation.channel) ? conversation.channel : "whatsapp";

  const config = await getAgentConfig(tenantId, channel);
  // En el simulador se prueba el cerebro aunque el agente del canal este apagado: ahi
  // no sale nada a ninguna red.
  if (!config.enabled && conversation.provider !== "simulador") {
    return { ok: false, reason: `agent_disabled_for_${channel}` };
  }

  // Limite del plan: la IA la paga la cuenta principal. Sin mensajes restantes no se
  // llama al modelo; la conversacion queda para que la atienda una persona.
  const uso = await usoParaResponder(tenantId);
  if (uso.agotado) {
    await db
      .update(conversations)
      .set({
        needsHuman: true,
        needsHumanReason: uso.motivoBloqueo,
        needsHumanAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(conversations.id, conversation.id), eq(conversations.tenantId, tenantId)));
    return { ok: false, reason: "limite_del_plan" };
  }

  // Filtro de leads: antes de contestar por primera vez en un hilo, la IA mira si es un
  // posible cliente. Amigos, alumnos, equipo o marcas se quedan para la persona.
  if (conversation.provider !== "simulador") {
    // Lista de «no escribir nunca» (amigos, familia, equipo): la IA nunca les contesta.
    const [lista] = await db.select({ noSetear: cerebros.noSetear }).from(cerebros).where(eq(cerebros.tenantId, tenantId)).limit(1);
    const { enListaNoSetear } = await import("@/lib/origen-lead-reglas");
    if (lista?.noSetear?.length && enListaNoSetear(lista.noSetear, conversation.participantName ?? contact.name, conversation.participantHandle)) {
      await db
        .update(conversations)
        .set({ aiEnabled: false, updatedAt: new Date() })
        .where(and(eq(conversations.id, conversation.id), eq(conversations.tenantId, tenantId)));
      return { ok: false, reason: "no_setear" };
    }
    const filtro = await filtroPrimerMensaje(tenantId, conversation.id, contact.tags ?? []);
    if (filtro) {
      await db
        .update(conversations)
        .set({ aiEnabled: false, needsHuman: true, needsHumanReason: filtro, needsHumanAt: new Date(), updatedAt: new Date() })
        .where(and(eq(conversations.id, conversation.id), eq(conversations.tenantId, tenantId)));
      return { ok: false, reason: "no_es_lead" };
    }
  }

  // Es un posible cliente: entra al pipeline principal con la etiqueta de donde viene.
  try {
    const { asegurarEnPipeline } = await import("@/lib/origen-lead");
    await asegurarEnPipeline(tenantId, contact.id, conversation.id);
  } catch (err) {
    console.error("[agente] pipeline", err instanceof Error ? err.message : err);
  }

  // Notas de voz e imagenes: se convierten en texto antes de leer el historial.
  try {
    const { prepararMedios } = await import("./medios");
    await prepararMedios(conversationId, tenantId);
  } catch (err) {
    console.error("[agente] medios", err instanceof Error ? err.message : err);
  }

  const collapsed = await loadHistory(conversationId);
  if (collapsed === "empty") return { ok: false, reason: "no_history" };
  if (collapsed === "no_user") return { ok: false, reason: "no_user_messages" };
  if (collapsed === "already_replied") return { ok: false, reason: "last_message_is_assistant" };

  const tools = await getEnabledToolDefinitions(tenantId, config.enabledTools);
  const puedeAsignar = tools.some((t) => t.type === "function" && t.function.name === "asignar_asesor");

  const { bloqueLeadMagnet, entregarLeadMagnet } = await import("@/lib/lead-magnet");
  const { bloqueVarianteDeConversacion } = await import("@/lib/variantes");
  // Objetivo de esta conversacion: el elegido en el simulador o el de la cuenta. Solo le
  // llegan las correcciones de ese objetivo, para que no mezcle call setting y closing.
  const objetivoConv = await objetivoParaConversacion(tenantId, conversation.metadata);
  const { leerCerebro, bloqueInstruccionesObjetivo } = await import("@/lib/cerebro");
  const cerebroCuenta = await leerCerebro(tenantId);
  // En las cuentas de clientes, la base del objetivo de la cuenta ya va en el prompt.
  const { resolveDefaultTenantId: originalId } = await import("@/lib/tenants");
  const baseYaEnElPrompt =
    tenantId !== (await originalId()) && (cerebroCuenta.objetivo === "ambos" || cerebroCuenta.objetivo === objetivoConv.objetivo);
  const instruccionesObjetivo = bloqueInstruccionesObjetivo(cerebroCuenta, objetivoConv.objetivo, baseYaEnElPrompt);
  const [contexto, equipo, conocimiento, idioma, leadMagnet, variante] = await Promise.all([
    renderContexto(contact.id, tenantId),
    puedeAsignar ? renderTeamBlock(tenantId, contact.ownerId) : Promise.resolve(""),
    bloqueConocimiento(tenantId, objetivoConv.objetivo),
    bloqueIdiomaDeCuenta(tenantId),
    bloqueLeadMagnet(tenantId, contact.id),
    bloqueVarianteDeConversacion(tenantId, conversation.id, conversation.varianteId).catch((err) => {
      console.error("[agente] variante", err instanceof Error ? err.message : err);
      return "";
    }),
  ]);
  // Si viene de una campana de lead magnet, la IA tiene siempre la herramienta de entrega
  // (aunque la cuenta haya apagado herramientas en Ajustes).
  if (leadMagnet.activa) tools.push(TOOL_ENTREGAR_LEAD_MAGNET);

  const llmMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    {
      role: "system",
      content: filtrarCorrecciones(renderSystemPrompt(config.systemPrompt, { channel: conversation.provider === "simulador" ? "simulador" : channel }), objetivoConv.objetivo) + instruccionesObjetivo + objetivoConv.bloque + idioma + conocimiento + variante + contexto + leadMagnet.bloque + equipo,
    },
    ...collapsed,
  ];
  const ctx: ToolContext = {
    tenantId,
    contactId: contact.id,
    contactPhone: contact.phone,
    conversationId: conversation.id,
    channel,
  };

  const client = getOpenRouterClient();
  let toolCalls = 0;

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const completion = await client.chat.completions.create({
      model: config.model,
      messages: llmMessages,
      tools: tools.length > 0 ? tools : undefined,
      tool_choice: tools.length > 0 ? "auto" : undefined,
      max_completion_tokens: 1024,
    });

    const choice = completion.choices[0];
    const assistantMsg = choice.message;

    if (choice.finish_reason === "tool_calls" && assistantMsg.tool_calls?.length) {
      llmMessages.push(assistantMsg);
      let detenido = false;

      for (const tc of assistantMsg.tool_calls) {
        if (tc.type !== "function") continue;
        toolCalls++;

        let args: unknown = {};
        try {
          args = JSON.parse(tc.function.arguments);
        } catch {
          // si no parsea, la tool recibe {} y responde su propio error
        }

        const result: ToolResult =
          tc.function.name === "entregar_lead_magnet"
            ? await entregarLeadMagnet(tenantId, contact.id)
            : await executeTool(tc.function.name, args, ctx);
        if (result.ok && result.stop) detenido = true;

        llmMessages.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(result) });
      }

      if (detenido) {
        const mensaje = getConfig().agente.mensajeDerivacion;
        const entrega = await deliverMessage(conversation.id, { text: mensaje }, "agent");
        return {
          ok: entrega.ok,
          reply: mensaje,
          reason: entrega.ok ? "handoff" : `send_failed: ${entrega.error ?? "unknown"}`,
          toolCalls,
        };
      }
      continue;
    }

    let reply = assistantMsg.content?.trim() ?? "";
    if (!reply) return { ok: false, reason: "empty_reply", toolCalls };

    // Forma: si el modelo se ha alargado o ha hecho varias preguntas, una pasada para
    // acortarlo; luego sin ¿ ¡ y partido en mensajes separados (hasta 3).
    if (necesitaAcortar(reply)) {
      try {
        const corto = await client.chat.completions.create({
          model: config.model,
          messages: [
            { role: "system", content: INSTRUCCION_ACORTAR },
            { role: "user", content: `<mensaje>\n${reply}\n</mensaje>` },
          ],
          max_completion_tokens: 400,
        });
        const t = corto.choices[0]?.message?.content?.trim() ?? "";
        if (versionCortaValida(reply, t)) reply = t;
      } catch {
        // si falla, se manda la original (partida y sin signos)
      }
    }
    const partes = partirMensajes(dejarUnaPregunta(limpiarSignos(reply)));
    if (!partes.length) return { ok: false, reason: "empty_reply", toolCalls };

    const { enviarOGuardar } = await import("@/lib/borradores");
    for (let i = 0; i < partes.length; i++) {
      // Una pausa corta entre mensajes, como quien escribe dos seguidos.
      if (i > 0) await new Promise((r) => setTimeout(r, Math.min(3500, 900 + partes[i].length * 25)));
      const entrega = await enviarOGuardar(tenantId, conversation.id, conversation.provider, partes[i]);
      if (!entrega.ok) {
        return { ok: false, reason: `send_failed: ${entrega.error ?? "unknown"}`, toolCalls };
      }
    }
    reply = partes.join("\n\n");

    await db.update(contacts).set({ updatedAt: new Date() }).where(eq(contacts.id, contact.id));
    return { ok: true, reply, toolCalls };
  }

  return { ok: false, reason: "max_tool_rounds_exceeded", toolCalls };
}

/**
 * Compatibilidad: resuelve la conversacion mas reciente del contacto y delega. Lo usan
 * los jobs viejos que solo traen contacto.
 */
export async function runAgentForContact(contactId: string): Promise<RunAgentResult> {
  const [conv] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(eq(conversations.contactId, contactId))
    .orderBy(desc(conversations.lastMessageAt))
    .limit(1);
  if (!conv) return { ok: false, reason: "no_conversation" };
  return runAgentForConversation(conv.id);
}

type CollapsedHistory = Array<{ role: "user" | "assistant"; content: string }> | "empty" | "no_user" | "already_replied";

/** Seccion EQUIPO: a quien puede asignar y quien tiene hoy el contacto. */
async function renderTeamBlock(tenantId: string, currentOwnerId: string | null): Promise<string> {
  const members = await listMembers({ tenantId, onlyActive: true });
  if (members.length === 0) return "";
  const etiqueta = getConfig().roles.etiquetaAsesor;
  const lines = members.map((m) => `- ${displayName(m)}${m.role === "admin" ? " (admin)" : ""}`);
  const actual = currentOwnerId ? members.find((m) => m.id === currentOwnerId) : null;
  return (
    `\n\n# EQUIPO\n${etiqueta}es a los que podes asignar este contacto con asignar_asesor:\n` +
    lines.join("\n") +
    (actual ? `\nEste contacto ya esta asignado a ${displayName(actual)}.` : "\nEste contacto todavia no tiene asignacion.")
  );
}

async function loadHistory(conversationId: string): Promise<CollapsedHistory> {
  const rows = await db
    .select({ direction: messages.direction, body: messages.body })
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(desc(messages.createdAt))
    .limit(HISTORY_LIMIT);

  if (rows.length === 0) return "empty";

  const collapsed: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const m of rows.reverse()) {
    const role: "user" | "assistant" = m.direction === "in" ? "user" : "assistant";
    const text = m.body?.trim();
    if (!text) continue;
    const last = collapsed[collapsed.length - 1];
    if (last && last.role === role) last.content = `${last.content}\n${text}`;
    else collapsed.push({ role, content: text });
  }

  while (collapsed.length > 0 && collapsed[0].role === "assistant") collapsed.shift();
  if (collapsed.length === 0) return "no_user";
  if (collapsed[collapsed.length - 1].role !== "user") return "already_replied";
  return collapsed;
}

export const agentConfig = {
  hasApiKey: hasOpenRouterKey(),
  model: getAgentModel(),
  maxToolRounds: MAX_TOOL_ROUNDS,
  historyLimit: HISTORY_LIMIT,
};

/**
 * Devuelve el motivo para NO contestar (no parece un lead) o null. Solo en el primer
 * mensaje de la IA en el hilo; si ya se le escribio, o la persona lo marco como Lead,
 * o viene de una apertura a nuevo seguidor, no se mira.
 */
async function filtroPrimerMensaje(tenantId: string, conversationId: string, tags: string[]): Promise<string | null> {
  const marcas = tags.map((t) => t.toLowerCase());
  if (marcas.includes("lead") || marcas.includes("nuevo seguidor")) return null;
  const [salida] = await db
    .select({ id: messages.id })
    .from(messages)
    .where(and(eq(messages.conversationId, conversationId), eq(messages.direction, "out")))
    .limit(1);
  if (salida) return null;
  const { clasificar } = await import("./pendientes");
  const ult = await db
    .select({ dir: messages.direction, body: messages.body })
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(desc(messages.createdAt))
    .limit(12);
  const hilo = ult.reverse().filter((m) => m.body).map((m) => ({ de: m.dir === "in" ? "Cliente" : "Negocio", texto: m.body as string }));
  if (!hilo.length) return null;
  const [cerebro] = await db.select({ negocio: cerebros.negocio }).from(cerebros).where(eq(cerebros.tenantId, tenantId)).limit(1);
  const { modeloDeCuenta } = await import("./openrouter");
  const r = await clasificar(cerebro?.negocio ?? "", hilo, await modeloDeCuenta(tenantId));
  return r.esLead ? null : `No parece un posible cliente: ${r.motivo || "conversación personal"}. Contesta tú.`;
}

async function objetivoParaConversacion(
  tenantId: string,
  metadata: unknown
): Promise<{ objetivo: ObjetivoLlamada | "ambos"; bloque: string }> {
  const elegido = (metadata as { objetivo?: string } | null)?.objetivo;
  if (elegido === "call_setting" || elegido === "closing") {
    let enlaces = "";
    try {
      const [c] = await db
        .select({ enlaceSetting: cerebros.enlaceSetting, enlaceClosing: cerebros.enlaceClosing, enlacesExtra: cerebros.enlacesExtra })
        .from(cerebros)
        .where(eq(cerebros.tenantId, tenantId))
        .limit(1);
      const { bloqueEnlaces } = await import("@/lib/estrategia");
      enlaces = bloqueEnlaces(elegido, { enlaceSetting: c?.enlaceSetting, enlaceClosing: c?.enlaceClosing, enlacesExtra: c?.enlacesExtra });
    } catch {
      // sin enlaces: sigue con el objetivo
    }
    return { objetivo: elegido, bloque: bloqueObjetivoConversacion(elegido) + enlaces };
  }
  const { objetivoDeCuenta } = await import("@/lib/tipo-llamada");
  return { objetivo: await objetivoDeCuenta(tenantId), bloque: "" };
}
