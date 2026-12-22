import "server-only";
import { tituloAvisoAgenda } from "@/lib/citas-ghl";
import { randomBytes } from "node:crypto";
import { db } from "@/db";
import { activities, citas, contacts, deals, pipelineStages, pipelines, tenants } from "@/db/schema";
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { setDealStage } from "@/lib/deals/stage";
import { emitContactCreated } from "@/lib/contacts/events";
import { getConfig } from "@/lib/config";
import type { CitaGhl } from "@/lib/citas-ghl";
import { citasVisibles, type TeamMember } from "@/lib/team";
import { completarDatosContacto, contactoPorRef } from "@/lib/contacto-ref";
export { leerCitaGhl } from "@/lib/citas-ghl";

/**
 * Calendario de citas de cada cuenta. Las citas llegan solas desde GoHighLevel (un
 * workflow «cita reservada» → webhook con el secreto de la cuenta) o se apuntan a mano.
 * Al llegar una cita, el contacto pasa a la etapa «agendado» del pipeline.
 */

export const ETAPA_AGENDADO = "agendado";

export function nuevoSecreto(): string {
  return randomBytes(24).toString("base64url");
}

export async function secretoGhl(tenantId: string, rotar = false): Promise<string> {
  const [t] = await db
    .select({ secreto: tenants.ghlWebhookSecreto })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (t?.secreto && !rotar) return t.secreto;
  const secreto = nuevoSecreto();
  await db.update(tenants).set({ ghlWebhookSecreto: secreto, updatedAt: new Date() }).where(eq(tenants.id, tenantId));
  return secreto;
}

export async function cuentaDeSecretoGhl(secreto: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(secreto)) return null;
  const [t] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.ghlWebhookSecreto, secreto))
    .limit(1);
  return t?.id ?? null;
}

/** Citas visibles para el miembro (el asesor, solo las de sus contactos) entre dos fechas. */
export async function citasEntre(member: TeamMember, desde: Date, hasta: Date) {
  return db
    .select({
      id: citas.id,
      titulo: citas.titulo,
      inicio: citas.inicio,
      fin: citas.fin,
      estado: citas.estado,
      origen: citas.origen,
      calendario: citas.calendario,
      notas: citas.notas,
      contactId: citas.contactId,
      contacto: contacts.name,
    })
    .from(citas)
    .leftJoin(contacts, eq(citas.contactId, contacts.id))
    .where(and(citasVisibles(member), gte(citas.inicio, desde), lt(citas.inicio, hasta)))
    .orderBy(citas.inicio);
}

/** Mueve el contacto a una etapa del pipeline por clave (crea la operación si no tiene). */
export async function moverContactoAEtapa(tenantId: string, contactId: string, clave: string, motivo: string) {
  const [pipeline] = await db
    .select()
    .from(pipelines)
    .where(and(eq(pipelines.tenantId, tenantId), eq(pipelines.isDefault, true)))
    .limit(1);
  if (!pipeline) return;
  const [etapa] = await db
    .select()
    .from(pipelineStages)
    .where(and(eq(pipelineStages.pipelineId, pipeline.id), eq(pipelineStages.key, clave)))
    .limit(1);
  if (!etapa) return;
  const [abierta] = await db
    .select({ id: deals.id, stageId: deals.stageId })
    .from(deals)
    .innerJoin(pipelineStages, eq(deals.stageId, pipelineStages.id))
    .where(and(eq(deals.contactId, contactId), eq(deals.tenantId, tenantId), eq(pipelineStages.pipelineId, pipeline.id)))
    .orderBy(desc(deals.updatedAt))
    .limit(1);
  if (abierta) {
    if (abierta.stageId !== etapa.id) await setDealStage({ tenantId, dealId: abierta.id, stageId: etapa.id });
  } else {
    const [c] = await db.select({ name: contacts.name }).from(contacts).where(eq(contacts.id, contactId)).limit(1);
    const [nueva] = await db
      .insert(deals)
      .values({ title: c?.name ?? "Operacion", stageId: etapa.id, contactId, tenantId })
      .returning({ id: deals.id });
    await setDealStage({ tenantId, dealId: nueva.id, stageId: etapa.id, justCreated: true });
  }
  await db.insert(activities).values({ type: "note", description: motivo, contactId, tenantId });
}

