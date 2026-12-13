import { NextRequest, NextResponse } from "next/server";
import { COOKIE_CUENTA, cuentasDeUsuario, getUsuarioSesion } from "@/lib/team";

export const dynamic = "force-dynamic";

/**
 * Cambiar de cuenta (espacio). Solo a una cuenta a la que el usuario pertenece: la
 * cookie se vuelve a validar contra tenant_members en cada peticion, asi que aunque
 * alguien la edite a mano no entra en una cuenta ajena.
 */
export async function POST(request: NextRequest) {
  const usuario = await getUsuarioSesion();
  if (!usuario || usuario.debeCambiarClave) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as { tenantId?: unknown } | null;
  const tenantId = typeof body?.tenantId === "string" ? body.tenantId : "";
  const cuentas = await cuentasDeUsuario(usuario.id);
  if (!cuentas.some((c) => c.tenantId === tenantId)) {
    return NextResponse.json({ error: "Cuenta no encontrada" }, { status: 404 });
  }
  const res = NextResponse.json({ ok: true, tenantId });
  res.cookies.set(COOKIE_CUENTA, tenantId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  return res;
}
