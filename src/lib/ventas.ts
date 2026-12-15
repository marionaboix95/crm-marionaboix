import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "@/db";
import { activities, contacts, pipelineStages, pipelines, tenants, ventas } from "@/db/schema";
import { and, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { moverContactoAEtapa } from "@/lib/citas";
import { completarDatosContacto, contactoPorRef } from "@/lib/contacto-ref";
import { NOMBRE_FUENTE, type VentaLeida } from "@/lib/ventas-reglas";

/**
 * Ventas de los clientes de cada cuenta y a que conversacion se deben.
 *
 *   1. Al agendar, el calendario nos da correo y telefono (y el codigo sv_ del enlace).
 *   2. Hotmart, Stripe o GoHighLevel avisan de cada venta a la URL de la cuenta.
 *   3. Se busca al comprador por codigo, correo o telefono. Si no aparece, la venta queda
 *      «sin asignar» y alguien del equipo la une a su contacto con un toque.
 */

export { completarDatosContacto, contactoPorRef, refDeContacto } from "@/lib/contacto-ref";

const soloDigitos = (s: string) => s.replace(/\D/g, "");

/** Busca el contacto de una venta: codigo del enlace, correo y telefono (en ese orden). */
export async function buscarComprador(
  tenantId: string,
  v: { ref?: string; email?: string; telefono?: string }
): Promise<{ contactId: string; como: "ref" | "email" | "telefono" } | null> {
  if (v.ref) {
    const id = await contactoPorRef(tenantId, v.ref);
    if (id) return { contactId: id, como: "ref" };
  }
  if (v.email) {
    const [x] = await db.select({ id: contacts.id }).from(contacts)
      .where(and(eq(contacts.tenantId, tenantId), sql`(lower(${contacts.email}) = ${v.email.toLowerCase()} or ${contacts.customFields}->>'email_reserva' = ${v.email.toLowerCase()})`))
      .orderBy(desc(contacts.updatedAt)).limit(1);
    if (x) return { contactId: x.id, como: "email" };
  }
  const tel = soloDigitos(v.telefono ?? "");
  if (tel.length >= 7) {
    const [x] = await db.select({ id: contacts.id }).from(contacts)
      .where(and(eq(contacts.tenantId, tenantId), sql`(right(regexp_replace(coalesce(${contacts.phone}, ''), '\\D', '', 'g'), 9) = ${tel.slice(-9)} or right(regexp_replace(coalesce(${contacts.customFields}->>'telefono_reserva', ''), '\\D', '', 'g'), 9) = ${tel.slice(-9)})`))
      .orderBy(desc(contacts.updatedAt)).limit(1);
    if (x) return { contactId: x.id, como: "telefono" };
  }
  return null;
}

/** Etapa «ganada» del pipeline principal (si la cuenta tiene una). */
async function claveEtapaGanada(tenantId: string): Promise<string | null> {
  const [e] = await db
    .select({ key: pipelineStages.key })
    .from(pipelineStages)
    .innerJoin(pipelines, eq(pipelineStages.pipelineId, pipelines.id))
    .where(and(eq(pipelines.tenantId, tenantId), eq(pipelines.isDefault, true), eq(pipelineStages.isWon, true)))
    .orderBy(pipelineStages.order)
    .limit(1);
  return e?.key ?? null;
}

const euros = (centimos: number, moneda: string) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: moneda || "EUR" }).format(centimos / 100);

