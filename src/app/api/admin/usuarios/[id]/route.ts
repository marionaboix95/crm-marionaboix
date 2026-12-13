import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { teamMembers, tenants } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireSuperadmin } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { validarClave } from "@/lib/clave";
import { PLANES } from "@/lib/planes";

export const dynamic = "force-dynamic";

/**
 * Gestion de un usuario desde el panel de administradora:
 *   { activo }            activar o desactivar (no puede entrar en ninguna cuenta)
 *   { plan }              plan de las cuentas de las que es propietaria
 *   { claveTemporal }     nueva contrasena temporal (7 dias, cambio obligatorio)
 *   { esSuperadmin }      dar o quitar el acceso de administradora de la plataforma
 * La superadmin no se puede desactivar a si misma.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSuperadmin();
  if ("response" in auth) return auth.response;
  const { id } = await params;

  const [usuario] = await db.select().from(teamMembers).where(eq(teamMembers.id, id)).limit(1);
  if (!usuario) return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });

  const body = (await request.json().catch(() => null)) as {
    activo?: unknown;
    plan?: unknown;
    claveTemporal?: unknown;
    esSuperadmin?: unknown;
  } | null;

  if (typeof body?.esSuperadmin === "boolean") {
    if (id === auth.usuario.id && !body.esSuperadmin) {
      return NextResponse.json({ error: "No puedes quitarte a ti misma el acceso de administradora." }, { status: 400 });
    }
    await db.update(teamMembers).set({ esSuperadmin: body.esSuperadmin, updatedAt: new Date() }).where(eq(teamMembers.id, id));
  }

  if (typeof body?.activo === "boolean") {
    if (id === auth.usuario.id && !body.activo) {
      return NextResponse.json({ error: "No puedes desactivarte a ti misma." }, { status: 400 });
    }
    await db.update(teamMembers).set({ active: body.activo, updatedAt: new Date() }).where(eq(teamMembers.id, id));
    // Desactivar tambien cierra sus sesiones abiertas.
    if (!body.activo) {
      await createAdminClient().auth.admin.signOut(id).catch(() => {});
    }
  }

  if (typeof body?.plan === "string" && body.plan.trim()) {
    if (!PLANES.some((p) => p.id === body.plan)) {
      return NextResponse.json({ error: "Plan desconocido" }, { status: 400 });
    }
    await db
      .update(tenants)
      .set({ plan: body.plan as string, updatedAt: new Date() })
      .where(eq(tenants.ownerId, id));
  }

  if (typeof body?.claveTemporal === "string") {
    if (id === auth.usuario.id) {
      return NextResponse.json({ error: "Tu contrasena la cambias tu desde tu perfil." }, { status: 400 });
    }
    const problema = validarClave(body.claveTemporal, usuario.email);
    if (problema) return NextResponse.json({ error: problema }, { status: 400 });
    const { error } = await createAdminClient().auth.admin.updateUserById(id, {
      password: body.claveTemporal,
    });
    if (error) return NextResponse.json({ error: "No se pudo poner la contrasena" }, { status: 502 });
    await db
      .update(teamMembers)
      .set({
        debeCambiarClave: true,
        claveTemporalCaduca: new Date(Date.now() + 7 * 24 * 3600 * 1000),
        updatedAt: new Date(),
      })
      .where(eq(teamMembers.id, id));
  }

  return NextResponse.json({ ok: true });
}
