import "server-only";
import { leerCerebro } from "@/lib/cerebro";
import { getAgentModel, getOpenRouterClient, hasOpenRouterKey } from "@/lib/agent/openrouter";
import { mensajePorDefecto } from "@/lib/lead-magnet-reglas";

/**
 * Propone el primer mensaje privado de una campana con el metodo de setting de Settervia:
 * da lo prometido (o pide el primer dato para mandarlo), conecta con el problema que
 * resuelve el documento y acaba con UNA pregunta sobre su situacion de ahora. Escrito como
 * en Instagram: sin ¿ ni ¡ al principio, corto, cercano. Si no hay IA, un ejemplo fijo.
 */
export async function proponerPrimerMensaje(
  tenantId: string,
  c: { nombre: string; descripcion: string; pideDatos: boolean; primerDato: string | null; preguntaExtra: string }
): Promise<string> {
  const porDefecto = mensajePorDefecto(c.nombre || "la guía", c.pideDatos);
  if (!hasOpenRouterKey()) return porDefecto;
  try {
    const cerebro = await leerCerebro(tenantId);
    const pide = c.pideDatos
      ? `Antes de mandarlo hay que pedirle ${c.primerDato === "telefono" ? "su teléfono" : c.primerDato === "nombre" ? "su nombre" : "su email"}: el mensaje termina pidiéndolo («a qué email te lo envío?»). NO pongas {enlace}.`
      : c.preguntaExtra
        ? `Antes de mandarlo hay que preguntarle: «${c.preguntaExtra}». El mensaje termina con esa pregunta. NO pongas {enlace}.`
        : "El mensaje lleva el enlace: escribe {enlace} donde vaya, y después UNA pregunta corta sobre su situación de ahora relacionada con el tema del documento.";
    const r = await getOpenRouterClient().chat.completions.create({
      model: getAgentModel(),
      max_completion_tokens: 200,
      messages: [
        {
          role: "system",
          content:
            "Escribes el primer mensaje privado de Instagram que recibe alguien que comentó una palabra para pedir un documento gratis. " +
            "Reglas: máximo 3 frases cortas; cercano, como a una amiga, en español de España; empieza con «Holaa{nombre}!» (sin ¡ ni ¿ en todo el mensaje); " +
            "da las gracias o confirma que se lo mandas; la pregunta final tiene que tener sentido para ESTE negocio y ESTE documento " +
            "(nada de «para qué lo quieres usar»): pregunta por su situación actual en el tema del documento. Un emoji como mucho. " +
            "Devuelve solo el mensaje, sin comillas.",
        },
        {
          role: "user",
          content:
            `Negocio: ${cerebro.negocio.slice(0, 1500) || "(sin describir)"}\n` +
            `Documento: ${c.nombre}\nDe qué va y para quién: ${c.descripcion || "(sin describir)"}\n${pide}`,
        },
      ],
    });
    let m = (r.choices[0]?.message?.content ?? "").trim().replace(/^["«]|["»]$/g, "").replace(/[¿¡]/g, "");
    if (!m) return porDefecto;
    if (!m.includes("{nombre}")) m = m.replace(/^(Holaa*)\b/i, "$1{nombre}");
    if (!c.pideDatos && !c.preguntaExtra && !m.includes("{enlace}")) m = ponerEnlace(m);
    if (!/\?\s*\S{0,3}$/u.test(m)) return porDefecto;
    return m.slice(0, 900);
  } catch (err) {
    console.warn("[lead-magnet] propuesta", err instanceof Error ? err.message : err);
    return porDefecto;
  }
}

/** Mete {enlace} antes de la pregunta final (o al final si no hay donde). */
export function ponerEnlace(m: string): string {
  const partes = m.match(/^([\s\S]*[.!])\s+([^.!]*\?\s*\S{0,3})$/u);
  return partes ? `${partes[1]} 👉 {enlace}\n\n${partes[2]}` : `${m}\n\n{enlace}`;
}