/** Al asignar una venta pagada: actividad, etapa ganada y aviso al equipo. */
async function alAsignar(tenantId: string, contactId: string, ventaId: string, importe: number, moneda: string, fuente: string, avisar: boolean) {
  const texto = `Venta de ${euros(importe, moneda)} (${NOMBRE_FUENTE[fuente] ?? fuente})`;
  const clave = await claveEtapaGanada(tenantId);
  if (clave) await moverContactoAEtapa(tenantId, contactId, clave, texto);
  else await db.insert(activities).values({ type: "note", description: texto, contactId, tenantId });
  if (!avisar) return;
  try {
    const [c] = await db.select({ name: contacts.name }).from(contacts).where(eq(contacts.id, contactId)).limit(1);
    const { avisarEquipo } = await import("@/lib/recargas");
    await avisarEquipo(tenantId, {
      title: "Nueva venta",
      body: `${c?.name ?? "Un contacto"} · ${euros(importe, moneda)}`,
      url: `/contacts/${contactId}`,
      tag: `venta-${ventaId}`,
      kind: "venta",
      contactId,
    });
  } catch (err) {
    console.error("[ventas] aviso", err instanceof Error ? err.message : err);
  }
}

/** Registra (o actualiza) una venta que llega de Hotmart, Stripe, GoHighLevel o un webhook. */
export async function registrarVenta(tenantId: string, fuente: string, v: VentaLeida): Promise<{ id: string; asignada: boolean }> {
  const [previa] = await db.select().from(ventas)
    .where(and(eq(ventas.tenantId, tenantId), eq(ventas.fuente, fuente), eq(ventas.externalId, v.externalId))).limit(1);

  if (previa) {
    // Reembolso (o repeticion del mismo aviso): se actualiza el estado, nada mas.
    if (previa.estado !== v.estado) {
      await db.update(ventas).set({ estado: v.estado, updatedAt: new Date() }).where(eq(ventas.id, previa.id));
      if (v.estado === "reembolsada" && previa.contactId) {
        await db.insert(activities).values({ type: "note", description: `Venta reembolsada (${euros(previa.importe, previa.moneda)})`, contactId: previa.contactId, tenantId });
      }
    }
    return { id: previa.id, asignada: Boolean(previa.contactId) };
  }

  const quien = await buscarComprador(tenantId, v);
  const [nueva] = await db
    .insert(ventas)
    .values({
      tenantId,
      contactId: quien?.contactId ?? null,
      fuente,
      externalId: v.externalId,
      importe: v.importe,
      moneda: v.moneda,
      producto: v.producto || null,
      email: v.email || null,
      telefono: v.telefono || null,
      nombre: v.nombre || null,
      estado: v.estado,
      comoSeAsigno: quien?.como ?? null,
      pagadoAt: v.fecha,
    })
    .returning({ id: ventas.id });
  if (quien && v.estado === "pagada") {
    await completarDatosContacto(quien.contactId, v);
    await alAsignar(tenantId, quien.contactId, nueva.id, v.importe, v.moneda, fuente, true);
  }
  return { id: nueva.id, asignada: Boolean(quien) };
}

/** Une una venta «sin asignar» a su contacto (o la cambia de contacto). */
export async function asignarVenta(tenantId: string, ventaId: string, contactId: string): Promise<boolean> {
  const [v] = await db.select().from(ventas).where(and(eq(ventas.id, ventaId), eq(ventas.tenantId, tenantId))).limit(1);
  const [c] = await db.select({ id: contacts.id }).from(contacts).where(and(eq(contacts.id, contactId), eq(contacts.tenantId, tenantId))).limit(1);
  if (!v || !c) return false;
  await db.update(ventas).set({ contactId, comoSeAsigno: "manual", updatedAt: new Date() }).where(eq(ventas.id, ventaId));
  if (v.estado === "pagada") {
    await completarDatosContacto(contactId, { email: v.email ?? "", telefono: v.telefono ?? "" });
    await alAsignar(tenantId, contactId, ventaId, v.importe, v.moneda, v.fuente, false);
  }
  return true;
}

