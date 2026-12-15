import { db } from "@/db";
import { cerebroDocumentos } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { activarDocumento, borrarDocumento } from "@/lib/cerebro";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Activar o pausar un documento (la IA deja de usarlo sin borrarlo). */
export async function PATCH(request: NextRequest, { params }: Params) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as { activo?: unknown; objetivo?: unknown } | null;
  if (body && "objetivo" in body) {
    const objetivo = body.objetivo === "call_setting" || body.objetivo === "closing" ? body.objetivo : null;
    const r = await db
      .update(cerebroDocumentos)
      .set({ objetivo })
      .where(and(eq(cerebroDocumentos.id, id), eq(cerebroDocumentos.tenantId, auth.member.tenantId)))
      .returning({ id: cerebroDocumentos.id });
    return r.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "No encontrado" }, { status: 404 });
  }
  if (typeof body?.activo !== "boolean") return NextResponse.json({ error: "Falta activo" }, { status: 400 });
  const ok = await activarDocumento(auth.member.tenantId, id, body.activo);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "No encontrado" }, { status: 404 });
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const ok = await borrarDocumento(auth.member.tenantId, id);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "No encontrado" }, { status: 404 });
}
