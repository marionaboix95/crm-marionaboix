import { NextResponse } from "next/server";
import { db } from "@/db";
import { enviosChrome } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireCuentaOriginal } from "@/lib/api-auth";
import { marcarEnviado } from "@/lib/instagram-chrome";

export const dynamic = "force-dynamic";

/**
 * Un mensaje de la lista. Desde el panel: aprobar, saltar, cambiar el texto o volver a
 * proponer. Desde la tarea de Chrome: enviado o error.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireCuentaOriginal();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const tenantId = auth.member.tenantId;
  const body = (await request.json().catch(() => ({}))) as {
    accion?: string;
    texto?: unknown;
    textoVisto?: unknown;
    error?: unknown;
    textoEnviado?: unknown;
  };
  const donde = and(eq(enviosChrome.id, id), eq(enviosChrome.tenantId, tenantId));
  const ahora = new Date();
  switch (body.accion) {
    case "aprobar":
      await db.update(enviosChrome).set({ estado: "aprobado", aprobadoAt: ahora, updatedAt: ahora }).where(donde);
      break;
    case "saltar":
      await db.update(enviosChrome).set({ estado: "saltado", updatedAt: ahora }).where(donde);
      break;
    case "proponer":
      await db.update(enviosChrome).set({ estado: "propuesto", error: null, updatedAt: ahora }).where(donde);
      break;
    case "texto": {
      const texto = typeof body.texto === "string" ? body.texto.trim().slice(0, 1000) : "";
      if (!texto) return NextResponse.json({ error: "El mensaje no puede estar vacío" }, { status: 400 });
      const set: Partial<typeof enviosChrome.$inferInsert> = { texto, updatedAt: ahora };
      if (typeof body.textoVisto === "string") set.textoVisto = body.textoVisto.trim().slice(0, 1000) || null;
      await db.update(enviosChrome).set(set).where(donde);
      break;
    }
    case "enviado":
    case "error": {
      const r = await marcarEnviado(tenantId, id, body.accion === "enviado", {
        error: typeof body.error === "string" ? body.error : undefined,
        textoEnviado: typeof body.textoEnviado === "string" ? body.textoEnviado : undefined,
      });
      if (!r) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
      break;
    }
    default:
      return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