/** «Marcar como pagado» desde la ficha (transferencia, Sequra, plazos...). */
export async function ventaManual(
  tenantId: string,
  datos: { contactId: string; importe: number; moneda?: string; producto?: string; fecha?: Date },
  por: string
): Promise<string | null> {
  const [c] = await db.select({ id: contacts.id }).from(contacts)
    .where(and(eq(contacts.id, datos.contactId), eq(contacts.tenantId, tenantId))).limit(1);
  if (!c) return null;
  const [nueva] = await db
    .insert(ventas)
    .values({
      tenantId,
      contactId: c.id,
      fuente: "manual",
      importe: datos.importe,
      moneda: (datos.moneda || "EUR").toUpperCase().slice(0, 3),
      producto: datos.producto?.slice(0, 200) || null,
      estado: "pagada",
      comoSeAsigno: "manual",
      pagadoAt: datos.fecha ?? new Date(),
      creadaPor: por,
    })
    .returning({ id: ventas.id });
  await alAsignar(tenantId, c.id, nueva.id, datos.importe, datos.moneda || "EUR", "manual", false);
  return nueva.id;
}

/** `ownerId`: si viene (asesor), solo las ventas unidas a contactos suyos. */
export async function listarVentas(tenantId: string, desde: Date, hasta: Date, ownerId?: string) {
  return db
    .select({
      id: ventas.id,
      contactId: ventas.contactId,
      contacto: contacts.name,
      fuente: ventas.fuente,
      importe: ventas.importe,
      moneda: ventas.moneda,
      producto: ventas.producto,
      email: ventas.email,
      telefono: ventas.telefono,
      nombre: ventas.nombre,
      estado: ventas.estado,
      comoSeAsigno: ventas.comoSeAsigno,
      pagadoAt: ventas.pagadoAt,
    })
    .from(ventas)
    .leftJoin(contacts, eq(ventas.contactId, contacts.id))
    .where(and(
      eq(ventas.tenantId, tenantId),
      gte(ventas.pagadoAt, desde),
      lt(ventas.pagadoAt, hasta),
      ownerId ? and(eq(contacts.ownerId, ownerId), eq(contacts.tenantId, tenantId)) : undefined
    ))
    .orderBy(desc(ventas.pagadoAt))
    .limit(500);
}

export async function ventasSinAsignar(tenantId: string) {
  return db
    .select({ id: ventas.id, fuente: ventas.fuente, importe: ventas.importe, moneda: ventas.moneda, producto: ventas.producto, email: ventas.email, telefono: ventas.telefono, nombre: ventas.nombre, pagadoAt: ventas.pagadoAt })
    .from(ventas)
    .where(and(eq(ventas.tenantId, tenantId), isNull(ventas.contactId), eq(ventas.estado, "pagada")))
    .orderBy(desc(ventas.pagadoAt))
    .limit(200);
}

export async function borrarVentaManual(tenantId: string, ventaId: string): Promise<boolean> {
  const r = await db.delete(ventas)
    .where(and(eq(ventas.id, ventaId), eq(ventas.tenantId, tenantId), eq(ventas.fuente, "manual"))).returning({ id: ventas.id });
  return r.length > 0;
}

// ---------------------------------------------------------------------------
// URL de avisos de ventas (una por cuenta, con secreto)
// ---------------------------------------------------------------------------

export async function secretoVentas(tenantId: string, rotar = false): Promise<string> {
  const [t] = await db.select({ s: tenants.ventasWebhookSecreto }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  if (t?.s && !rotar) return t.s;
  const secreto = randomBytes(24).toString("base64url");
  await db.update(tenants).set({ ventasWebhookSecreto: secreto, updatedAt: new Date() }).where(eq(tenants.id, tenantId));
  return secreto;
}

export async function cuentaDeSecretoVentas(secreto: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(secreto)) return null;
  const [t] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.ventasWebhookSecreto, secreto)).limit(1);
  return t?.id ?? null;
}

export async function tieneUrlVentas(tenantId: string): Promise<boolean> {
  const [t] = await db.select({ s: tenants.ventasWebhookSecreto }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  return Boolean(t?.s);
}
