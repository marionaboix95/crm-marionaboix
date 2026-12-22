import "server-only";
import { db } from "@/db";
import { citas, contacts, teamMembers, tenantMembers, tenants } from "@/db/schema";
import { and, asc, eq, isNull, or, type SQL } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { ID_MIEMBRO_LOCAL, modoLocal } from "@/lib/modo-local";
import { COOKIE_DISPOSITIVO } from "@/lib/dispositivo";

/**
 * Sesion que entro gracias a un dispositivo de confianza que ya se quito desde
 * Seguridad: se trata como sin sesion hasta que vuelva a poner el codigo.
 */
async function sesionConDispositivoQuitado(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
): Promise<boolean> {
  let valor: string | undefined;
  try {
    valor = (await cookies()).get(COOKIE_DISPOSITIVO)?.value;
  } catch {
    valor = undefined;
  }
  const { verificacionPendiente } = await import("@/lib/dispositivos");
  return (await verificacionPendiente(supabase, userId, valor)) !== null;
}

/**
 * Equipo y visibilidad.
 *
 * Supabase Auth dice QUIEN entro; `team_members` dice QUE ES (admin o asesor) y si
 * sigue activo. Toda ruta que devuelva contactos, conversaciones, operaciones o
 * actividades pasa por `getCurrentMember()` y aplica `ownerFilter()`:
 *
 *   admin   -> ve todo, asigna, administra el equipo
 *   asesor  -> ve solo los contactos que tiene asignados (y lo que cuelga de ellos)
 *
 * El filtro se aplica en el servidor, no en la UI: un asesor que arme la URL a mano
 * tampoco ve lo ajeno.
 */

export type TeamRole = "admin" | "asesor";
export type RolCuenta = "propietaria" | "administrador" | "equipo" | "lectura";

export interface TeamMember {
  id: string;
  email: string;
  name: string | null;
  /** Rol DENTRO de la cuenta activa, traducido al modelo del nucleo. */
  role: TeamRole;
  active: boolean;
  /** Cuenta (espacio) activa: todo lo que se lee y escribe va filtrado por ella. */
  tenantId: string;
  rolCuenta: RolCuenta;
  /** Superadmin de la plataforma: puede abrir el panel de administradora. */
  esSuperadmin: boolean;
  debeCambiarClave: boolean;
  /** No puede cambiar nada en esta cuenta (rol lectura, o una administradora mirando por dentro). */
  soloLectura: boolean;
  /** Administradora de la plataforma viendo una cuenta que no es suya (solo lectura). */
  vistaAdministradora: boolean;
}

/** Rol interno para una administradora que mira una cuenta ajena: ve todo, no cambia nada. */
const ROL_VISTA = "vista_administradora";

/** Cookie con la cuenta activa. Se valida contra tenant_members en cada peticion. */
export const COOKIE_CUENTA = "gw_cuenta";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function rolCuenta(valor: string): RolCuenta {
  return valor === "propietaria" || valor === "administrador" || valor === "lectura"
    ? valor
    : "equipo";
}

function toMember(
  row: typeof teamMembers.$inferSelect,
  cuenta: { tenantId: string; role: string }
): TeamMember {
  const vista = cuenta.role === ROL_VISTA;
  const rc = vista ? "lectura" : rolCuenta(cuenta.role);
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    // La vista de administradora ve todo como una admin (sin filtro por asignacion), pero en solo lectura.
    role: vista || rc === "propietaria" || rc === "administrador" ? "admin" : "asesor",
    active: row.active,
    tenantId: cuenta.tenantId,
    rolCuenta: rc,
    esSuperadmin: row.esSuperadmin,
    debeCambiarClave: row.debeCambiarClave,
    soloLectura: rc === "lectura",
    vistaAdministradora: vista,
  };
}

export interface CuentaDeUsuario {
  tenantId: string;
  nombre: string;
  role: RolCuenta;
}

/** Cuentas activas a las que entra un usuario (para el selector de cuenta). */
export async function cuentasDeUsuario(userId: string): Promise<CuentaDeUsuario[]> {
  const filas = await db
    .select({ tenantId: tenantMembers.tenantId, role: tenantMembers.role, nombre: tenants.name })
    .from(tenantMembers)
    .innerJoin(tenants, eq(tenants.id, tenantMembers.tenantId))
    .where(
      and(
        eq(tenantMembers.userId, userId),
        eq(tenantMembers.active, true),
        eq(tenants.status, "activa")
      )
    )
    .orderBy(asc(tenantMembers.createdAt));
  return filas.map((f) => ({ tenantId: f.tenantId, nombre: f.nombre, role: rolCuenta(f.role) }));
}

/**
 * Cuenta activa del usuario: la de la cookie si sigue siendo suya; si no, la primera de
 * la que es propietaria; si no, la primera a la que pertenece. null = ninguna.
 */
