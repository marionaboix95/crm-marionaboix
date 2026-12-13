import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { quitarCuentaAdicional } from "@/lib/multicuenta";

export const dynamic = "force-dynamic";

/** Quitar una cuenta adicional (se desactiva y se guardan sus datos; deja de cobrarse si era extra). */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const r = await quitarCuentaAdicional({ tenantId: auth.member.tenantId, adicionalId: id });
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json(r);
}
