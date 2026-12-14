import "server-only";
import { db } from "@/db";
import { cerebros, contacts, conversations, deals, pipelineStages } from "@/db/schema";
import { and, eq, gte, inArray, isNotNull, ne, or, sql } from "drizzle-orm";
import { isChannel } from "@/lib/channels/types";
import { getAgentConfig } from "@/lib/agent/config";
import { bloqueIdiomaDeCuenta, renderContexto, renderSystemPrompt } from "@/lib/agent/prompt";
import { bloqueConocimiento } from "@/lib/cerebro";
import { usoParaResponder } from "@/lib/planes";
import { HORA_LIMITE, instruccionSeguimiento, normalizarHoras, seguimientoQueToca } from "@/lib/seguimientos-reglas";
import { PROVEEDOR_SIMULADOR } from "@/lib/simulador";

/**
 * Seguimientos automaticos. Un barrido (cada pocos minutos) busca conversaciones en las que
 * el lead dejo de contestar y, si la cuenta los tiene activados, la IA le escribe un mensaje
 * corto de seguimiento por el camino normal de salida (deliverMessage). Cuenta como una
 * respuesta de la IA del plan. Nunca fuera de la ventana de 24 h de Meta.
 */

const MAX_POR_BARRIDO = 20;

interface Resultado {
  revisadas: number;
  enviados: number;
  motivos: Record<string, number>;
}

export async function barrerSeguimientos(ahora = new Date()): Promise<Resultado> {
  const res: Resultado = { revisadas: 0, enviados: 0, motivos: {} };
  const anotar = (m: string) => (res.motivos[m] = (res.motivos[m] ?? 0) + 1);

  const cuentas = await db
    .select({ tenantId: cerebros.tenantId, horas: cerebros.seguimientoHoras })
    .from(cerebros)
    .where(eq(cerebros.seguimientosActivos, true));
  if (!cuentas.length) return res;
  const horasDe = new Map(cuentas.map((c) => [c.tenantId, normalizarHoras(c.horas)]));

  // Candidatas: el ultimo mensaje es nuestro, el lead escribio hace menos de 23 h y la IA esta encendida en el hilo.
  const desde = new Date(ahora.getTime() - (HORA_LIMITE + 0.5) * 3_600_000);
  const hilos = await db
    .select()
    .from(conversations)
    .where(
      and(
        inArray(conversations.tenantId, [...horasDe.keys()]),
        eq(conversations.lastDirection, "out"),
        isNotNull(conversations.lastInboundAt),
        gte(conversations.lastInboundAt, desde),
        eq(conversations.aiEnabled, true),
        eq(conversations.needsHuman, false),
        ne(conversations.provider, PROVEEDOR_SIMULADOR),
        isNotNull(conversations.contactId)
      )
    )
    .limit(200);

  for (const hilo of hilos) {
    if (res.enviados >= MAX_POR_BARRIDO) break;
    res.revisadas++;
    const horas = horasDe.get(hilo.tenantId)!;
    const n = seguimientoQueToca(
      {
        ultimoEntrante: hilo.lastInboundAt,
        ultimaDireccion: hilo.lastDirection,
        enviados: hilo.seguimientosEnviados,
        referencia: hilo.seguimientoRef,
      },
      horas,
      ahora
    );
    if (!n) continue;
    try {
      const motivo = await enviarSeguimiento(hilo, n, horas.length);
      if (motivo === "enviado") res.enviados++;
      anotar(motivo);
    } catch (err) {
      anotar("error");
      console.error("[seguimientos]", hilo.id, err instanceof Error ? err.message : err);
    }
  }
  return res;
}

