import "server-only";
import { db } from "@/db";
import { teamMembers, tenantMembers, tenants } from "@/db/schema";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { avisarAdministradores } from "@/lib/recargas";
import { enviarCorreo, htmlCorreo } from "@/lib/correo";
import { avisoPendiente, diasDeImpago, textoAviso, type NivelImpago } from "@/lib/impagos-reglas";

/**
 * Cobros fallidos: avisos de los dias 0, 3, 7 y 12 y cancelacion el dia 14 (reglas en
 * src/lib/impagos-reglas.ts). El dia 0 sale desde el webhook de Stripe al fallar el cobro;
 * el resto, desde el barrido diario (/api/seguimientos/process). Cada aviso va a la campana
 * del CRM, al movil y, si el correo esta configurado, por correo a la propietaria y las
 * administradoras. Stripe sigue reintentando el cobro (Smart Retries) mientras tanto.
 */

/** Correos de la propietaria y las administradoras activas de una cuenta. */
export async function correosDeAdministradoras(tenantId: string): Promise<string[]> {
  const filas = await db
    .select({ email: teamMembers.email })
    .from(tenantMembers)
    .innerJoin(teamMembers, eq(teamMembers.id, tenantMembers.userId))
    .where(
      and(
        eq(tenantMembers.tenantId, tenantId),
        eq(tenantMembers.active, true),
        inArray(tenantMembers.role, ["propietaria", "administrador"])
      )
    );
  return [...new Set(filas.map((f) => f.email).filter(Boolean))];
}

function base(): string {
  return (process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
}

/** Manda el aviso `nivel` (una sola vez: lo apunta en tenants.aviso_impago). */
export async function enviarAvisoImpago(tenantId: string, nivel: NivelImpago, desde: Date): Promise<void> {
  const apuntado = await db
    .update(tenants)
    .set({ avisoImpago: String(nivel), updatedAt: new Date() })
    .where(eq(tenants.id, tenantId))
    .returning({ id: tenants.id });
  if (!apuntado.length) return;
  const t = textoAviso(nivel, desde);
  const ruta = nivel === 14 ? "/plan" : "/settings/facturacion";
  await avisarAdministradores(tenantId, { title: t.asunto, body: t.corto, url: ruta, tag: "cobro-fallido", kind: "system" });
  const para = await correosDeAdministradoras(tenantId);
  await enviarCorreo({
    para,
    asunto: t.asunto,
    html: htmlCorreo({ titulo: t.asunto, parrafos: t.parrafos, boton: base() ? { texto: t.boton, url: `${base()}${ruta}` } : undefined }),
    texto: [...t.parrafos, base() ? `${t.boton}: ${base()}${ruta}` : ""].filter(Boolean).join("\n\n"),
  });
}

/** Primer cobro fallido (webhook): manda el aviso del dia 0 si aun no se mando. */
export async function avisarPrimerFallo(tenantId: string): Promise<void> {
  const [c] = await db
    .select({ desde: tenants.pagoFallidoDesde, aviso: tenants.avisoImpago, cortesia: tenants.cortesia })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!c?.desde || c.cortesia) return;
  const nivel = avisoPendiente(diasDeImpago(c.desde), c.aviso);
  if (nivel !== null && nivel < 14) await enviarAvisoImpago(tenantId, nivel, c.desde);
}

/**
 * Barrido diario: manda el aviso que toque a cada cuenta en impago y, a los 14 dias, cancela
 * la suscripcion en Stripe (si Stripe no la cancelo ya). Devuelve cuantos avisos y bajas hubo.
 */
export async function revisarImpagos(ahora = new Date()): Promise<{ avisos: number; canceladas: number }> {
  const cuentas = await db
    .select({ id: tenants.id, desde: tenants.pagoFallidoDesde, aviso: tenants.avisoImpago, sub: tenants.stripeSubscriptionId })
    .from(tenants)
    .where(
      and(
        eq(tenants.estadoPago, "impago"),
        isNotNull(tenants.pagoFallidoDesde),
        isNull(tenants.cuentaPrincipalId),
        eq(tenants.cortesia, false)
      )
    );
  let avisos = 0;
  let canceladas = 0;
  for (const c of cuentas) {
    if (!c.desde) continue;
    const nivel = avisoPendiente(diasDeImpago(c.desde, ahora), c.aviso);
    if (nivel === null) continue;
    try {
      if (nivel === 14) {
        if (c.sub && process.env.STRIPE_SECRET_KEY) {
          const { stripe } = await import("@/lib/stripe");
          const sub = await stripe().subscriptions.retrieve(c.sub);
          if (sub.status !== "canceled") {
            await stripe().subscriptions.cancel(c.sub, {
              cancellation_details: { comment: "Cancelada por falta de pago tras 14 dias de reintentos" },
            });
          }
        }
        // El webhook de Stripe pondra la cuenta en "cancelada" (y empieza el plazo de 90 dias).
        canceladas++;
      }
      await enviarAvisoImpago(c.id, nivel, c.desde);
      avisos++;
    } catch (err) {
      console.warn("[impagos]", c.id, err instanceof Error ? err.message : err);
    }
  }
  return { avisos, canceladas };
}
