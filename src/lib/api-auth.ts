import "server-only";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { getCurrentMember, getUsuarioSesion, type TeamMember } from "@/lib/team";
import type { teamMembers } from "@/db/schema";

/**
 * Guardas para route handlers. Devuelven el miembro o la respuesta de error ya
 * armada, para que cada ruta sea:
 *
 *   const auth = await requireMember();
 *   if ("response" in auth) return auth.response;
 *   const { member } = auth;
 */

type Guard = { member: TeamMember } | { response: NextResponse };

export async function requireMember(): Promise<Guard> {
  const member = await getCurrentMember();
  if (!member) {
    return {
      response: NextResponse.json(
        { error: "No tienes acceso. Pide a un administrador que te agregue al equipo." },
        { status: 403 }
      ),
    };
  }
  // Solo lectura: se puede mirar todo, pero nada que cambie datos. El metodo lo pone el
  // middleware en x-gw-metodo (lo sobrescribe siempre); si falta, se trata como escritura.
  if (member.soloLectura) {
    let metodo = "";
    try {
      metodo = (await headers()).get("x-gw-metodo") ?? "";
    } catch {
      metodo = "";
    }
    if (metodo !== "GET" && metodo !== "HEAD") {
      return {
        response: NextResponse.json(
          { error: member.vistaAdministradora ? "Estas viendo esta cuenta en modo solo lectura." : "Tu acceso a esta cuenta es de solo lectura." },
          { status: 403 }
        ),
      };
    }
  }
  return { member };
}

export async function requireAdmin(): Promise<Guard> {
  const auth = await requireMember();
  if ("response" in auth) return auth;
  if (auth.member.role !== "admin") {
    return {
      response: NextResponse.json(
        { error: "Solo un administrador puede hacer esto." },
        { status: 403 }
      ),
    };
  }
  return auth;
}

/**
 * Superadmin de la plataforma (solo Mariona). No depende de la cuenta activa: el panel
 * de administradora gestiona usuarios y cuentas, no los datos de una cuenta.
 */
export async function requireSuperadmin(): Promise<
  { usuario: typeof teamMembers.$inferSelect } | { response: NextResponse }
> {
  const usuario = await getUsuarioSesion();
  if (!usuario || !usuario.esSuperadmin || usuario.debeCambiarClave) {
    return { response: NextResponse.json({ error: "No encontrado" }, { status: 404 }) };
  }
  const { administradoraVerificada } = await import("@/lib/dos-pasos");
  if (!(await administradoraVerificada())) {
    return {
      response: NextResponse.json(
        { error: "Activa la verificacion en dos pasos para usar el panel de administradora.", dosPasos: true },
        { status: 403 }
      ),
    };
  }
  return { usuario };
}

/**
 * Cuenta original (la de Mariona): superadmin, dentro de su propia cuenta y no mirando
 * otra. Lo de Instagram desde Chrome solo existe aqui; para el resto, 404.
 */
export async function requireCuentaOriginal(): Promise<Guard> {
  const auth = await requireMember();
  if ("response" in auth) return auth;
  const { member } = auth;
  const { resolveDefaultTenantId } = await import("@/lib/tenants");
  const original = await resolveDefaultTenantId();
  if (!member.esSuperadmin || member.vistaAdministradora || member.role !== "admin" || member.tenantId !== original) {
    return { response: NextResponse.json({ error: "No encontrado" }, { status: 404 }) };
  }
  return auth;
}