async function resolverCuenta(
  userId: string,
  esSuperadmin = false
): Promise<{ tenantId: string; role: string } | null> {
  const lista = await cuentasDeUsuario(userId);
  let pedida: string | undefined;
  try {
    pedida = (await cookies()).get(COOKIE_CUENTA)?.value;
  } catch {
    pedida = undefined; // fuera de una peticion (no deberia pasar aca)
  }
  // Administradora de la plataforma mirando una cuenta ajena: solo lectura, y solo si existe y esta activa.
  if (esSuperadmin && pedida && UUID.test(pedida) && !lista.some((c) => c.tenantId === pedida)
      && (await (await import("@/lib/dos-pasos")).administradoraVerificada())) {
    const [t] = await db.select({ id: tenants.id }).from(tenants)
      .where(and(eq(tenants.id, pedida), eq(tenants.status, "activa"))).limit(1);
    if (t) return { tenantId: t.id, role: ROL_VISTA };
  }
  if (lista.length === 0) return null;
  const elegida =
    (pedida && UUID.test(pedida) && lista.find((c) => c.tenantId === pedida)) ||
    lista.find((c) => c.role === "propietaria") ||
    lista[0];
  return { tenantId: elegida.tenantId, role: elegida.role };
}

/**
 * Miembro del equipo de la sesion actual, o null si no hay sesion, si el usuario
 * no esta en `team_members` o si fue desactivado.
 *
 * Un usuario de Auth que no este en el equipo no es un error de programacion: es
 * alguien que quedo fuera (desactivado, o se colo por un signup abierto). Se lo
 * trata como no autorizado.
 */
// Una sola consulta por carga de pagina aunque la llamen varios componentes.
export const getCurrentMember = cache(leerMiembroActual);

async function leerMiembroActual(): Promise<TeamMember | null> {
  // Modo local: no hay sesion que leer. El administrador de mentira lo crea
  // `npm run local` por el mismo camino que el primer admin de una instancia real (el
  // disparador sobre auth.users), asi que se lee de la base como cualquier otro.
  if (modoLocal()) {
    const [row] = await db
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.id, ID_MIEMBRO_LOCAL))
      .limit(1);
    if (!row) return null;
    const cuenta = await resolverCuenta(row.id, row.esSuperadmin && !row.debeCambiarClave);
    return cuenta ? toMember(row, cuenta) : null;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  if (await sesionConDispositivoQuitado(supabase, user.id)) return null;

  const [row] = await db
    .select()
    .from(teamMembers)
    .where(eq(teamMembers.id, user.id))
    .limit(1);

  if (!row || !row.active) return null;
  // Con contrasena temporal no se entra a nada hasta cambiarla (/cambiar-clave).
  if (row.debeCambiarClave) return null;
  const cuenta = await resolverCuenta(row.id, row.esSuperadmin && !row.debeCambiarClave);
  if (!cuenta) return null;
  await marcarAcceso(row);
  return toMember(row, cuenta);
}

/** Ultimo acceso para el panel de administradora; como mucho una escritura cada 5 min. */
async function marcarAcceso(row: typeof teamMembers.$inferSelect): Promise<void> {
  const hace = row.ultimoAcceso ? Date.now() - row.ultimoAcceso.getTime() : Infinity;
  if (hace < 5 * 60 * 1000) return;
  try {
    await db.update(teamMembers).set({ ultimoAcceso: new Date() }).where(eq(teamMembers.id, row.id));
  } catch {
    /* no bloquea el acceso */
  }
}

/**
 * Usuario de la sesion aunque no tenga cuenta activa (para el panel de administradora y
 * para el cambio obligatorio de contrasena). null si no hay sesion o esta desactivado.
 */
export async function getUsuarioSesion(): Promise<typeof teamMembers.$inferSelect | null> {
  let id: string | undefined;
  if (modoLocal()) {
    id = ID_MIEMBRO_LOCAL;
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    id = user?.id;
    if (id && (await sesionConDispositivoQuitado(supabase, id))) return null;
  }
  if (!id) return null;
  const [row] = await db.select().from(teamMembers).where(eq(teamMembers.id, id)).limit(1);
  return row && row.active ? row : null;
}

/** Miembros de UNA cuenta (por defecto, la activa de quien pregunta). */
export async function listMembers(opts: {
  tenantId: string;
  onlyActive?: boolean;
}): Promise<TeamMember[]> {
  const rows = await db
    .select({ m: teamMembers, role: tenantMembers.role, activoCuenta: tenantMembers.active })
    .from(tenantMembers)
    .innerJoin(teamMembers, eq(teamMembers.id, tenantMembers.userId))
    .where(eq(tenantMembers.tenantId, opts.tenantId))
    .orderBy(asc(tenantMembers.createdAt));
  return rows
    .filter((r) => !opts.onlyActive || (r.m.active && r.activoCuenta))
    .map((r) => ({
      ...toMember(r.m, { tenantId: opts.tenantId, role: r.role }),
      active: r.m.active && r.activoCuenta,
    }));
}

