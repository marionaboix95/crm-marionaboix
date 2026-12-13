import "server-only";
import { db } from "@/db";
import { recargasRespuestas, tenantMembers, tenants } from "@/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { RECARGA_RESPUESTAS, planSiguiente, precioRecarga } from "../../config/planes";
import { notifyMember } from "@/lib/notifications";

/**
 * Respuestas extra y avisos de uso. Objetivo: que el setter no se quede parado a mitad de
 * mes sin que el cliente se entere (aviso al 80 % y al 100 %) y, si el cliente lo activa,
 * que se recargue solo hasta el tope que el mismo ha puesto.
 */

export function mesActual(ahora = new Date()): string {
  return `${ahora.getUTCFullYear()}-${String(ahora.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

export async function extrasDelMes(tenantId: string): Promise<{ extra: number; recargasAuto: number }> {
  const [fila] = await db
    .select({
      extra: sql<number>`coalesce(sum(${recargasRespuestas.cantidad}), 0)::int`,
      auto: sql<number>`count(*) filter (where ${recargasRespuestas.origen} = 'auto')::int`,
    })
    .from(recargasRespuestas)
    .where(and(eq(recargasRespuestas.tenantId, tenantId), eq(recargasRespuestas.mes, mesActual()), eq(recargasRespuestas.estado, "pagada")));
  return { extra: fila?.extra ?? 0, recargasAuto: fila?.auto ?? 0 };
}

type Aviso = { title: string; body: string; url: string; tag: string; kind?: string; contactId?: string | null };

/** Avisa a todo el equipo activo de la cuenta (campana del CRM + movil si lo activo). */
export async function avisarEquipo(tenantId: string, aviso: Aviso) {
  return avisarA(tenantId, aviso, null);
}

/** Avisa a la propietaria y administradores de la cuenta. */
export async function avisarAdministradores(tenantId: string, aviso: Aviso) {
  return avisarA(tenantId, aviso, ["propietaria", "administrador"]);
}

async function avisarA(tenantId: string, aviso: Aviso, roles: string[] | null) {
  const admins = await db
    .select({ id: tenantMembers.userId })
    .from(tenantMembers)
    .where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.active, true), roles ? inArray(tenantMembers.role, roles) : undefined));
  for (const a of admins) {
    try {
      await notifyMember({ tenantId, memberId: a.id, kind: aviso.kind ?? "system", ...aviso });
    } catch (err) {
      console.error("[avisos]", err instanceof Error ? err.message : err);
    }
  }
}

/** Nivel de aviso que toca: 100, 80 o null. */
export function nivelAviso(usados: number, limite: number | null): 80 | 100 | null {
  if (!limite) return null;
  if (usados >= limite) return 100;
  if (usados >= limite * 0.8) return 80;
  return null;
}

/** Manda el aviso de uso una sola vez por nivel y mes. */
export async function revisarAvisoUso(tenantId: string, usados: number, limite: number | null): Promise<void> {
  const nivel = nivelAviso(usados, limite);
  if (!nivel) return;
  const clave = `${mesActual().slice(0, 7)}:${nivel}`;
  const [t] = await db.select({ aviso: tenants.avisoUso, auto: tenants.recargaAuto, plan: tenants.plan }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  if (!t) return;
  const anterior = t.aviso ?? "";
  if (anterior === clave || (nivel === 80 && anterior === `${mesActual().slice(0, 7)}:100`)) return;
  const cambiado = await db
    .update(tenants)
    .set({ avisoUso: clave })
    .where(and(eq(tenants.id, tenantId), sql`${tenants.avisoUso} is distinct from ${clave}`))
    .returning({ id: tenants.id });
  if (!cambiado.length) return;
  await avisarAdministradores(
    tenantId,
    nivel === 80
      ? {
          title: "Tu setter ha usado el 80 % de las respuestas del mes",
          body: t.auto
            ? "Tienes la recarga automática activada: no se quedará parado."
            : precioRecarga(t.plan) === null
              ? "Tu plan tiene un tope fijo: si se acaban, dejará de contestar hasta el mes que viene o hasta que subas de plan."
              : "Para que no se quede parado, añade 1.000 respuestas o activa la recarga automática.",
          url: "/plan",
          tag: "uso-respuestas",
        }
      : {
          title: "Tu setter ha llegado al límite de respuestas del mes",
          body: textoLimite(t.plan),
          url: "/plan",
          tag: "uso-respuestas",
        }
  );
}

/** Aviso del 100 %: recarga al precio de su plan y, si hay plan mayor, la sugerencia de subir. */
export function textoLimite(planId: string | null | undefined): string {
  const precio = precioRecarga(planId);
  const sig = planSiguiente(planId);
  if (precio === null) {
    return sig && planId && planId !== "sin_plan" && planId !== "pausa"
      ? `Ya no contesta. Tu plan tiene un tope fijo: pásate al plan ${sig.nombre} en «Mi plan» para que vuelva a contestar.`
      : "Ya no contesta. Elige un plan en «Mi plan» para que vuelva a contestar.";
  }
  const subir = sig ? ` Si te pasa cada mes, el plan ${sig.nombre} te sale mejor.` : "";
  return `Ya no contesta. Añade 1.000 respuestas por ${precio} € en «Mi plan».${subir}`;
}

/**
 * Recarga automatica: solo si el cliente la activo, no ha llegado a su tope del mes y hay
 * tarjeta en Stripe. Devuelve true si se anadieron respuestas.
 */
export async function intentarRecargaAuto(tenantId: string): Promise<boolean> {
  const [t] = await db
    .select({ auto: tenants.recargaAuto, tope: tenants.recargaTopeMes, customer: tenants.stripeCustomerId, sub: tenants.stripeSubscriptionId, plan: tenants.plan })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!t?.auto || !t.customer || !process.env.STRIPE_SECRET_KEY) return false;
  const precio = precioRecarga(t.plan);
  if (precio === null) return false;
  const { recargasAuto } = await extrasDelMes(tenantId);
  if (recargasAuto >= Math.min(t.tope, RECARGA_RESPUESTAS.topeMaximo)) return false;

  // Una sola recarga en curso por cuenta (indice unico parcial): dos respuestas a la vez no cobran dos veces.
  let pendiente: { id: string } | undefined;
  try {
    [pendiente] = await db
      .insert(recargasRespuestas)
      .values({ tenantId, mes: mesActual(), cantidad: RECARGA_RESPUESTAS.cantidad, origen: "auto", estado: "pendiente", importeCentimos: precio * 100 })
      .returning({ id: recargasRespuestas.id });
  } catch {
    return false;
  }
  if (!pendiente) return false;

  try {
    const { cobrarRecargaAuto } = await import("@/lib/stripe");
    const ref = await cobrarRecargaAuto({ customer: t.customer, suscripcion: t.sub, tenantId, precio });
    await db.update(recargasRespuestas).set({ estado: "pagada", stripeRef: ref }).where(eq(recargasRespuestas.id, pendiente.id));
    await avisarAdministradores(tenantId, {
      title: "Recarga automática: +1.000 respuestas",
      body: `Se han cobrado ${precio} € y tu setter sigue contestando este mes.`,
      url: "/plan",
      tag: "recarga-auto",
    });
    return true;
  } catch (err) {
    await db.delete(recargasRespuestas).where(eq(recargasRespuestas.id, pendiente.id));
    console.error("[recarga auto]", err instanceof Error ? err.message : err);
    await avisarAdministradores(tenantId, {
      title: "No se pudo hacer la recarga automática",
      body: "Revisa tu tarjeta en «Mi plan» o añade las respuestas a mano.",
      url: "/plan",
      tag: "recarga-auto",
    });
    return false;
  }
}

/** Registra una recarga pagada a mano (webhook de Stripe). Idempotente por sesion. */
export async function registrarRecargaManual(tenantId: string, cantidad: number, importeCentimos: number, ref: string) {
  await db
    .insert(recargasRespuestas)
    .values({ tenantId, mes: mesActual(), cantidad, origen: "manual", estado: "pagada", importeCentimos, stripeRef: ref })
    .onConflictDoNothing();
}
