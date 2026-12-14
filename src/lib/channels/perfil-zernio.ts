import "server-only";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { eq } from "drizzle-orm";
import { zernioFetch, getProfileId } from "@/lib/zernio/client";
import { resolveDefaultTenantId } from "@/lib/tenants";
import type { ZernioProfile } from "@/lib/zernio/types";

/**
 * Perfil de Zernio de cada cuenta (FR-015).
 *
 * Hay UNA cuenta de Zernio (la de la plataforma, que paga Mariona) y dentro un perfil
 * por cuenta del CRM. Cada usuario conecta su Instagram o Facebook dentro de su perfil,
 * asi sus redes nunca se mezclan con las de otro y todo lo factura la cuenta principal.
 *
 * La cuenta original usa ZERNIO_PROFILE_ID (o el perfil Default de Zernio si no hay).
 */
export async function perfilZernioDe(tenantId: string): Promise<string | null> {
  const [cuenta] = await db
    .select({ id: tenants.id, nombre: tenants.name, perfil: tenants.zernioProfileId })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!cuenta) return null;
  if (cuenta.perfil) return cuenta.perfil;
  if (tenantId === (await resolveDefaultTenantId())) return getProfileId();
  return null;
}

/** El perfil de la cuenta, creandolo en Zernio la primera vez que conecta una red. */
export async function asegurarPerfilZernio(
  tenantId: string
): Promise<{ ok: true; profileId: string | null } | { ok: false; error: string }> {
  const existente = await perfilZernioDe(tenantId);
  if (existente) return { ok: true, profileId: existente };
  // La cuenta original sin ZERNIO_PROFILE_ID tambien necesita perfil: Zernio exige
  // profileId para conectar ("profileId is required"). Usa el perfil que ya existe en
  // Zernio (el Default) en vez de crear otro: el plan gratis no deja crear mas.
  if (tenantId === (await resolveDefaultTenantId())) {
    const lista = await zernioFetch<Record<string, unknown>>("/profiles");
    if (lista.success) {
      const d = lista.data as { data?: unknown; profiles?: unknown };
      const perfiles = (Array.isArray(d.data) ? d.data : Array.isArray(d.profiles) ? d.profiles : Array.isArray(lista.data) ? lista.data : []) as (ZernioProfile & { isDefault?: boolean })[];
      const elegido = perfiles.find((p) => p.isDefault) ?? perfiles.find((p) => /default/i.test(p.name ?? "")) ?? perfiles[0];
      const id = elegido ? elegido._id ?? elegido.id ?? null : null;
      if (id) {
        await db.update(tenants).set({ zernioProfileId: id, updatedAt: new Date() }).where(eq(tenants.id, tenantId));
        return { ok: true, profileId: id };
      }
    }
  }

  const [cuenta] = await db.select({ nombre: tenants.name }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  if (!cuenta) return { ok: false, error: "Cuenta no encontrada" };

  const r = await zernioFetch<{ profile?: ZernioProfile } & ZernioProfile>("/profiles", {
    method: "POST",
    // Mismo tenant = misma clave: un reintento no crea un segundo perfil.
    headers: { "Idempotency-Key": `perfil-${tenantId}` },
    body: {
      name: `Settervia · ${cuenta.nombre}`.slice(0, 255),
      description: "Cuenta del CRM Settervia",
      externalId: tenantId,
    },
  });
  if (!r.success) return { ok: false, error: `Zernio no pudo crear el perfil: ${r.error.message}` };
  const perfil = r.data.profile ?? r.data;
  const profileId = perfil._id ?? perfil.id ?? null;
  if (!profileId) return { ok: false, error: "Zernio no devolvio el id del perfil" };

  await db
    .update(tenants)
    .set({ zernioProfileId: profileId, updatedAt: new Date() })
    .where(eq(tenants.id, tenantId));
  return { ok: true, profileId };
}

/** Cuenta del CRM duena de un perfil de Zernio (para el routing de webhooks). */
export async function cuentaDePerfil(profileId: string | null | undefined): Promise<string | null> {
  if (profileId) {
    const [fila] = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.zernioProfileId, profileId))
      .limit(1);
    if (fila) return fila.id;
  }
  // Perfil sin duena registrada: solo la cuenta original, y solo si es su perfil (o el
  // Default cuando no hay ZERNIO_PROFILE_ID).
  const propio = getProfileId();
  if (!propio || !profileId || profileId === propio) return resolveDefaultTenantId();
  return null;
}
