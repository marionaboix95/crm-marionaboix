import { NextRequest, NextResponse } from "next/server";
import { moduloActivo } from "@/lib/config";
import { requireAdmin } from "@/lib/api-auth";
import { corregirMensaje, guardarCorrecciones, mejorarMensaje } from "@/lib/simulador-aprender";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Aprender del simulador. accion: «mejorar» (la IA propone otra version), «corregir»
 * (guarda la version buena en la conversacion) o «guardar» (pasa las correcciones al cerebro).
 */
export async function POST(request: NextRequest) {
  if (!moduloActivo("simulador")) return NextResponse.json({ error: "Simulador desactivado" }, { status: 404 });
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const tenantId = auth.member.tenantId;
  const b = (await request.json().catch(() => ({}))) as {
    accion?: string;
    conversationId?: string;
    messageId?: string;
    texto?: string;
    indicacion?: string;
    porque?: string;
  };
  if (!b.conversationId) return NextResponse.json({ error: "Falta la conversación" }, { status: 400 });
  if (b.accion === "mejorar" && b.messageId) {
    try {
      const texto = await mejorarMensaje(tenantId, b.conversationId, b.messageId, b.indicacion ?? "");
      if (texto === null) return NextResponse.json({ error: "Mensaje no encontrado" }, { status: 404 });
      return NextResponse.json({ texto });
    } catch (err) {
      console.error("[simulador] mejorar", err instanceof Error ? err.message : err);
      return NextResponse.json({ error: "La IA no ha podido mejorarlo ahora. Prueba otra vez.", detalle: err instanceof Error ? err.message.slice(0, 200) : null }, { status: 502 });
    }
  }
  if (b.accion === "corregir" && b.messageId && b.texto?.trim()) {
    const ok = await corregirMensaje(tenantId, b.conversationId, b.messageId, b.texto, b.porque ?? null);
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Mensaje no encontrado" }, { status: 404 });
  }
  if (b.accion === "guardar") {
    const r = await guardarCorrecciones(tenantId, b.conversationId, auth.member.id);
    if ("error" in r && r.error) return NextResponse.json({ error: r.error }, { status: 400 });
    return NextResponse.json(r);
  }
  return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
}
