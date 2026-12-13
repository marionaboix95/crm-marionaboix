import "server-only";
import type Stripe from "stripe";
import { db } from "@/db";
import { altasWeb, teamMembers, tenants } from "@/db/schema";
import { and, eq, isNull, sql } from "drizzle-orm";
import { createAdminClient } from "@/lib/supabase/admin";
import { crearCuenta } from "@/lib/cuentas";
import { validarClave } from "@/lib/clave";
import { aplicarSuscripcion, lineaMontaje, PIE_FACTURA, precioDePlan, stripe, urlApp } from "@/lib/stripe";
import { DIAS_PRUEBA, PLANES_CATALOGO } from "../../config/planes";

/**
 * Alta desde la web (como SetSmart): la persona elige plan en la web, paga en Stripe
 * (con prueba gratis) y vuelve a /bienvenida, donde crea su contrasena. En ese momento
 * se crea su usuario, su cuenta con el plan pagado y se enlaza la suscripcion.
 *
 * Si cierra la pagina sin crear la cuenta, el pago queda en `altas_web` sin usar: puede
 * volver al mismo enlace, y la administradora lo ve en su panel como alta pendiente.
 */

/** Web de venta. WEB_URL la cambia cuando haya dominio propio. */
export function urlWeb(): string {
  return (process.env.WEB_URL || "https://goodwood-setter.pages.dev").replace(/\/$/, "");
}

export function esPlanDeWeb(plan: unknown): plan is string {
  return typeof plan === "string" && PLANES_CATALOGO.some((p) => p.id === plan);
}

export async function crearCheckoutWeb(
  plan: string,
  origen: string,
  periodo: "mensual" | "anual" = "mensual",
  montaje = false
): Promise<{ url: string } | { error: string }> {
  const price = await precioDePlan(plan, periodo);
  if (!price) return { error: "Ese plan todavia no esta disponible" };
  const base = urlApp(origen);
  const web = urlWeb() || base;
  const sesion = await stripe().checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price, quantity: 1 }, ...(montaje ? [lineaMontaje()] : [])],
    allow_promotion_codes: true,
    billing_address_collection: "required",
    // Solo profesionales y empresas: numero fiscal obligatorio y factura sin IVA.
    tax_id_collection: { enabled: true, required: "if_supported" },
    automatic_tax: { enabled: process.env.STRIPE_TAX === "true" },
    subscription_data: {
      ...(DIAS_PRUEBA > 0 ? { trial_period_days: DIAS_PRUEBA } : {}),
      metadata: { origen: "web", plan, tipo: "plan", periodo },
    },
    metadata: { origen: "web", plan, tipo: "plan", periodo, montaje: montaje ? "1" : "0" },
    custom_text: {
      submit: { message: "Despues del pago creas tu contrasena y entras a tu panel." },
    },
    success_url: `${base}/bienvenida?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${web}/precios`,
  });
  if (!sesion.url) return { error: "Stripe no devolvio la pagina de pago" };
  return { url: sesion.url };
}

function idDe(x: string | { id: string } | null | undefined): string | null {
  if (!x) return null;
  return typeof x === "string" ? x : x.id;
}

/** Guarda (o actualiza) el pago de la web. Lo llaman el webhook y la pagina de bienvenida. */
export async function registrarAltaDesdeSesion(sesion: Stripe.Checkout.Session): Promise<void> {
  if (sesion.metadata?.origen !== "web") return;
  if (sesion.status !== "complete") return;
  const email = (sesion.customer_details?.email ?? "").trim().toLowerCase();
  const plan = sesion.metadata?.plan;
  if (!email || !esPlanDeWeb(plan)) return;
  const customer = idDe(sesion.customer);
  const subscription = idDe(sesion.subscription);
  await db
    .insert(altasWeb)
    .values({
      sessionId: sesion.id,
      email,
      nombre: sesion.customer_details?.name ?? null,
      plan,
      stripeCustomerId: customer,
      stripeSubscriptionId: subscription,
      montaje: sesion.metadata?.montaje === "1",
    })
    .onConflictDoUpdate({
      target: altasWeb.sessionId,
      set: { stripeCustomerId: customer, stripeSubscriptionId: subscription },
    });
  if (customer) {
    await stripe()
      .customers.update(customer, { invoice_settings: { footer: PIE_FACTURA } })
      .catch(() => {});
  }
}

export type EstadoAlta =
  | { estado: "pendiente"; email: string; nombre: string | null; plan: string }
  | { estado: "usada"; email: string }
  | { estado: "no_encontrada" };

const FORMATO_SESION = /^cs_(test|live)_[A-Za-z0-9]{10,200}$/;

