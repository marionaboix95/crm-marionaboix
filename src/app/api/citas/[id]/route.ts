import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { citas } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireMember } from "@/lib/api-auth";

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
  const filas = await db
    .update(citas)
    .set({ estado: b.estado, updatedAt: new Date() })
    .where(and(eq(citas.id, id), eq(citas.tenantId, auth.member.tenantId)))
    .returning({ id: citas.id });
  if (filas.length === 0) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
