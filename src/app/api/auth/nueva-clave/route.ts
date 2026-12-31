import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { teamMembers } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getUsuarioSesion } from "@/lib/team";
import { createAdminClient } from "@/lib/supabase/admin";
import { validarClave } from "@/lib/clave";

export const dynamic = "force-dynamic";

/**
 * Cambio obligatorio de la contrasena temporal (FR-042/043). Lo hace el servidor con la
 * clave de servicio para poder marcar en el mismo paso que ya no es temporal: asi nadie
 * puede quitarse la marca sin haber cambiado de verdad la contrasena.
 */
export async function POST(request: NextRequest) {
  const usuario = await getUsuarioSesion();
  if (!usuario) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  // Solo para quien tiene una contrasena temporal pendiente. Sin esto, cualquier sesion
  // (robada, o abierta en un ordenador ajeno) cambiaba la contrasena sin saber la actual,
  // saltandose la comprobacion de /api/seguridad/clave. Ese es el camino normal.
  if (!usuario.debeCambiarClave) {
    return NextResponse.json(
      { error: "Para cambiar tu contrasena ve a Mi cuenta (te pedira la actual)." },
      { status: 403 }
    );
  }

  if (
    usuario.claveTemporalCaduca &&
    usuario.claveTemporalCaduca.getTime() < Date.now()
  ) {
    return NextResponse.json(
      { error: "La contrasena temporal caduco. Pide una nueva a la administradora." },
      { status: 403 }
    );
  }

  const body = (await request.json().catch(() => null)) as { clave?: unknown } | null;
  const clave = typeof body?.clave === "string" ? body.clave : "";
  const problema = validarClave(clave, usuario.email);
  if (problema) return NextResponse.json({ error: problema }, { status: 400 });

  const { error } = await createAdminClient().auth.admin.updateUserById(usuario.id, {
    password: clave,
  });
  if (error) {
    return NextResponse.json({ error: "No se pudo guardar la contrasena. Prueba otra." }, { status: 400 });
  }

  await db
    .update(teamMembers)
    .set({ debeCambiarClave: false, claveTemporalCaduca: null, updatedAt: new Date() })
    .where(eq(teamMembers.id, usuario.id));

  return NextResponse.json({ ok: true });
}
