import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { teamMembers, tenantMembers } from "@/db/schema";
import { sql } from "drizzle-orm";
import { requireSuperadmin } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { correoDeAccesoActivo, invitarPorCorreo } from "@/lib/auth-correo";
import { validarClave } from "@/lib/clave";
import { resolveDefaultTenantId } from "@/lib/tenants";

export const dynamic = "force-dynamic";

const DIAS_CLAVE_TEMPORAL = 7;

/**
 * Nueva administradora de la plataforma (otra superadmin). No se le crea cuenta propia:
 * entra como Administrador en la cuenta principal y abre el panel de administradora, desde
 * donde puede mirar por dentro cualquier cuenta en solo lectura. Si el correo ya existe,
 * se le da el permiso. La contrasena temporal la escribe la administradora que la crea.
 */
export async function POST(request: NextRequest) {
  const auth = await requireSuperadmin();
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => null)) as { nombre?: unknown; email?: unknown; clave?: unknown; invitar?: unknown } | null;
  const nombre = typeof body?.nombre === "string" ? body.nombre.trim().slice(0, 120) : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const clave = typeof body?.clave === "string" ? body.clave : "";
  const invitar = body?.invitar === true && correoDeAccesoActivo();
  if (!nombre) return NextResponse.json({ error: "Falta el nombre" }, { status: 400 });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: "Correo invalido" }, { status: 400 });

  const [existente] = await db.execute<{ id: string }>(sql`select id from auth.users where lower(email) = ${email} limit 1`);
  let userId = existente?.id ?? null;
  let correoEnviado = false;
  if (!userId) {
    if (invitar) {
      const r = await invitarPorCorreo(email, nombre);
      if ("error" in r) return NextResponse.json({ error: `No se pudo enviar la invitacion: ${r.error}` }, { status: 502 });
      userId = r.userId;
      correoEnviado = true;
    } else {
      const problema = validarClave(clave, email);
      if (problema) return NextResponse.json({ error: problema }, { status: 400 });
      const { data, error } = await createAdminClient().auth.admin.createUser({
        email,
        password: clave,
        email_confirm: true,
        user_metadata: { full_name: nombre },
      });
      if (error || !data.user) return NextResponse.json({ error: error?.message ?? "No se pudo crear el usuario" }, { status: 502 });
      userId = data.user.id;
    }
  }

  const temporal = !existente && !correoEnviado;
  await db
    .insert(teamMembers)
    .values({
      id: userId,
      email,
      name: nombre,
      role: "admin",
      active: true,
      esSuperadmin: true,
      debeCambiarClave: temporal,
      claveTemporalCaduca: temporal ? new Date(Date.now() + DIAS_CLAVE_TEMPORAL * 24 * 3600 * 1000) : null,
    })
    .onConflictDoUpdate({ target: teamMembers.id, set: { esSuperadmin: true, active: true, updatedAt: new Date() } });

  // Administrador de la cuenta principal, para que tenga su panel completo al entrar.
  const principal = await resolveDefaultTenantId();
  if (principal) {
    await db
      .insert(tenantMembers)
      .values({ tenantId: principal, userId, role: "administrador", active: true })
      .onConflictDoUpdate({ target: [tenantMembers.tenantId, tenantMembers.userId], set: { role: "administrador", active: true } });
  }

  return NextResponse.json(
    { ok: true, userId, usuarioExistente: Boolean(existente), correoEnviado, claveTemporal: temporal, caducaEnDias: temporal ? DIAS_CLAVE_TEMPORAL : null },
    { status: 201 }
  );
}
