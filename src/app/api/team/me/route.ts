import { NextResponse } from "next/server";
import { cuentasDeUsuario, getCurrentMember, getUsuarioSesion } from "@/lib/team";

export const dynamic = "force-dynamic";

/**
 * Quien soy, en que cuenta estoy y a que cuentas puedo cambiar. La UI lo usa para el
 * selector de cuenta, el enlace al panel de administradora y lo que ve un admin.
 */
export async function GET() {
  const member = await getCurrentMember();
  if (!member) {
    const usuario = await getUsuarioSesion();
    return NextResponse.json(
      {
        member: null,
        debeCambiarClave: usuario?.debeCambiarClave ?? false,
        esSuperadmin: Boolean(usuario?.esSuperadmin && !usuario.debeCambiarClave),
      },
      { status: 403 }
    );
  }
  const cuentas = await cuentasDeUsuario(member.id);
  return NextResponse.json({
    member,
    esSuperadmin: member.esSuperadmin,
    cuentas,
    cuentaActiva: cuentas.find((c) => c.tenantId === member.tenantId) ?? null,
  });
}
