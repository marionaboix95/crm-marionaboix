import { NextRequest, NextResponse } from "next/server";
import { isChannel } from "@/lib/channels/types";
import { moduloActivo } from "@/lib/config";
import { autorizarSimulador, crearConversacionSimulada, listarConversacionesSimuladas, mensajesSimulados } from "@/lib/simulador";

export const dynamic = "force-dynamic";

/** Admin con sesion o secreto del worker, y solo si el simulador esta activo. */
async function guard(request: NextRequest) {
  if (!moduloActivo("simulador")) {
    return { response: NextResponse.json({ error: "Simulador desactivado" }, { status: 404 }) };
  }
  return autorizarSimulador(request);
}

export async function GET(request: NextRequest) {
  const auth = await guard(request);
  if ("response" in auth) return auth.response;
  return NextResponse.json({ conversaciones: await listarConversacionesSimuladas(auth.member.tenantId) });
}

export async function POST(request: NextRequest) {
  const auth = await guard(request);
  if ("response" in auth) return auth.response;

  const body = (await request.json().catch(() => null)) as { canal?: unknown; nombre?: unknown; modo?: unknown; palabra?: unknown; objetivo?: unknown } | null;
  const canal = isChannel(body?.canal) ? body.canal : "whatsapp";
  const nombre = typeof body?.nombre === "string" ? body.nombre.slice(0, 80) : null;
  const modo = body?.modo === "palabra" || body?.modo === "seguidor" ? body.modo : null;
  const palabra = typeof body?.palabra === "string" ? body.palabra.slice(0, 40) : null;

  const objetivo = body?.objetivo === "closing" ? "closing" : "call_setting";
  const creada = await crearConversacionSimulada({ canal, nombre, modo, palabra, objetivo, member: auth.member });
  const messages = await mensajesSimulados(auth.member.tenantId, creada.conversationId);
  return NextResponse.json({ ...creada, messages }, { status: 201 });
}
