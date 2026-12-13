import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { desconectar } from "@/lib/calendarios";
import { esProveedor } from "@/lib/calendarios-reglas";

export const dynamic = "force-dynamic";

/** Desconectar un calendario: borra el aviso al otro lado y los tokens. */
export async function DELETE(_: Request, { params }: { params: Promise<{ proveedor: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { proveedor } = await params;
  if (!esProveedor(proveedor)) return NextResponse.json({ error: "Calendario no valido" }, { status: 404 });
  await desconectar(auth.member.tenantId, proveedor);
  return NextResponse.json({ ok: true });
}
