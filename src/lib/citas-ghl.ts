/** Lectura del cuerpo del webhook de citas de GoHighLevel (sin dependencias: se prueba en tests/). */
import { buscarRef } from "@/lib/seguimiento-reglas";

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const txt = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

function primero(o: Obj, claves: string[]): string {
  for (const k of claves) {
    const v = txt(o[k]);
    if (v) return v;
  }
  return "";
}

export interface CitaGhl {
  externalId: string;
  inicio: Date;
  fin: Date | null;
  estado: "confirmada" | "cancelada" | "realizada" | "no_asistio";
  calendario: string;
  /** Id del calendario en el proveedor (sirve para saber si es de setting o de closing). */
  calendarioId?: string;
  titulo: string;
  nombre: string;
  email: string;
  telefono: string;
  instagram: string;
  ghlContactId: string;
  /** Codigo sv_ del enlace de agenda, si viaja en el aviso (une la cita con su chat). */
  ref?: string;
}

/**
 * Lee el cuerpo que manda la acción «Webhook» de un workflow de GoHighLevel con el
 * disparador de citas. Tolera las dos formas habituales: datos de la cita en `calendar`
 * (o `appointment`) y datos del contacto en la raíz (o en `contact`).
 */
export function leerCitaGhl(cuerpo: unknown): CitaGhl | null {
  if (!esObj(cuerpo)) return null;
  const cal = esObj(cuerpo.calendar) ? cuerpo.calendar : esObj(cuerpo.appointment) ? cuerpo.appointment : cuerpo;
  const contacto = esObj(cuerpo.contact) ? { ...cuerpo, ...cuerpo.contact } : cuerpo;
  const inicioTxt = primero(cal, ["startTime", "start_time", "appointmentStartTime", "start"]);
  const inicio = inicioTxt ? new Date(inicioTxt) : null;
  if (!inicio || Number.isNaN(inicio.getTime())) return null;
  const finTxt = primero(cal, ["endTime", "end_time", "appointmentEndTime", "end"]);
  const fin = finTxt && !Number.isNaN(new Date(finTxt).getTime()) ? new Date(finTxt) : null;
  const estadoTxt = primero(cal, ["status", "appointmentStatus", "appoinmentStatus"]).toLowerCase();
  const estado = /cancel|invalid/.test(estadoTxt)
    ? "cancelada"
    : /no.?show/.test(estadoTxt)
      ? "no_asistio"
      : /showed|completed/.test(estadoTxt)
        ? "realizada"
        : "confirmada";
  const nombre =
    primero(contacto, ["full_name", "fullName", "name", "contact_name"]) ||
    [primero(contacto, ["first_name", "firstName"]), primero(contacto, ["last_name", "lastName"])].filter(Boolean).join(" ");
  const custom = esObj(cuerpo.customData) ? cuerpo.customData : {};
  return {
    externalId:
      primero(cal, ["appointmentId", "appointment_id", "id", "eventId"]) ||
      `${primero(contacto, ["contact_id", "contactId"])}-${inicio.toISOString()}`,
    inicio,
    fin,
    estado,
    calendario: primero(cal, ["calendarName", "title", "calendar_name", "name"]).slice(0, 120),
    calendarioId: primero(cal, ["calendarId", "calendar_id"]).slice(0, 120),
    titulo: primero(cal, ["title", "appointmentTitle"]).slice(0, 200),
    nombre: nombre.slice(0, 120),
    email: primero(contacto, ["email"]).toLowerCase().slice(0, 160),
    telefono: primero(contacto, ["phone", "phone_number"]).slice(0, 40),
    instagram: (primero(custom, ["instagram", "usuario_instagram"]) || primero(contacto, ["instagram"])).replace(/^@/, "").slice(0, 80),
    ghlContactId: primero(contacto, ["contact_id", "contactId"]),
    ref: buscarRef(cuerpo),
  };
}


/** «Nueva agenda para Mariona» si el calendario es de una persona («llamada con Mariona»); si no, «para tu equipo». */
export function tituloAvisoAgenda(calendario: string | null | undefined): string {
  const persona = /\bcon\s+([A-ZÁÉÍÓÚÑ][\wáéíóúñ]+)/u.exec(calendario ?? "")?.[1];
  return persona ? `Nueva agenda para ${persona}` : "Nueva agenda para tu equipo";
}
