import "server-only";
import { db } from "@/db";
import { cerebroDocumentos } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { conReintento, getOpenRouterClient, modeloDeCuenta } from "@/lib/agent/openrouter";
import { leerCerebro } from "@/lib/cerebro";
import { CALL_SETTING, CLOSING } from "@/lib/estrategia";

/**
 * Lee TODOS los documentos de un objetivo (guias, casos reales), lo que ya tiene escrito
 * la cuenta y lo que ha corregido en el simulador, y propone el paso a paso de como llevar
 * la conversacion a esa llamada. Es una propuesta: la persona la revisa y la guarda.
 */
export async function generarInstrucciones(tenantId: string, objetivo: "call_setting" | "closing"): Promise<{ texto: string; documentos: number; fin?: string | null; tokens?: unknown }> {
  const cerebro = await leerCerebro(tenantId);
  const docs = await db
    .select({ nombre: cerebroDocumentos.nombre, texto: cerebroDocumentos.texto })
    .from(cerebroDocumentos)
    .where(and(eq(cerebroDocumentos.tenantId, tenantId), eq(cerebroDocumentos.activo, true), eq(cerebroDocumentos.uso, "negocio"), eq(cerebroDocumentos.objetivo, objetivo)))
    .orderBy(desc(cerebroDocumentos.createdAt));
  const actuales = (objetivo === "closing" ? cerebro.instruccionesClosing : cerebro.instruccionesSetting).trim();
  const correcciones = cerebro.correcciones.filter((c) => c.objetivo === objetivo).map((c) => c.texto).join("\n");
  const nombreObjetivo = objetivo === "closing" ? "CLOSING (llamada de venta)" : "CALL SETTING (llamada de conocimiento)";
  const material = docs.map((d) => `=== ${d.nombre} ===\n${d.texto.slice(0, 50_000)}`).join("\n\n").slice(0, 150_000);

  const modelo = await modeloDeCuenta(tenantId);
  const r = await conReintento(() =>
    getOpenRouterClient().chat.completions.create({
      model: modelo,
      temperature: 0.3,
      max_completion_tokens: 8000,
      messages: [
        {
          role: "system",
          content:
            `Eres quien forma a un setter nuevo de este negocio. Escribe las INSTRUCCIONES para llevar una conversación de Instagram a ${nombreObjetivo}, ` +
            "en español de España, como una guía clara para la IA que va a escribir los mensajes. Formato: títulos en MAYÚSCULAS y listas con «- » o pasos numerados. Sin introducción ni despedida.\n" +
            "Reglas:\n" +
            "- Básate SOBRE TODO en los documentos y casos reales: saca el paso a paso que siguen, en qué orden, qué preguntan y cómo proponen y agendan la llamada.\n" +
            "- Copia literalmente, entre «», las frases que funcionan en los casos reales (son su forma de hablar), sin datos personales de nadie.\n" +
            "- Todas las reglas de «INSTRUCCIONES ACTUALES» y de «CORRECCIONES» tienen que seguir en tu texto (con sus frases literales): no las contradigas ni las quites; intégralas donde toquen.\n" +
            "- NO repitas lo de «CÓMO HABLA» (tono, signos, frases generales): eso ya lo tiene. Aquí va solo el paso a paso de la conversación hasta agendar esta llamada: cómo abrir, qué preguntar y en qué orden, cómo reaccionar, cuándo y cómo proponer la llamada, cómo agendar, qué hacer si pone pegas o deja de contestar.\n" +
            "- Respeta las reglas de CÓMO HABLA en los ejemplos (por ejemplo, sin ¿ ni ¡ si así lo dice).\n" +
            "- Nada de lo que es de la otra llamada: " +
            (objetivo === "call_setting"
              ? "en call setting no se cualifica la inversión ni se habla de dinero."
              : "en closing sí se cualifica (situación, objetivo con cifra y plazo, obstáculo, importancia, si está dispuesto a invertir, nunca cuánto).") +
            "\n- Sobre la IA: nunca dice por su cuenta que es una IA; solo si se lo preguntan directamente, dice con naturalidad que usa un asistente para poder contestar a todo el mundo, pero que detrás está la persona con su equipo. No escribas «nunca dices que eres una IA» a secas." +
            "\n- Agendar siempre con el enlace del calendario. No inventes precios, resultados ni datos que no estén en el material.\n" +
            "- Entre 600 y 1500 palabras.",
        },
        {
          role: "user",
          content:
            `CÓMO HABLA (instrucciones generales, ya las tiene):\n${cerebro.instrucciones.slice(0, 6000)}\n\n` +
            `INSTRUCCIONES ACTUALES PARA ESTA LLAMADA:\n${actuales || "(ninguna todavía)"}\n\n` +
            `CORRECCIONES DE LA DUEÑA EN EL SIMULADOR:\n${correcciones || "(ninguna)"}\n\n` +
            `BASE DE REFERENCIA (úsala solo para lo que el material no cubra):\n${objetivo === "closing" ? CLOSING : CALL_SETTING}\n\n` +
            `DOCUMENTOS Y CASOS REALES:\n${material || "(no hay documentos de esta llamada)"}`,
        },
      ],
    })
  );
  if (r.choices[0]?.finish_reason === "length") console.warn("[cerebro] generar: respuesta cortada por longitud");
  const texto = (r.choices[0]?.message?.content ?? "").trim().slice(0, 38_000);
  return { texto, documentos: docs.length, fin: r.choices[0]?.finish_reason ?? null, tokens: r.usage ?? null };
}

/**
 * Cambia unas instrucciones con una indicacion de la duena (escrita o dictada): aplica el
 * cambio y deja TODO lo demas igual. Devuelve el texto completo nuevo (propuesta).
 */
export async function ajustarInstrucciones(tenantId: string, texto: string, indicacion: string, parte: string): Promise<string> {
  const modelo = await modeloDeCuenta(tenantId);
  const r = await conReintento(() =>
    getOpenRouterClient().chat.completions.create({
      model: modelo,
      temperature: 0.2,
      max_completion_tokens: 12000,
      messages: [
        {
          role: "system",
          content:
            "Editas las instrucciones de un setter de Instagram. Te dan el texto actual y lo que la dueña quiere añadir o cambiar. " +
            "Devuelve el TEXTO COMPLETO actualizado: aplica el cambio en el sitio que le toca (o en un apartado nuevo si no encaja en ninguno) " +
            "y deja todo lo demás EXACTAMENTE igual, palabra por palabra, sin resumir, sin reordenar y sin quitar nada. " +
            "Si el cambio contradice algo, cambia solo esa parte. Escribe el cambio con el mismo formato (títulos en mayúsculas, listas con «- »). " +
            "Devuelve solo el texto, sin comentarios.",
        },
        {
          role: "user",
          content: `PARTE: ${parte}\n\nTEXTO ACTUAL:\n${texto || "(vacío)"}\n\nLO QUE QUIERE AÑADIR O CAMBIAR:\n${indicacion}`,
        },
      ],
    })
  );
  return (r.choices[0]?.message?.content ?? "").trim().slice(0, 39_000);
}
