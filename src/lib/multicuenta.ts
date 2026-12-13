import "server-only";
import { db } from "@/db";
import { channelAccounts, tenantMembers, tenants } from "@/db/schema";
import { and, asc, eq, inArray } from "drizzle-orm";
import { adicionalesSinPlaza, capacidadCuentas, type Capacidad } from "@/lib/multicuenta-reglas";

/**
 * Varias cuentas por plan. Cada cuenta (un Instagram con su pagina de Facebook) es un
 * espacio con su cerebro, su CRM y su equipo; las adicionales apuntan a la principal con
 * `cuenta_principal_id`. La principal es la que paga y todas comparten sus respuestas.
 */

/** Cuenta que paga por esta (ella misma si es principal). */
export async function principalDe(tenantId: string): Promise<string> {
  const [t] = await db.select({ p: tenants.cuentaPrincipalId }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  return t?.p ?? tenantId;
}

/** Cuentas adicionales activas de una principal, de la mas antigua a la mas nueva. */
export async function adicionalesDe(principalId: string) {
  return db
    .select({ id: tenants.id, nombre: tenants.name, createdAt: tenants.createdAt })
    .from(tenants)
    .where(and(eq(tenants.cuentaPrincipalId, principalId), eq(tenants.status, "activa")))
    .orderBy(asc(tenants.createdAt));
}

/** Ids de todas las cuentas que comparten respuestas (principal + adicionales activas). */
export async function idsDelGrupo(principalId: string): Promise<string[]> {
  return [principalId, ...(await adicionalesDe(principalId)).map((a) => a.id)];
}

export interface CuentaDelGrupo {
  id: string;
  nombre: string;
  esPrincipal: boolean;
  instagram: boolean;
  facebook: boolean;
  /** Hay mas cuentas que plazas y esta (la mas nueva) se queda sin IA. */
  sinPlaza: boolean;
  /** La persona que mira puede entrar en ella. */
  puedeEntrar: boolean;
}

export interface EstadoCuentas {
  principalId: string;
  nombrePrincipal: string;
  esPrincipal: boolean;
  plan: string;
  periodo: string;
  capacidad: Capacidad;
  cuentas: CuentaDelGrupo[];
  tieneSuscripcion: boolean;
  cortesia: boolean;
}

export async function estadoCuentas(tenantId: string, userId?: string): Promise<EstadoCuentas> {
  const principalId = await principalDe(tenantId);
  const [p] = await db
    .select({ nombre: tenants.name, plan: tenants.plan, extra: tenants.cuentasExtra, periodo: tenants.periodo, sub: tenants.stripeSubscriptionId, cortesia: tenants.cortesia })
    .from(tenants)
    .where(eq(tenants.id, principalId))
    .limit(1);
  const adicionales = await adicionalesDe(principalId);
  const ids = [principalId, ...adicionales.map((a) => a.id)];
  const capacidad = capacidadCuentas(p?.plan, p?.extra ?? 0, ids.length);
  const sinPlaza = adicionalesSinPlaza(adicionales.map((a) => a.id), capacidad.total);
  const [canales, mias] = await Promise.all([
    db.select({ tenantId: channelAccounts.tenantId, platform: channelAccounts.platform }).from(channelAccounts)
      .where(and(inArray(channelAccounts.tenantId, ids), eq(channelAccounts.status, "active"))),
    userId
      ? db.select({ tenantId: tenantMembers.tenantId }).from(tenantMembers)
          .where(and(eq(tenantMembers.userId, userId), eq(tenantMembers.active, true), inArray(tenantMembers.tenantId, ids)))
      : Promise.resolve([] as Array<{ tenantId: string }>),
  ]);
  const fila = (id: string, nombre: string, esPrincipal: boolean): CuentaDelGrupo => ({
    id,
    nombre,
    esPrincipal,
    instagram: canales.some((c) => c.tenantId === id && c.platform === "instagram"),
    facebook: canales.some((c) => c.tenantId === id && c.platform === "facebook"),
    sinPlaza: sinPlaza.has(id),
    puedeEntrar: mias.some((m) => m.tenantId === id),
  });
  return {
    principalId,
    nombrePrincipal: p?.nombre ?? "",
    esPrincipal: principalId === tenantId,
    plan: p?.plan ?? "sin_plan",
    periodo: p?.periodo ?? "mensual",
    capacidad,
    cuentas: [fila(principalId, p?.nombre ?? "", true), ...adicionales.map((a) => fila(a.id, a.nombre, false))],
    tieneSuscripcion: Boolean(p?.sub),
    cortesia: p?.cortesia ?? false,
  };
}

/** ¿Esta cuenta adicional se ha quedado sin plaza (mas cuentas que las pagadas)? */
export async function cuentaSinPlaza(tenantId: string): Promise<boolean> {
  const principalId = await principalDe(tenantId);
  if (principalId === tenantId) return false;
  const [p] = await db.select({ plan: tenants.plan, extra: tenants.cuentasExtra }).from(tenants).where(eq(tenants.id, principalId)).limit(1);
  const adicionales = await adicionalesDe(principalId);
  const cap = capacidadCuentas(p?.plan, p?.extra ?? 0, adicionales.length + 1);
  return adicionalesSinPlaza(adicionales.map((a) => a.id), cap.total).has(tenantId);
}

/** El plan de la principal pasa a sus adicionales (los limites de cada cuenta salen de ahi). */
export async function propagarPlan(principalId: string, plan: string): Promise<void> {
  await db.update(tenants).set({ plan, updatedAt: new Date() }).where(eq(tenants.cuentaPrincipalId, principalId));
}

/**
 * Crea una cuenta adicional. Si no queda plaza, primero suma una cuenta extra a la
 * suscripcion (la persona ya confirmo el precio en la app). Devuelve la cuenta nueva.
 */
export async function crearCuentaAdicional(input: {
  tenantId: string;
  userId: string;
  nombre: string;
  confirmaPago: boolean;
}): Promise<{ tenantId: string; cobrada: boolean } | { error: string; status: number }> {
  const estado = await estadoCuentas(input.tenantId, input.userId);
  if (!estado.esPrincipal) return { error: "Las cuentas se añaden desde la cuenta principal", status: 400 };
  if (estado.plan === "sin_plan") return { error: "Primero elige un plan", status: 400 };
  const nombre = input.nombre.trim().slice(0, 120);
  if (nombre.length < 2) return { error: "Ponle un nombre a la cuenta", status: 400 };

  let cobrada = false;
  if (!estado.capacidad.hayHueco) {
    if (estado.capacidad.planSinExtras) {
      return { error: "Tu plan no incluye cuentas extra: pásate al Básico o a uno mayor desde «Mi plan».", status: 400 };
    }
    if (!estado.capacidad.puedeComprarExtra) {
      return { error: "Has llegado al máximo de cuentas extra. Escríbenos y te preparamos el plan para agencias.", status: 400 };
    }
    if (!input.confirmaPago) return { error: "Falta confirmar el pago de la cuenta extra", status: 402 };
    if (!estado.tieneSuscripcion) return { error: "La cuenta extra se cobra con tu plan: activa primero el pago del plan", status: 400 };
    const { ajustarCuentasExtra } = await import("@/lib/stripe");
    const r = await ajustarCuentasExtra(estado.principalId, estado.capacidad.extra + 1);
    if ("error" in r) return { error: r.error, status: 400 };
    cobrada = true;
  }

  const [principal] = await db
    .select({ owner: tenants.ownerId, plan: tenants.plan, cortesia: tenants.cortesia })
    .from(tenants)
    .where(eq(tenants.id, estado.principalId))
    .limit(1);
  const { crearCuenta } = await import("@/lib/cuentas");
  const { tenantId } = await crearCuenta({ nombre, propietariaId: input.userId, plan: principal?.plan, cortesia: principal?.cortesia });
  await db.update(tenants).set({ cuentaPrincipalId: estado.principalId }).where(eq(tenants.id, tenantId));
  // La propietaria de la principal tambien entra (si la crea una administradora).
  if (principal?.owner && principal.owner !== input.userId) {
    await db.insert(tenantMembers).values({ tenantId, userId: principal.owner, role: "propietaria", active: true }).onConflictDoNothing();
  }
  return { tenantId, cobrada };
}

/**
 * Quita una cuenta adicional: se desactiva (los datos se guardan) y, si ocupaba una plaza de
 * pago, se quita esa cuenta extra de la suscripcion.
 */
export async function quitarCuentaAdicional(input: { tenantId: string; adicionalId: string }): Promise<{ ok: true; descontada: boolean } | { error: string; status: number }> {
  const estado = await estadoCuentas(input.tenantId);
  if (!estado.esPrincipal) return { error: "Se quitan desde la cuenta principal", status: 400 };
  const cuenta = estado.cuentas.find((c) => c.id === input.adicionalId && !c.esPrincipal);
  if (!cuenta) return { error: "Cuenta no encontrada", status: 404 };
  await db.update(tenants).set({ status: "suspendida", updatedAt: new Date() }).where(eq(tenants.id, cuenta.id));
  // Si sobra una plaza pagada, se deja de cobrar.
  let descontada = false;
  const usadas = estado.capacidad.usadas - 1;
  if (estado.capacidad.extra > 0 && usadas < estado.capacidad.total && estado.tieneSuscripcion && !estado.cortesia) {
    const { ajustarCuentasExtra } = await import("@/lib/stripe");
    const nueva = Math.max(0, Math.max(usadas - estado.capacidad.incluidas, 0));
    if (nueva < estado.capacidad.extra) {
      const r = await ajustarCuentasExtra(estado.principalId, nueva);
      descontada = !("error" in r);
    }
  }
  return { ok: true, descontada };
}