/** Un miembro de una cuenta concreta; null si no pertenece a ella. */
export async function getMember(id: string, tenantId: string): Promise<TeamMember | null> {
  const [r] = await db
    .select({ m: teamMembers, role: tenantMembers.role, activoCuenta: tenantMembers.active })
    .from(tenantMembers)
    .innerJoin(teamMembers, eq(teamMembers.id, tenantMembers.userId))
    .where(and(eq(tenantMembers.userId, id), eq(tenantMembers.tenantId, tenantId)))
    .limit(1);
  if (!r) return null;
  return { ...toMember(r.m, { tenantId, role: r.role }), active: r.m.active && r.activoCuenta };
}

/**
 * Condicion SQL de visibilidad sobre `contacts`. `undefined` = sin filtro (admin).
 * Para tablas que cuelgan del contacto (conversaciones, operaciones, actividades) se
 * hace join a `contacts` y se aplica la misma condicion.
 */
export function ownerFilter(member: TeamMember): SQL {
  const deLaCuenta = eq(contacts.tenantId, member.tenantId);
  if (member.role === "admin") return deLaCuenta;
  return and(deLaCuenta, eq(contacts.ownerId, member.id))!;
}

/**
 * Citas que puede ver el miembro (la consulta debe hacer leftJoin con `contacts`):
 * el admin, todas las de su cuenta; el asesor, las de sus contactos y las que no
 * cuelgan de ningun contacto (como en PATCH /api/citas/[id]).
 */
export function citasVisibles(member: TeamMember): SQL {
  const deLaCuenta = eq(citas.tenantId, member.tenantId);
  if (member.role === "admin") return deLaCuenta;
  return and(deLaCuenta, or(isNull(citas.contactId), eq(contacts.ownerId, member.id)))!;
}

/**
 * Para `listConversations({ ownerId })` y similares: `undefined` = sin filtro.
 */
export function visibleOwnerId(member: TeamMember): string | undefined {
  return member.role === "admin" ? undefined : member.id;
}

/** true si el miembro puede ver/tocar este contacto. */
export function canAccessContact(
  member: TeamMember,
  contact: { ownerId: string | null; tenantId: string }
): boolean {
  if (contact.tenantId !== member.tenantId) return false;
  return member.role === "admin" || contact.ownerId === member.id;
}

/**
 * Como `canAccessContact`, pero a partir del id: consulta `owner_id`. Para rutas por
 * id (operacion, actividad, hilo) que solo tienen el contact_id a mano. Un contacto
 * inexistente devuelve false, y la ruta responde 404 sin confirmar que exista.
 */
export async function canAccessContactId(
  member: TeamMember,
  contactId: string
): Promise<boolean> {
  const [row] = await db
    .select({ ownerId: contacts.ownerId })
    .from(contacts)
    .where(and(eq(contacts.id, contactId), eq(contacts.tenantId, member.tenantId)))
    .limit(1);
  if (!row) return false;
  return member.role === "admin" || row.ownerId === member.id;
}

/** true si ya hay al menos un miembro: decide si el registro publico sigue abierto. */
export async function hayMiembros(): Promise<boolean> {
  const [row] = await db.select({ id: teamMembers.id }).from(teamMembers).limit(1);
  return Boolean(row);
}

/**
 * Busca un asesor activo por nombre o email, tolerante a mayusculas, acentos y
 * nombres parciales ("juan" matchea "Juan Perez"). Lo usa el agente: el prompt dice
 * "asignaselo a Juan" y aca se resuelve a quien es Juan.
 *
 * Devuelve `ambiguous` cuando mas de uno matchea, para que el agente pregunte en vez
 * de adivinar.
 */
export async function findMemberByName(
  query: string,
  tenantId: string
): Promise<
  | { status: "found"; member: TeamMember }
  | { status: "ambiguous"; candidates: TeamMember[] }
  | { status: "not_found"; available: TeamMember[] }
> {
  const members = await listMembers({ tenantId, onlyActive: true });
  const q = normalize(query);
  if (!q) return { status: "not_found", available: members };

  const exact = members.filter(
    (m) => normalize(m.name ?? "") === q || normalize(m.email) === q
  );
  if (exact.length === 1) return { status: "found", member: exact[0] };

  const partial = members.filter((m) => {
    const name = normalize(m.name ?? "");
    const emailUser = normalize(m.email.split("@")[0]);
    return (
      name.includes(q) ||
      (q.includes(name) && name.length > 2) ||
      emailUser === q ||
      name.split(" ").some((part) => part === q)
    );
  });

  if (partial.length === 1) return { status: "found", member: partial[0] };
  if (partial.length > 1) return { status: "ambiguous", candidates: partial };
  return { status: "not_found", available: members };
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

export function displayName(member: Pick<TeamMember, "name" | "email">): string {
  return member.name?.trim() || member.email.split("@")[0];
}
