/**
 * Reglas sin base ni red de los calendarios conectados (se prueban en tests/).
 * Ver specs/goodwood/calendarios.md.
 */
import { buscarRef } from "@/lib/seguimiento-reglas";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { CitaGhl } from "@/lib/citas-ghl";

export type Proveedor = "google" | "ghl" | "calendly";
export const PROVEEDORES: Proveedor[] = ["google", "ghl", "calendly"];

/** Cita que llega de cualquier calendario conectado (misma forma que la de GoHighLevel). */
export type CitaExterna = CitaGhl;

export const NOMBRE_PROVEEDOR: Record<Proveedor, string> = {
  google: "Google Calendar",
  ghl: "GoHighLevel",
  calendly: "Calendly",
};

export function esProveedor(v: unknown): v is Proveedor {
  return typeof v === "string" && (PROVEEDORES as string[]).includes(v);
}

/** Variables de la app de cada proveedor (las pone Mariona en Vercel). */
export function credencialesApp(p: Proveedor, env: Record<string, string | undefined> = process.env) {
  const prefijo = p === "google" ? "GOOGLE" : p === "ghl" ? "GHL" : "CALENDLY";
  const id = env[`${prefijo}_CLIENT_ID`];
  const secreto = env[`${prefijo}_CLIENT_SECRET`];
  return id && secreto ? { id, secreto } : null;
}

export const SCOPES: Record<Proveedor, string> = {
  google: "openid email https://www.googleapis.com/auth/calendar.events.readonly",
  ghl: "calendars.readonly calendars/events.readonly contacts.readonly locations.readonly",
  calendly: "",
};

/** URL a la que se manda a la persona para que acepte la conexion. */
export function urlAutorizacion(p: Proveedor, clientId: string, vuelta: string, state: string): string {
  if (p === "google") {
    const q = new URLSearchParams({
      client_id: clientId,
      redirect_uri: vuelta,
      response_type: "code",
      scope: SCOPES.google,
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
  }
  if (p === "ghl") {
    const q = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: vuelta,
      scope: SCOPES.ghl,
      state,
    });
    return `https://marketplace.gohighlevel.com/oauth/chooselocation?${q}`;
  }
  const q = new URLSearchParams({ client_id: clientId, response_type: "code", redirect_uri: vuelta, state });
  return `https://auth.calendly.com/oauth/authorize?${q}`;
}

// ---------------------------------------------------------------------------
// state del OAuth: cuenta, persona, proveedor, caducidad y un nonce atado a una cookie.
// ---------------------------------------------------------------------------

export interface DatosState {
  t: string; // tenantId
  u: string; // userId
  p: Proveedor;
  n: string; // nonce (tambien va en una cookie httpOnly)
  e: number; // caduca (ms)
}

export function crearState(d: DatosState, firmar: (s: string) => string): string {
  const cuerpo = Buffer.from(JSON.stringify(d)).toString("base64url");
  return `${cuerpo}.${firmar(cuerpo)}`;
}

export function leerState(
  state: string | null,
  firmaValida: (s: string, f: string) => boolean,
  ahora = Date.now()
): DatosState | null {
  if (!state) return null;
  const [cuerpo, firma] = state.split(".");
  if (!cuerpo || !firma || !firmaValida(cuerpo, firma)) return null;
  try {
    const d = JSON.parse(Buffer.from(cuerpo, "base64url").toString("utf8")) as DatosState;
    if (!d || typeof d.t !== "string" || typeof d.u !== "string" || !esProveedor(d.p) || typeof d.n !== "string") return null;
    if (typeof d.e !== "number" || d.e < ahora) return null;
    return d;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Calendly
// ---------------------------------------------------------------------------

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const txt = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/**
 * Comprueba la cabecera `Calendly-Webhook-Signature: t=<seg>,v1=<hex>`:
 * HMAC-SHA256 con la clave de la suscripcion sobre `<t>.<cuerpo>`. Tolerancia 3 min.
 */
export function firmaCalendlyValida(cabecera: string | null, cuerpo: string, clave: string, ahoraMs = Date.now()): boolean {
  if (!cabecera || !clave) return false;
  const partes = Object.fromEntries(
    cabecera.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    })
  );
  const t = partes.t;
  const v1 = partes.v1;
  if (!t || !v1 || !/^\d+$/.test(t)) return false;
  if (Math.abs(ahoraMs - Number(t) * 1000) > 3 * 60 * 1000) return false;
  const esperada = createHmac("sha256", clave).update(`${t}.${cuerpo}`).digest("hex");
  const a = Buffer.from(esperada);
  const b = Buffer.from(v1);
  return a.length === b.length && timingSafeEqual(a, b);
}

const ultimoTramo = (uri: string) => uri.split("/").filter(Boolean).pop() ?? uri;

