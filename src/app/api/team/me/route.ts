import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { teamMembers, tenants } from "@/db/schema";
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
  const { resolveDefaultTenantId } = await import("@/lib/tenants");
  const cuentaOriginal =
    member.esSuperadmin && !member.vistaAdministradora && member.role === "admin" && member.tenantId === (await resolveDefaultTenantId());
  return NextResponse.json({
    member,
    cuentaOriginal,
    esSuperadmin: member.esSuperadmin,
    cuentas,
    nombreCuenta,
    cuentaActiva: cuentas.find((c) => c.tenantId === member.tenantId) ?? null,
  });
}

/** Configuracion > Mi cuenta: cada persona cambia su propio nombre (y nada mas). */
export async function PATCH(request: NextRequest) {
  const member = await getCurrentMember();
  if (!member || member.vistaAdministradora) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as { name?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 80) : "";
  if (name.length < 2) return NextResponse.json({ error: "Escribe tu nombre" }, { status: 400 });
  await db.update(teamMembers).set({ name, updatedAt: new Date() }).where(eq(teamMembers.id, member.id));
  return NextResponse.json({ ok: true, name });
}
