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
  const body = (await request.json().catch(() => null)) as { activo?: unknown } | null;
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
