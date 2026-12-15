import "server-only";
import { db } from "@/db";
import { cerebros, conversations, messages } from "@/db/schema";
import { and, asc, eq } from "drizzle-orm";
import { conReintento, getOpenRouterClient, modeloDeCuenta } from "@/lib/agent/openrouter";
import { PROVEEDOR_SIMULADOR } from "@/lib/simulador";
import { type ObjetivoLlamada } from "@/lib/correcciones-reglas";

/**
 * Aprender del simulador: Mariona corrige o mejora un mensaje de la IA, la conversacion
 * sigue desde la version buena y, al final, las correcciones se guardan en el cerebro.
 */

/** Objetivo de la conversacion simulada; si no se eligio, el de la cuenta (con «ambos», call setting). */
export async function objetivoDeConversacion(tenantId: string, conversationId: string): Promise<ObjetivoLlamada> {
  const [c] = await db.select({ metadata: conversations.metadata }).from(conversations).where(eq(conversations.id, conversationId)).limit(1);
  const o = (c?.metadata as { objetivo?: string } | null)?.objetivo;
  if (o === "closing" || o === "call_setting") return o;
  const { objetivoDeCuenta } = await import("@/lib/tipo-llamada");
  return (await objetivoDeCuenta(tenantId)) === "closing" ? "closing" : "call_setting";
}

interface Correccion {
  original: string;
  porque: string | null;
  guardado?: boolean;
}

async function conversacionSimulada(tenantId: string, conversationId: string) {
  const [c] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, conversationId), eq(conversations.tenantId, tenantId), eq(conversations.provider, PROVEEDOR_SIMULADOR)))
    .limit(1);
  return c ?? null;
}

async function hilo(conversationId: string) {
  return db
    .select({ id: messages.id, direction: messages.direction, body: messages.body, rawPayload: messages.rawPayload })
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(asc(messages.createdAt));
}

/** La IA propone una version mejor del mensaje, siguiendo la indicacion de Mariona. */
export async function mejorarMensaje(tenantId: string, conversationId: string, messageId: string, indicacion: string) {
  if (!(await conversacionSimulada(tenantId, conversationId))) return null;
  const lista = await hilo(conversationId);
  const i = lista.findIndex((m) => m.id === messageId);
  if (i < 0 || lista[i].direction !== "out") return null;
  const antes = lista.slice(Math.max(0, i - 12), i).map((m) => `${m.direction === "in" ? "Cliente" : "Tú"}: ${m.body ?? ""}`).join("\n");
  const [cer] = await db.select({ instrucciones: cerebros.instrucciones }).from(cerebros).where(eq(cerebros.tenantId, tenantId)).limit(1);
  const modelo = await modeloDeCuenta(tenantId);
  const r = await conReintento(() => getOpenRouterClient().chat.completions.create({
    model: modelo,
    temperature: 0.5,
    max_tokens: 400,
    messages: [
      {
        role: "system",
        content:
          "Reescribes UN mensaje de Instagram de un setter para que sea mejor, siguiendo sus instrucciones y la indicación de la dueña. " +
          "Devuelve SOLO el mensaje nuevo, sin comillas ni explicaciones. Mismo estilo: corto, cercano, terminando con una pregunta.",
      },
      {
        role: "user",
        content:
          `INSTRUCCIONES DEL SETTER (resumen):\n${(cer?.instrucciones ?? "").slice(0, 9000)}\n\nCONVERSACIÓN HASTA AHORA:\n${antes}\n\n` +
          `MENSAJE QUE HAY QUE MEJORAR:\n${lista[i].body ?? ""}\n\nINDICACIÓN DE LA DUEÑA: ${indicacion.trim() || "hazlo más natural y más en su estilo"}`,
      },
    ],
  }));
  return (r.choices[0]?.message?.content ?? "").trim().replace(/^["«]|["»]$/g, "").slice(0, 1500);
}

/** Cambia el mensaje por la version buena (la conversacion sigue desde ahi) y apunta la correccion. */
export async function corregirMensaje(tenantId: string, conversationId: string, messageId: string, texto: string, porque: string | null) {
  if (!(await conversacionSimulada(tenantId, conversationId))) return false;
  const [m] = await db
    .select({ body: messages.body, rawPayload: messages.rawPayload, direction: messages.direction })
    .from(messages)
    .where(and(eq(messages.id, messageId), eq(messages.conversationId, conversationId)))
    .limit(1);
  if (!m || m.direction !== "out") return false;
  const previo = (m.rawPayload as { correccion?: Correccion } | null)?.correccion;
  const correccion: Correccion = { original: previo?.original ?? m.body ?? "", porque: porque?.trim() || previo?.porque || null };
  await db
    .update(messages)
    .set({ body: texto.trim().slice(0, 2000), rawPayload: { ...((m.rawPayload as object | null) ?? {}), correccion } })
    .where(eq(messages.id, messageId));
  return true;
}

