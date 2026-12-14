import "server-only";
import { conReintento, getOpenRouterClient, modeloDeCuenta } from "./openrouter";

/**
 * Mensaje para retomar una conversacion que se quedo sin contestar (fuera de las 24 h):
 * pide perdon con naturalidad y sigue desde el punto en que se quedo, hacia el objetivo
 * del cerebro. Tambien dice si es un posible cliente (si no, no se propone nada).
 */
export async function redactarRetomar(input: {
  tenantId: string;
  instrucciones: string;
  negocio: string;
  nombre: string | null;
  chat: { de: string; texto: string }[];
}): Promise<{ esLead: boolean; motivo: string; mensaje: string }> {
  const chat = input.chat.map((m) => `${m.de}: ${m.texto}`).join("\n").slice(-4000);
  try {
    const modelo = await modeloDeCuenta(input.tenantId);
    const r = await conReintento(() => getOpenRouterClient().chat.completions.create({
      model: modelo,
      temperature: 0.6,
      max_tokens: 400,
      messages: [
        {
          role: "system",
          content:
            "Eres el setter de este negocio y escribes por Instagram como indican sus instrucciones. " +
            "Esta conversación se quedó sin contestar hace días: el último mensaje es de la otra persona. " +
            'Responde SOLO un JSON: {"lead": true|false, "motivo": "frase corta en español", "mensaje": "..."}. ' +
            "lead=false si es amigo, familia, alumno o cliente actual, equipo, marca, spam o conversación personal (entonces mensaje vacío). " +
            "Si lead=true, «mensaje» es lo que se le envía ahora: empieza pidiendo perdón con naturalidad y en su estilo " +
            '(por ejemplo "Ostras [nombre] perdonaa, se me quedó tu mensaje abajo y no te contesté!"), ' +
            "después contesta a lo que dijo y termina con UNA pregunta que siga el paso que toca para llegar al objetivo (sin saltarte pasos, sin enlaces, sin precios). " +
            "Corto, como un mensaje de Instagram; puedes usar 2 líneas. Usa el nombre real solo si lo tienes; si no, sin nombre.",
        },
        {
          role: "user",
          content:
            `INSTRUCCIONES DEL NEGOCIO (resumen):\n${input.instrucciones.slice(0, 9000)}\n\nNEGOCIO:\n${input.negocio.slice(0, 1500)}\n\n` +
            `NOMBRE REAL: ${input.nombre ?? "(no se sabe)"}\n\nCONVERSACIÓN:\n${chat}`,
        },
      ],
    }));
    const texto = r.choices[0]?.message?.content ?? "";
    const j = JSON.parse(texto.slice(texto.indexOf("{"), texto.lastIndexOf("}") + 1)) as { lead?: boolean; motivo?: string; mensaje?: string };
    const mensaje = (j.mensaje ?? "").trim().slice(0, 900);
    return { esLead: j.lead === true && mensaje.length > 0, motivo: (j.motivo ?? "").slice(0, 140), mensaje };
  } catch {
    return { esLead: false, motivo: "No se pudo revisar", mensaje: "" };
  }
}