export async function obtenerAlta(sessionId: string): Promise<EstadoAlta> {
  if (!FORMATO_SESION.test(sessionId)) return { estado: "no_encontrada" };
  let [fila] = await db.select().from(altasWeb).where(eq(altasWeb.sessionId, sessionId)).limit(1);
  if (!fila) {
    // El aviso de Stripe puede llegar unos segundos despues que la persona: se pregunta a Stripe.
    try {
      const sesion = await stripe().checkout.sessions.retrieve(sessionId);
      await registrarAltaDesdeSesion(sesion);
    } catch {
      return { estado: "no_encontrada" };
    }
    [fila] = await db.select().from(altasWeb).where(eq(altasWeb.sessionId, sessionId)).limit(1);
    if (!fila) return { estado: "no_encontrada" };
  }
  if (fila.usadaEn) return { estado: "usada", email: fila.email };
  return { estado: "pendiente", email: fila.email, nombre: fila.nombre, plan: fila.plan };
}

/**
 * Crea el usuario y la cuenta del pago de la web. La fila se reclama primero (usada_en)
 * para que dos envios a la vez no creen dos cuentas; si algo falla, se libera.
 */
export async function completarAlta(input: {
  sessionId: string;
  nombre: string;
  negocio: string;
  clave: string;
}): Promise<{ ok: true; email: string } | { error: string; status: number }> {
  const alta = await obtenerAlta(input.sessionId);
  if (alta.estado === "no_encontrada") return { error: "No encontramos ese pago", status: 404 };
  if (alta.estado === "usada") return { error: "Esta cuenta ya esta creada. Inicia sesion.", status: 409 };

  const nombre = input.nombre.trim().slice(0, 120);
  const negocio = input.negocio.trim().slice(0, 120);
  if (!nombre) return { error: "Falta tu nombre", status: 400 };
  if (!negocio) return { error: "Falta el nombre de tu negocio", status: 400 };
  const problema = validarClave(input.clave, alta.email);
  if (problema) return { error: problema, status: 400 };

  const [existente] = await db.execute<{ id: string }>(
    sql`select id from auth.users where lower(email) = ${alta.email} limit 1`
  );
  if (existente) {
    return {
      error: "Ese correo ya tiene cuenta. Inicia sesion y escribenos para unir el pago a tu cuenta.",
      status: 409,
    };
  }

  const reclamada = await db
    .update(altasWeb)
    .set({ usadaEn: new Date() })
    .where(and(eq(altasWeb.sessionId, input.sessionId), isNull(altasWeb.usadaEn)))
    .returning();
  const fila = reclamada[0];
  if (!fila) return { error: "Esta cuenta ya esta creada. Inicia sesion.", status: 409 };

  try {
    const { data, error } = await createAdminClient().auth.admin.createUser({
      email: fila.email,
      password: input.clave,
      email_confirm: true,
      user_metadata: { full_name: nombre },
    });
    if (error || !data.user) throw new Error(error?.message ?? "No se pudo crear el usuario");
    const userId = data.user.id;

    await db
      .insert(teamMembers)
      .values({ id: userId, email: fila.email, name: nombre, role: "admin", active: true, debeCambiarClave: false })
      .onConflictDoNothing({ target: teamMembers.id });

    const { tenantId } = await crearCuenta({ nombre: negocio, propietariaId: userId, plan: fila.plan });
    if (fila.montaje) {
      await db.update(tenants).set({ montajeEstado: "pagado", montajePagadoAt: new Date() }).where(eq(tenants.id, tenantId));
      const { avisarMontajePagado } = await import("@/lib/stripe");
      await avisarMontajePagado(tenantId);
    }
    await db
      .update(tenants)
      .set({ stripeCustomerId: fila.stripeCustomerId, updatedAt: new Date() })
      .where(eq(tenants.id, tenantId));
    await db.update(altasWeb).set({ tenantId }).where(eq(altasWeb.sessionId, fila.sessionId));

    // Enlaza la suscripcion y aplica su estado (prueba, activa...).
    if (fila.stripeSubscriptionId) {
      const s = stripe();
      const sub = await s.subscriptions.update(fila.stripeSubscriptionId, {
        metadata: { tenantId, plan: fila.plan, tipo: "plan", origen: "web" },
      });
      await aplicarSuscripcion(sub);
      if (fila.stripeCustomerId) {
        await s.customers.update(fila.stripeCustomerId, { metadata: { tenantId } }).catch(() => {});
      }
    }
    return { ok: true, email: fila.email };
  } catch (err) {
    await db.update(altasWeb).set({ usadaEn: null }).where(eq(altasWeb.sessionId, fila.sessionId));
    console.error("[alta-web]", err instanceof Error ? err.message : err);
    return { error: "No se pudo crear la cuenta. Vuelve a intentarlo en un momento.", status: 500 };
  }
}

/** Pagos de la web sin cuenta creada (para el panel de administradora). */
export async function altasPendientes() {
  return db
    .select({
      email: altasWeb.email,
      nombre: altasWeb.nombre,
      plan: altasWeb.plan,
      creadaEn: altasWeb.creadaEn,
    })
    .from(altasWeb)
    .where(isNull(altasWeb.usadaEn))
    .orderBy(altasWeb.creadaEn)
    .limit(50);
}