// ---------------------------------------------------------------------------
// GoHighLevel
// ---------------------------------------------------------------------------

const soloDigitos = (s: string) => s.replace(/\D/g, "");

type OrigenCita = "ghl" | "calendly" | "google";
const NOMBRE_ORIGEN: Record<OrigenCita, string> = { ghl: "GoHighLevel", calendly: "Calendly", google: "Google Calendar" };

async function buscarContacto(tenantId: string, c: CitaGhl, origen: OrigenCita): Promise<string | null> {
  // Una cita ya conocida (reprogramada o cancelada) se queda con su contacto.
  const [previa] = await db.select({ contactId: citas.contactId }).from(citas)
    .where(and(eq(citas.tenantId, tenantId), eq(citas.origen, origen), eq(citas.externalId, c.externalId))).limit(1);
  if (previa?.contactId) return previa.contactId;
  // Codigo del enlace de agenda (utm_content=sv_<ref>): es el mas fiable, porque al
  // reservar la persona puede dejar otro nombre, correo o telefono.
  if (c.ref) {
    const id = await contactoPorRef(tenantId, c.ref);
    if (id) return id;
  }
  if (c.ghlContactId) {
    const [x] = await db.select({ id: contacts.id }).from(contacts)
      .where(and(eq(contacts.tenantId, tenantId), sql`${contacts.customFields}->>'ghl_contact_id' = ${c.ghlContactId}`)).limit(1);
    if (x) return x.id;
  }
  if (c.email) {
    const [x] = await db.select({ id: contacts.id }).from(contacts)
      .where(and(eq(contacts.tenantId, tenantId), sql`lower(${contacts.email}) = ${c.email}`)).limit(1);
    if (x) return x.id;
  }
  const tel = soloDigitos(c.telefono);
  if (tel.length >= 7) {
    const [x] = await db.select({ id: contacts.id }).from(contacts)
      .where(and(eq(contacts.tenantId, tenantId), sql`right(regexp_replace(coalesce(${contacts.phone}, ''), '\\D', '', 'g'), 9) = ${tel.slice(-9)}`))
      .limit(1);
    if (x) return x.id;
  }
  if (c.instagram) {
    const [x] = await db.select({ id: contacts.id }).from(contacts)
      .where(and(eq(contacts.tenantId, tenantId), sql`lower(${contacts.customFields}->>'instagram') = ${c.instagram.toLowerCase()}`))
      .limit(1);
    if (x) return x.id;
  }
  return null;
}

/** Guarda (o actualiza) la cita que llega de GoHighLevel y mueve el contacto a «Agendado». */
export async function registrarCitaGhl(tenantId: string, c: CitaGhl): Promise<{ citaId: string; contactId: string }> {
  const r = await registrarCita(tenantId, c, "ghl");
  if (!r) throw new Error("Cita cancelada que no conociamos");
  return r;
}

/**
 * Guarda (o actualiza) una cita de un calendario conectado (GoHighLevel, Calendly o
 * Google) y mueve el contacto a «Agendado». Una cancelacion de una cita que no
 * conociamos no crea nada (devuelve null).
 */
