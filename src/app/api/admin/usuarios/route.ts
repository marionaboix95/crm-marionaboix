import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { teamMembers } from "@/db/schema";
import { sql } from "drizzle-orm";
import { requireSuperadmin } from "@/lib/api-auth";
import { crearCuenta, listarUsuariosAdmin } from "@/lib/cuentas";
import { createAdminClient } from "@/lib/supabase/admin";
import { correoDeAccesoActivo, invitarPorCorreo } from "@/lib/auth-correo";
import { validarClave } from "@/lib/clave";
import { esModalidad, PLANES } from "@/lib/planes";

export const dynamic = "force-dynamic";

const DIAS_CLAVE_TEMPORAL = 7;

/** Panel de administradora: todos los usuarios con sus cuentas (sin datos de clientes). */
export async function GET() {
  const auth = await requireSuperadmin();
  if ("response" in auth) return auth.response;
  return NextResponse.json({
    usuarios: await listarUsuariosAdmin(),
    correoActivo: correoDeAccesoActivo(),
  });
}

/**
 * Nuevo usuario = usuario de acceso + su propia cuenta (panel de usuario vacio, igual
 * que el de Mariona). Dos formas de darle acceso:
 *   - contrasena temporal que escribe la administradora: caduca a los 7 dias y el
 *     usuario tiene que cambiarla al entrar por primera vez;
 *   - invitacion por correo (si la instancia manda correos): elige su contrasena.
 */
export async function POST(request: NextRequest) {
  const auth = await requireSuperadmin();
  if ("response" in auth) return auth.response;

  const body = (await request.json().catch(() => null)) as {
    nombre?: unknown;
    email?: unknown;
    clave?: unknown;
    nombreCuenta?: unknown;
    plan?: unknown;
    modalidad?: unknown;
    cortesia?: unknown;
    invitar?: unknown;
  } | null;

  const nombre = typeof body?.nombre === "string" ? body.nombre.trim().slice(0, 120) : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const clave = typeof body?.clave === "string" ? body.clave : "";
  const nombreCuenta =
    typeof body?.nombreCuenta === "string" && body.nombreCuenta.trim()
      ? body.nombreCuenta.trim()
      : nombre || email.split("@")[0];
  const plan = typeof body?.plan === "string" && PLANES.some((p) => p.id === body.plan) ? body.plan : "sin_plan";
  const modalidad = esModalidad(body?.modalidad) ? body.modalidad : "autonomo";
  const cortesia = body?.cortesia === true;
  const invitar = body?.invitar === true && correoDeAccesoActivo();

  if (!nombre) return NextResponse.json({ error: "Falta el nombre" }, { status: 400 });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ error: "Correo invalido" }, { status: 400 });
  }
  if (!invitar) {
    const problema = validarClave(clave, email);
    if (problema) return NextResponse.json({ error: problema }, { status: 400 });
  }

  const [existente] = await db.execute<{ id: string }>(
    sql`select id from auth.users where lower(email) = ${email} limit 1`
  );

  let userId = existente?.id ?? null;
  let correoEnviado = false;

  if (!userId && invitar) {
    const r = await invitarPorCorreo(email, nombre);
    if ("error" in r) {
      return NextResponse.json({ error: `No se pudo enviar la invitacion: ${r.error}` }, { status: 502 });
    }
    userId = r.userId;
    correoEnviado = true;
  }

  if (!userId) {
    const { data, error } = await createAdminClient().auth.admin.createUser({
      email,
      password: clave,
      email_confirm: true,
      user_metadata: { full_name: nombre },
    });
    if (error || !data.user) {
      return NextResponse.json({ error: error?.message ?? "No se pudo crear el usuario" }, { status: 502 });
    }
    userId = data.user.id;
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
      debeCambiarClave: temporal,
      claveTemporalCaduca: temporal
        ? new Date(Date.now() + DIAS_CLAVE_TEMPORAL * 24 * 3600 * 1000)
        : null,
    })
    .onConflictDoNothing({ target: teamMembers.id });

  const { tenantId } = await crearCuenta({ nombre: nombreCuenta, propietariaId: userId, plan, modalidad, cortesia });

  return NextResponse.json(
    {
      ok: true,
      userId,
      tenantId,
      usuarioExistente: Boolean(existente),
      correoEnviado,
      claveTemporal: temporal,
      caducaEnDias: temporal ? DIAS_CLAVE_TEMPORAL : null,
    },
    { status: 201 }
  );
}
