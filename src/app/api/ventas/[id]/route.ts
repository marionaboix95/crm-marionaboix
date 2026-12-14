import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { asignarVenta, borrarVentaManual } from "@/lib/ventas";

export const dynamic = "force-dynamic";

/** Unir una venta a su contacto: { contactId }. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const contactId = typeof b?.contactId === "string" ? b.contactId : "";
  if (!contactId) return NextResponse.json({ error: "Elige el contacto" }, { status: 400 });
  const ok = await asignarVenta(auth.member.tenantId, id, contactId);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "No encontrada" }, { status: 404 });
}

/** Borrar una venta apuntada a mano (las de Hotmart, Stripe... no se borran). */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const ok = await borrarVentaManual(auth.member.tenantId, id);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "No encontrada" }, { status: 404 });
}
