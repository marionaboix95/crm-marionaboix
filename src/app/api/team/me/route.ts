import { NextResponse } from "next/server";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { eq } from "drizzle-orm";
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
  // Vista de administradora: la cuenta no es suya, se nombra aparte para la franja de aviso.
  const nombreCuenta = member.vistaAdministradora
    ? (await db.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, member.tenantId)).limit(1))[0]?.name ?? null
    : cuentas.find((c) => c.tenantId === member.tenantId)?.nombre ?? null;
  return NextResponse.json({
    member,
    esSuperadmin: member.esSuperadmin,
    cuentas,
    nombreCuenta,
    cuentaActiva: cuentas.find((c) => c.tenantId === member.tenantId) ?? null,
  });
}
