import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { teamMembers, tenantMembers } from "@/db/schema";
import { and, eq, inArray, ne } from "drizzle-orm";
import { requireAdmin } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

/**
 * Editar el rol o el estado de un miembro DENTRO de la cuenta activa (solo admin de la
 * cuenta). El nombre es global del usuario: solo se cambia si la persona pertenece
 * unicamente a esta cuenta, para que el admin de una cuenta no renombre a alguien que
 * tambien esta en otras.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const tenantId = auth.member.tenantId;

  let body: { name?: string; role?: string; active?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalido" }, { status: 400 });
  }

  const [target] = await db
    .select({ role: tenantMembers.role, active: tenantMembers.active })
    .from(tenantMembers)
    .where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.userId, id)))
    .limit(1);
  if (!target) {
    return NextResponse.json({ error: "Miembro no encontrado" }, { status: 404 });
  }

  // La propietaria de la cuenta no se degrada ni se desactiva desde aqui.
  if (target.role === "propietaria" && (body.role !== undefined || body.active === false)) {
    return NextResponse.json(
      { error: "La propietaria de la cuenta no se puede cambiar desde el equipo." },
      { status: 400 }
    );
  }

  const update: { role?: string; active?: boolean } = {};
  if (body.role !== undefined && target.role !== "propietaria") {
    update.role = body.role === "admin" ? "administrador" : "equipo";
  }
  if (body.active !== undefined) update.active = Boolean(body.active);

  const esAdmin = (r: string) => r === "propietaria" || r === "administrador";
  const quitaAdmin =
    esAdmin(target.role) &&
    target.active &&
    ((update.role !== undefined && !esAdmin(update.role)) || update.active === false);
  if (quitaAdmin) {
    const otros = await db
      .select({ id: tenantMembers.userId })
      .from(tenantMembers)
      .where(
        and(
          eq(tenantMembers.tenantId, tenantId),
          inArray(tenantMembers.role, ["propietaria", "administrador"]),
          eq(tenantMembers.active, true),
          ne(tenantMembers.userId, id)
        )
      );
    if (otros.length === 0) {
      return NextResponse.json(
        { error: "Es el unico administrador activo. Nombra otro antes." },
        { status: 400 }
      );
    }
  }

  if (Object.keys(update).length > 0) {
    await db
      .update(tenantMembers)
      .set(update)
      .where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.userId, id)));
  }

  if (body.name !== undefined) {
    const cuentas = await db
      .select({ t: tenantMembers.tenantId })
      .from(tenantMembers)
      .where(eq(tenantMembers.userId, id));
    if (cuentas.length === 1) {
      await db
        .update(teamMembers)
        .set({ name: body.name.trim() || null, updatedAt: new Date() })
        .where(eq(teamMembers.id, id));
    }
  }

  const [row] = await db.select().from(teamMembers).where(eq(teamMembers.id, id)).limit(1);
  const [tm] = await db
    .select()
    .from(tenantMembers)
    .where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.userId, id)))
    .limit(1);
  return NextResponse.json({
    id: row.id,
    email: row.email,
    name: row.name,
    role: esAdmin(tm.role) ? "admin" : "asesor",
    active: row.active && tm.active,
  });
}