/** Las correcciones aun no guardadas de la conversacion pasan al cerebro como ejemplos. */
export async function guardarCorrecciones(tenantId: string, conversationId: string, _por?: string) {
  if (!(await conversacionSimulada(tenantId, conversationId))) return { guardadas: 0 };
  const lista = await hilo(conversationId);
  const lineas: string[] = [];
  const marcar: string[] = [];
  lista.forEach((m, i) => {
    const c = (m.rawPayload as { correccion?: Correccion } | null)?.correccion;
    if (!c || c.guardado || m.direction !== "out") return;
    const anterior = [...lista.slice(0, i)].reverse().find((x) => x.direction === "in");
    const contexto = anterior?.body ? `Cuando la persona dice «${anterior.body.slice(0, 200)}»` : "Al abrir la conversación";
    lineas.push(
      `- ${contexto}: NO contestes «${c.original.slice(0, 300)}». Mejor así: «${(m.body ?? "").slice(0, 400)}».${c.porque ? ` Por qué: ${c.porque.slice(0, 900)}` : ""}`
    );
    marcar.push(m.id);
  });
  if (!lineas.length) return { guardadas: 0 };

  const objetivo = await objetivoDeConversacion(tenantId, conversationId);
  const [cer] = await db.select({ correcciones: cerebros.correcciones }).from(cerebros).where(eq(cerebros.tenantId, tenantId)).limit(1);
  const fecha = new Date().toISOString();
  const nuevas = lineas.map((texto) => ({ id: crypto.randomUUID(), objetivo, texto, fecha }));
  await db
    .update(cerebros)
    .set({ correcciones: [...(cer?.correcciones ?? []), ...nuevas], updatedAt: new Date() })
    .where(eq(cerebros.tenantId, tenantId));

  for (const id of marcar) {
    const m = lista.find((x) => x.id === id)!;
    const raw = (m.rawPayload as { correccion?: Correccion } | null) ?? {};
    await db.update(messages).set({ rawPayload: { ...raw, correccion: { ...raw.correccion!, guardado: true } } }).where(eq(messages.id, id));
  }
  return { guardadas: lineas.length, objetivo };
}

const TITULO_ANTIGUO = "CORRECCIONES DE MARIONA (aprendidas en el simulador";

/**
 * Las correcciones que se guardaron dentro de las instrucciones (antes del 15 dic) pasan a
 * su apartado propio, con el «por qué» entero (se recupera de los mensajes del simulador).
 */
export async function migrarCorreccionesAntiguas(tenantId: string): Promise<void> {
  const [cer] = await db.select({ instrucciones: cerebros.instrucciones, correcciones: cerebros.correcciones }).from(cerebros).where(eq(cerebros.tenantId, tenantId)).limit(1);
  if (!cer || !cer.instrucciones.includes(TITULO_ANTIGUO)) return;
  const filas = cer.instrucciones.split("\n");
  const i = filas.findIndex((f) => f.startsWith(TITULO_ANTIGUO));
  let fin = i + 1;
  while (fin < filas.length && filas[fin].startsWith("- ")) fin++;
  const antiguas = filas.slice(i + 1, fin);

  // Rehacer desde los mensajes corregidos (texto completo); si no estan, se copian tal cual.
  const corregidos = await db
    .select({ id: messages.id, conversationId: messages.conversationId, body: messages.body, rawPayload: messages.rawPayload, createdAt: messages.createdAt })
    .from(messages)
    .innerJoin(conversations, eq(messages.conversationId, conversations.id))
    .where(and(eq(conversations.tenantId, tenantId), eq(conversations.provider, PROVEEDOR_SIMULADOR), eq(messages.direction, "out")))
    .orderBy(asc(messages.createdAt));
  const lineas: string[] = [];
  for (const m of corregidos) {
    const c = (m.rawPayload as { correccion?: Correccion } | null)?.correccion;
    if (!c?.guardado) continue;
    const hiloConv = await hilo(m.conversationId as string);
    const idx = hiloConv.findIndex((x) => x.id === m.id);
    const anterior = [...hiloConv.slice(0, idx)].reverse().find((x) => x.direction === "in");
    const contexto = anterior?.body ? `Cuando la persona dice «${anterior.body.slice(0, 200)}»` : "Al abrir la conversación";
    lineas.push(`- ${contexto}: NO contestes «${c.original.slice(0, 300)}». Mejor así: «${(m.body ?? "").slice(0, 400)}».${c.porque ? ` Por qué: ${c.porque.slice(0, 900)}` : ""}`);
  }
  const usar = lineas.length >= antiguas.length ? lineas : antiguas;
  const fecha = new Date().toISOString();
  const nuevas = usar.map((texto) => ({ id: crypto.randomUUID(), objetivo: "call_setting" as const, texto, fecha }));
  filas.splice(i, fin - i);
  await db
    .update(cerebros)
    .set({ instrucciones: filas.join("\n").trimEnd(), correcciones: [...(cer.correcciones ?? []), ...nuevas] })
    .where(eq(cerebros.tenantId, tenantId));
}
