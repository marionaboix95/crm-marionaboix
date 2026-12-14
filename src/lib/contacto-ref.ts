import "server-only";
import { db } from "@/db";
import { contacts } from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import { generarRef } from "@/lib/seguimiento-reglas";

/** Codigo sv_ de cada contacto (enlace de agenda) y datos que llegan con la reserva. */

/** Codigo sv_ del contacto (lo crea la primera vez). */
export async function refDeContacto(tenantId: string, contactId: string): Promise<string | null> {
  const [c] = await db.select({ ref: contacts.ref }).from(contacts)
    .where(and(eq(contacts.id, contactId), eq(contacts.tenantId, tenantId))).limit(1);
  if (!c) return null;
  if (c.ref) return c.ref;
  for (let intento = 0; intento < 4; intento++) {
    const ref = generarRef();
    try {
      const [hecho] = await db.update(contacts).set({ ref })
        .where(and(eq(contacts.id, contactId), isNull(contacts.ref))).returning({ ref: contacts.ref });
      if (hecho?.ref) return hecho.ref;
      // Otro proceso se adelanto: se usa el suyo.
      const [ya] = await db.select({ ref: contacts.ref }).from(contacts).where(eq(contacts.id, contactId)).limit(1);
      if (ya?.ref) return ya.ref;
    } catch {
      // Choque con el indice unico (otro contacto con el mismo codigo): se prueba otro.
    }
  }
  return null;
}

export async function contactoPorRef(tenantId: string, ref: string): Promise<string | null> {
  if (!/^[a-z2-9]{8}$/.test(ref)) return null;
  const [c] = await db.select({ id: contacts.id }).from(contacts)
    .where(and(eq(contacts.tenantId, tenantId), eq(contacts.ref, ref))).limit(1);
  return c?.id ?? null;
}

/**
 * Guarda en la ficha el correo y el telefono de la reserva (o del pago). Si la ficha ya
 * tiene otros, los de la reserva se guardan aparte (email_reserva / telefono_reserva):
 * suele pagar con los mismos con los que reservo, y asi tambien se le reconoce.
 */
export async function completarDatosContacto(contactId: string, datos: { email?: string; telefono?: string }) {
  const [c] = await db
    .select({ email: contacts.email, phone: contacts.phone, campos: contacts.customFields })
    .from(contacts)
    .where(eq(contacts.id, contactId))
    .limit(1);
  if (!c) return;
  const email = datos.email?.trim().toLowerCase() ?? "";
  const telefono = datos.telefono?.trim() ?? "";
  const campos = { ...((c.campos ?? {}) as Record<string, unknown>) };
  const cambios: { email?: string; phone?: string; customFields?: Record<string, unknown> } = {};
  if (email) {
    if (!c.email) cambios.email = email;
    else if (c.email.toLowerCase() !== email && campos.email_reserva !== email) campos.email_reserva = email;
  }
  const digitos = (x: string) => x.replace(/\D/g, "").slice(-9);
  if (telefono) {
    if (!c.phone) cambios.phone = telefono;
    else if (digitos(c.phone) !== digitos(telefono) && campos.telefono_reserva !== telefono) campos.telefono_reserva = telefono;
  }
  if (campos.email_reserva !== (c.campos as Record<string, unknown>)?.email_reserva || campos.telefono_reserva !== (c.campos as Record<string, unknown>)?.telefono_reserva) {
    cambios.customFields = campos;
  }
  if (Object.keys(cambios).length) await db.update(contacts).set({ ...cambios, updatedAt: new Date() }).where(eq(contacts.id, contactId));
}
