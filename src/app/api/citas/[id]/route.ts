import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { citas } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireMember } from "@/lib/api-auth";
import { canAccessContactId } from "@/lib/team";

export const dynamic = "force-dynamic";

const ESTADOS = ["confirmada", "cancelada", "realizada", "no_asistio"];

/** Cambiar el estado de una cita: { estado }. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const b = (await request.json().catch(() => null)) as { estado?: unknown } | null;
  if (typeof b?.estado !== "string" || !ESTADOS.includes(b.estado)) {
    return NextResponse.json({ error: "Estado invalido" }, { status: 400 });
  }
  // Como en /resultado: un asesor solo toca las citas de sus contactos (lo ajeno, 404).
  const [cita] = await db
    .select({ contactId: citas.contactId })
    .from(citas)
    .where(and(eq(citas.id, id), eq(citas.tenantId, auth.member.tenantId)))
    .limit(1);
  if (!cita || (cita.contactId && !(await canAccessContactId(auth.member, cita.contactId)))) {
    return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  }
  const filas = await db
    .update(citas)
    .set({ estado: b.estado, updatedAt: new Date() })
    .where(and(eq(citas.id, id), eq(citas.tenantId, auth.member.tenantId)))
    .returning({ id: citas.id });
  if (filas.length === 0) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