/** Lee un aviso `invitee.created` / `invitee.canceled` de Calendly. */
export function leerAvisoCalendly(cuerpo: unknown): CitaExterna | null {
  if (!esObj(cuerpo) || !esObj(cuerpo.payload)) return null;
  const evento = txt(cuerpo.event);
  if (evento !== "invitee.created" && evento !== "invitee.canceled") return null;
  const p = cuerpo.payload;
  const ev = esObj(p.scheduled_event) ? p.scheduled_event : {};
  const inicio = new Date(txt(ev.start_time));
  if (Number.isNaN(inicio.getTime())) return null;
  const finTxt = txt(ev.end_time);
  const fin = finTxt && !Number.isNaN(new Date(finTxt).getTime()) ? new Date(finTxt) : null;
  const preguntas = Array.isArray(p.questions_and_answers) ? p.questions_and_answers.filter(esObj) : [];
  const respuesta = (re: RegExp) => txt(preguntas.find((q) => re.test(txt(q.question)))?.answer);
  const instagram = respuesta(/instagram|\big\b/i)
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .replace(/\/.*$/, "");
  const telefono = txt(p.text_reminder_number) || respuesta(/tel[eé]fono|m[oó]vil|whatsapp|phone/i);
  const cancelada = evento === "invitee.canceled" || txt(p.status) === "canceled";
  const nombreEvento = txt(ev.name);
  return {
    externalId: ultimoTramo(txt(p.uri)) || `${ultimoTramo(txt(ev.uri))}-${txt(p.email)}`,
    inicio,
    fin,
    estado: cancelada ? "cancelada" : "confirmada",
    calendario: nombreEvento.slice(0, 120),
    calendarioId: ultimoTramo(txt(ev.event_type)).slice(0, 120),
    titulo: nombreEvento.slice(0, 200),
    nombre: (txt(p.name) || [txt(p.first_name), txt(p.last_name)].filter(Boolean).join(" ")).slice(0, 120),
    email: txt(p.email).toLowerCase().slice(0, 160),
    telefono: telefono.slice(0, 40),
    instagram: instagram.slice(0, 80),
    ghlContactId: "",
    ref: buscarRef(p.tracking) || buscarRef(p),
  };
}

// ---------------------------------------------------------------------------
// Google Calendar
// ---------------------------------------------------------------------------

/**
 * Un evento de Google cuenta como cita si tiene hora (no es de dia entero) y al menos
 * un invitado que no es el dueno del calendario. Los cancelados se devuelven como
 * «cancelada» para cerrar la cita si ya estaba.
 */
export function citaDeEventoGoogle(evento: unknown): CitaExterna | null {
  if (!esObj(evento)) return null;
  const id = txt(evento.id);
  if (!id) return null;
  const start = esObj(evento.start) ? evento.start : {};
  const end = esObj(evento.end) ? evento.end : {};
  const cancelada = txt(evento.status) === "cancelled";
  const inicioTxt = txt(start.dateTime);
  if (!inicioTxt) {
    // Cancelado en una sincronizacion incremental: Google solo manda id y estado.
    return cancelada
      ? { externalId: id, inicio: new Date(0), fin: null, estado: "cancelada", calendario: "", titulo: "", nombre: "", email: "", telefono: "", instagram: "", ghlContactId: "" }
      : null;
  }
  const inicio = new Date(inicioTxt);
  if (Number.isNaN(inicio.getTime())) return null;
  const invitados = (Array.isArray(evento.attendees) ? evento.attendees : []).filter(esObj);
  const otro = invitados.find((a) => a.self !== true && a.resource !== true && txt(a.email));
  if (!otro) return null;
  const finTxt = txt(end.dateTime);
  const rechazada = txt(otro.responseStatus) === "declined";
  const titulo = txt(evento.summary);
  return {
    externalId: id,
    inicio,
    fin: finTxt ? new Date(finTxt) : null,
    estado: cancelada || rechazada ? "cancelada" : "confirmada",
    calendario: "Google Calendar",
    titulo: titulo.slice(0, 200),
    nombre: (txt(otro.displayName) || txt(otro.email).split("@")[0]).slice(0, 120),
    email: txt(otro.email).toLowerCase().slice(0, 160),
    telefono: "",
    instagram: "",
    ghlContactId: "",
    ref: buscarRef(evento.description) || buscarRef(evento.location),
  };
}

/**
 * Aviso AppointmentDelete de GoHighLevel: el aviso no va firmado, asi que no basta el
 * cuerpo para cancelar (cualquiera con el locationId y el id de una cita podria
 * cancelarla). Se relee la cita con el token de la subcuenta y se decide:
 * - "cancelar": GHL ya no la tiene (4xx que no sea de permisos o de limite) o figura cancelada.
 * - "ignorar": la cita sigue viva en GHL; el aviso es falso o ya no aplica.
 * - "reintentar": GHL no ha podido contestar (5xx, 401, 403, 429): se responde error y reintenta.
 */
export function decisionBorradoGhl(status: number, cuerpo: Record<string, unknown>): "cancelar" | "ignorar" | "reintentar" {
  if (status >= 200 && status < 300) {
    const appt = (cuerpo.appointment ?? cuerpo.event ?? cuerpo) as Record<string, unknown>;
    const estado = String(appt?.appointmentStatus ?? appt?.status ?? appt?.appoinmentStatus ?? "").toLowerCase();
    if (appt?.deleted === true || /cancel|invalid|delet/.test(estado)) return "cancelar";
    return "ignorar";
  }
  if (status === 401 || status === 403 || status === 429 || status >= 500 || status === 0) return "reintentar";
  if (status >= 400) return "cancelar";
  return "reintentar";
}
