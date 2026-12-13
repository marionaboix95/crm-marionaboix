import "server-only";
import { db } from "@/db";
import { teamMembers, tenantMembers, tenants } from "@/db/schema";
import { and, eq, inArray, isNotNull, isNull, lt } from "drizzle-orm";
import { DIAS_CONSERVAR_CANCELADAS } from "../../config/planes";
import { debeBorrarse } from "@/lib/retencion";

/**
 * Borrado de cuentas canceladas (decision de Mariona, 13 dic 2026; spec en
 * specs/goodwood/retencion.md). Al terminar un plan cancelado, los datos se guardan
 * DIAS_CONSERVAR_CANCELADAS dias; si vuelve antes, todo sigue tal cual (el estado deja de
 * ser "cancelada" y esto no la toca). Pasado el plazo:
 *   - se borra la cuenta principal y sus cuentas adicionales (contactos, conversaciones,
 *     cerebro, pipelines... caen en cascada);
 *   - se borran las personas del equipo que no esten en ninguna otra cuenta (y su usuario
 *     de acceso);
 *   - los cobros y eventos de facturacion se conservan (la referencia queda en null), por
 *     obligacion contable. Las facturas viven en Stripe.
 * Nunca toca cuentas regaladas, la interna ni cancelaciones sin suscripcion de Stripe.
 * Lo llama el barrido diario (/api/seguimientos/process).
 */
export async function borrarCuentasCanceladas(ahora = new Date()): Promise<{ cuentas: number; personas: number }> {
  const limite = new Date(ahora.getTime() - DIAS_CONSERVAR_CANCELADAS * 86_400_000);
  const candidatas = await db
    .select({
      id: tenants.id,
      estadoPago: tenants.estadoPago,
      cortesia: tenants.cortesia,
      plan: tenants.plan,
      stripeSubscriptionId: tenants.stripeSubscriptionId,
      suscripcionHasta: tenants.suscripcionHasta,
      cuentaPrincipalId: tenants.cuentaPrincipalId,
    })
    .from(tenants)
    .where(
      and(
        eq(tenants.estadoPago, "cancelada"),
        isNull(tenants.cuentaPrincipalId),
        isNotNull(tenants.stripeSubscriptionId),
        lt(tenants.suscripcionHasta, limite)
      )
    )
    .limit(50);

  let cuentas = 0;
  let personas = 0;
  for (const c of candidatas) {
    // Doble comprobacion con la regla pura (la misma que prueban los tests).
    if (!debeBorrarse(c, DIAS_CONSERVAR_CANCELADAS, ahora)) continue;
    const adicionales = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.cuentaPrincipalId, c.id));
    const ids = [c.id, ...adicionales.map((a) => a.id)];
    const usuarios = await db
      .selectDistinct({ id: tenantMembers.userId })
      .from(tenantMembers)
      .where(inArray(tenantMembers.tenantId, ids));

    await db.delete(tenants).where(inArray(tenants.id, ids));
    cuentas += ids.length;
    console.log(`[borrado] cuenta cancelada ${c.id} borrada (${ids.length} cuenta/s)`);

    for (const u of usuarios) {
      const [otra] = await db.select({ t: tenantMembers.tenantId }).from(tenantMembers).where(eq(tenantMembers.userId, u.id)).limit(1);
      if (otra) continue; // sigue en otra cuenta: no se toca
      const [m] = await db.select({ superadmin: teamMembers.esSuperadmin }).from(teamMembers).where(eq(teamMembers.id, u.id)).limit(1);
      if (!m || m.superadmin) continue;
      await db.delete(teamMembers).where(eq(teamMembers.id, u.id));
      try {
        const { createAdminClient } = await import("@/lib/supabase/admin");
        await createAdminClient().auth.admin.deleteUser(u.id);
      } catch (err) {
        console.warn("[borrado] no se pudo borrar el usuario de acceso", u.id, err instanceof Error ? err.message : err);
      }
      personas += 1;
    }
  }
  return { cuentas, personas };
}