async function enviarSeguimiento(hilo: typeof conversations.$inferSelect, n: number, total: number): Promise<string> {
  const tenantId = hilo.tenantId;
  const [contacto] = await db.select().from(contacts)
    .where(and(eq(contacts.id, hilo.contactId!), eq(contacts.tenantId, tenantId))).limit(1);
  if (!contacto || !contacto.aiEnabled || contacto.needsHuman) return "ia_apagada_contacto";

  // Ya agendado o descartado: no se le persigue.
  const [cerrado] = await db
    .select({ id: deals.id })
    .from(deals)
    .innerJoin(pipelineStages, eq(pipelineStages.id, deals.stageId))
    .where(and(eq(deals.contactId, contacto.id), eq(deals.tenantId, tenantId), or(eq(pipelineStages.isWon, true), eq(pipelineStages.isLost, true))))
    .limit(1);
  if (cerrado) return "etapa_cerrada";

  const canal = isChannel(hilo.channel) ? hilo.channel : "instagram";
  const config = await getAgentConfig(tenantId, canal);
  if (!config.enabled) return "agente_apagado";
  const uso = await usoParaResponder(tenantId);
  if (uso.agotado) return "limite_del_plan";
  if (!process.env.OPENROUTER_API_KEY) return "sin_ia";

  // Se reserva el seguimiento antes de escribir: dos barridos a la vez no mandan dos.
  const reservado = await db
    .update(conversations)
    .set({ seguimientosEnviados: n, seguimientoRef: hilo.lastInboundAt, seguimientoUltimoAt: new Date() })
    .where(
      and(
        eq(conversations.id, hilo.id),
        eq(conversations.lastDirection, "out"),
        sql`${conversations.lastInboundAt} = ${hilo.lastInboundAt!.toISOString()}::timestamptz`,
        sql`(${conversations.seguimientoRef} is distinct from ${hilo.lastInboundAt!.toISOString()}::timestamptz or ${conversations.seguimientosEnviados} < ${n})`
      )
    )
    .returning({ id: conversations.id });
  if (!reservado.length) return "ya_reservado";

  const historial = await cargarHistorial(hilo.id, tenantId);
  const [conocimiento, contexto, idioma] = await Promise.all([bloqueConocimiento(tenantId), renderContexto(contacto.id, tenantId), bloqueIdiomaDeCuenta(tenantId)]);
  const { getOpenRouterClient } = await import("@/lib/agent/openrouter");
  const r = await getOpenRouterClient().chat.completions.create({
    model: config.model,
    max_completion_tokens: 300,
    messages: [
      { role: "system", content: renderSystemPrompt(config.systemPrompt, { channel: canal }) + idioma + conocimiento + contexto + instruccionSeguimiento(n, total) },
      ...historial,
    ],
  });
  const { limpiarSignos } = await import("@/lib/agent/forma");
  // Un seguimiento es un solo mensaje corto: sin ¿ ¡ y sin lineas en blanco.
  const texto = limpiarSignos(r.choices[0]?.message?.content?.trim() ?? "").replace(/\n\s*\n/g, "\n");
  if (!texto) return "respuesta_vacia";
  const { enviarOGuardar } = await import("@/lib/borradores");
  const entrega = await enviarOGuardar(tenantId, hilo.id, hilo.provider, texto);
  return entrega.ok ? (entrega.borrador ? "borrador" : "enviado") : "fallo_envio";
}

async function cargarHistorial(conversationId: string, tenantId: string) {
  const { messages } = await import("@/db/schema");
  const { desc } = await import("drizzle-orm");
  const filas = await db
    .select({ direction: messages.direction, body: messages.body })
    .from(messages)
    .where(and(eq(messages.conversationId, conversationId), eq(messages.tenantId, tenantId)))
    .orderBy(desc(messages.createdAt))
    .limit(30);
  return filas
    .reverse()
    .filter((m) => m.body?.trim())
    .map((m) => ({ role: m.direction === "out" ? ("assistant" as const) : ("user" as const), content: m.body! }));
}

// Barrido oportunista: cada instancia lo lanza como mucho cada 10 min al entrar un webhook,
// para que funcione tambien donde no hay cron frecuente (Vercel Hobby).
let ultimoOportunista = 0;
export async function barrerSeguimientosSiToca(): Promise<void> {
  if (Date.now() - ultimoOportunista < 10 * 60_000) return;
  ultimoOportunista = Date.now();
  try {
    await barrerSeguimientos();
    const { enviarInformesSemanales } = await import("@/lib/informe");
    await enviarInformesSemanales();
  } catch (err) {
    console.error("[seguimientos] barrido oportunista", err instanceof Error ? err.message : err);
  }
}