export async function registrarCita(
  tenantId: string,
  c: CitaGhl,
  origen: OrigenCita
): Promise<{ citaId: string; contactId: string } | null> {
  if (c.estado === "cancelada") {
    const [conocida] = await db.select({ id: citas.id, contactId: citas.contactId }).from(citas)
      .where(and(eq(citas.tenantId, tenantId), eq(citas.origen, origen), eq(citas.externalId, c.externalId))).limit(1);
    if (!conocida) return null;
    await db.update(citas).set({ estado: "cancelada", updatedAt: new Date() }).where(eq(citas.id, conocida.id));
    return { citaId: conocida.id, contactId: conocida.contactId ?? "" };
  }
  let contactId = await buscarContacto(tenantId, c, origen);
  // El correo y el telefono de la reserva quedan en la ficha: con ellos se reconocen
  // despues sus pagos en Hotmart, Stripe o GoHighLevel.
  if (contactId) await completarDatosContacto(contactId, { email: c.email, telefono: c.telefono });
  if (!contactId) {
    const ahora = new Date();
    const [nuevo] = await db
      .insert(contacts)
      .values({
        tenantId,
        name: c.nombre || c.email || `Cita de ${NOMBRE_ORIGEN[origen]}`,
        email: c.email || null,
        phone: c.telefono || null,
        source: "agenda",
        score: 0,
        customFields: {
          ...(c.ghlContactId ? { ghl_contact_id: c.ghlContactId } : {}),
          ...(c.instagram ? { instagram: c.instagram } : {}),
        },
        createdAt: ahora,
        updatedAt: ahora,
      })
      .returning({ id: contacts.id, name: contacts.name });
    contactId = nuevo.id;
    await emitContactCreated(tenantId, nuevo.id, { name: nuevo.name, source: "agenda" });
  }
  const [quien] = await db.select({ name: contacts.name, campos: contacts.customFields }).from(contacts).where(eq(contacts.id, contactId)).limit(1);
  const [yaExistia] = await db.select({ id: citas.id, estado: citas.estado }).from(citas)
    .where(and(eq(citas.tenantId, tenantId), eq(citas.origen, origen), eq(citas.externalId, c.externalId))).limit(1);
  const titulo = c.titulo || `Llamada con ${quien?.name || c.nombre || "un contacto"}`;
  const [cita] = await db
    .insert(citas)
    .values({
      tenantId,
      contactId,
      titulo,
      inicio: c.inicio,
      fin: c.fin,
      origen,
      externalId: c.externalId,
      estado: c.estado,
      calendario: c.calendario || null,
      calendarioId: c.calendarioId || null,
    })
    .onConflictDoUpdate({
      target: [citas.tenantId, citas.origen, citas.externalId],
      targetWhere: sql`external_id is not null`,
      set: {
        inicio: c.inicio,
        fin: c.fin,
        estado: c.estado,
        contactId,
        ...(c.calendario ? { calendario: c.calendario } : {}),
        ...(c.calendarioId ? { calendarioId: c.calendarioId } : {}),
        updatedAt: new Date(),
      },
    })
    .returning({ id: citas.id });
  if (c.estado === "confirmada") {
    const cuando = c.inicio.toLocaleString("es-ES", { timeZone: getConfig().zonaHoraria, dateStyle: "medium", timeStyle: "short" });
    await moverContactoAEtapa(tenantId, contactId, ETAPA_AGENDADO, `Cita agendada en ${NOMBRE_ORIGEN[origen]} para el ${cuando}`);
    // Aviso de nueva agenda (solo la primera vez que llega confirmada).
    if (!yaExistia || yaExistia.estado !== "confirmada") {
      const campos = (quien?.campos ?? {}) as Record<string, unknown>;
      const usuario = c.instagram || (typeof campos.instagram === "string" ? campos.instagram : "");
      const nombre = quien?.name || c.nombre || "Un contacto";
      try {
        const { avisarEquipo } = await import("@/lib/recargas");
        await avisarEquipo(tenantId, {
          title: tituloAvisoAgenda(c.calendario),
          body: `${nombre}${usuario ? ` · @${usuario.replace(/^@/, "")}` : ""} · ${cuando}`,
          url: `/contacts/${contactId}`,
          tag: `agenda-${cita.id}`,
          kind: "agenda",
          contactId,
        });
      } catch (err) {
        console.error("[citas] aviso", err instanceof Error ? err.message : err);
      }
    }
  }
  return { citaId: cita.id, contactId };
}

