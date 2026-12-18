import { createHmac } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  citaDeEventoGoogle,
  crearState,
  credencialesApp,
  decisionBorradoGhl,
  firmaCalendlyValida,
  leerAvisoCalendly,
  leerState,
  urlAutorizacion,
} from "@/lib/calendarios-reglas";
import { cifrar, descifrar, firmaValida, firmar } from "@/lib/cifrado";

beforeAll(() => {
  process.env.AGENT_WORKER_SECRET = process.env.AGENT_WORKER_SECRET || "x".repeat(32);
});

describe("cifrado de tokens", () => {
  it("cifra y descifra; con datos tocados devuelve null", () => {
    const c = cifrar("token-secreto");
    expect(c.startsWith("v1.")).toBe(true);
    expect(c).not.toContain("token-secreto");
    expect(descifrar(c)).toBe("token-secreto");
    const tocado = c.slice(0, -2) + (c.endsWith("A") ? "BB" : "AA");
    expect(descifrar(tocado)).toBeNull();
    expect(descifrar(null)).toBeNull();
  });
});

describe("state del OAuth", () => {
  const base = { t: "cuenta", u: "persona", p: "calendly" as const, n: "nonce" };
  it("vale firmado y dentro de plazo", () => {
    const s = crearState({ ...base, e: Date.now() + 60_000 }, firmar);
    expect(leerState(s, firmaValida)?.t).toBe("cuenta");
  });
  it("caducado o manipulado no vale", () => {
    expect(leerState(crearState({ ...base, e: Date.now() - 1 }, firmar), firmaValida)).toBeNull();
    const s = crearState({ ...base, e: Date.now() + 60_000 }, firmar);
    const [cuerpo, firma] = s.split(".");
    const otro = Buffer.from(JSON.stringify({ ...base, t: "otra", e: Date.now() + 60_000 })).toString("base64url");
    expect(leerState(`${otro}.${firma}`, firmaValida)).toBeNull();
    expect(leerState(`${cuerpo}.x${firma}`, firmaValida)).toBeNull();
    expect(leerState(null, firmaValida)).toBeNull();
  });
});

describe("credenciales y URL de autorizacion", () => {
  it("sin las dos variables el proveedor no esta disponible", () => {
    expect(credencialesApp("google", {})).toBeNull();
    expect(credencialesApp("ghl", { GHL_CLIENT_ID: "a" })).toBeNull();
    expect(credencialesApp("calendly", { CALENDLY_CLIENT_ID: "a", CALENDLY_CLIENT_SECRET: "b" })).toEqual({ id: "a", secreto: "b" });
  });
  it("Google pide acceso offline y solo lectura de eventos", () => {
    const u = new URL(urlAutorizacion("google", "id", "https://x/vuelta", "st"));
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("scope")).toContain("calendar.events.readonly");
    expect(u.searchParams.get("state")).toBe("st");
  });
  it("GoHighLevel elige subcuenta y pide leer citas y contactos", () => {
    const u = new URL(urlAutorizacion("ghl", "id", "https://x/vuelta", "st"));
    expect(u.pathname).toBe("/oauth/chooselocation");
    expect(u.searchParams.get("scope")).toContain("calendars/events.readonly");
    expect(u.searchParams.get("scope")).toContain("contacts.readonly");
  });
});

describe("firma de Calendly", () => {
  const clave = "clave-de-prueba";
  const cuerpo = '{"event":"invitee.created"}';
  const ahora = 1_800_000_000_000;
  const t = String(ahora / 1000);
  const v1 = createHmac("sha256", clave).update(`${t}.${cuerpo}`).digest("hex");
  it("acepta la firma correcta", () => {
    expect(firmaCalendlyValida(`t=${t},v1=${v1}`, cuerpo, clave, ahora)).toBe(true);
  });
  it("rechaza otra clave, otro cuerpo, sin cabecera o fuera de plazo", () => {
    expect(firmaCalendlyValida(`t=${t},v1=${v1}`, cuerpo, "otra", ahora)).toBe(false);
    expect(firmaCalendlyValida(`t=${t},v1=${v1}`, cuerpo + " ", clave, ahora)).toBe(false);
    expect(firmaCalendlyValida(null, cuerpo, clave, ahora)).toBe(false);
    expect(firmaCalendlyValida(`t=${t},v1=${v1}`, cuerpo, clave, ahora + 10 * 60 * 1000)).toBe(false);
  });
});

describe("aviso de Calendly", () => {
  const aviso = (event: string, extra: Record<string, unknown> = {}) => ({
    event,
    payload: {
      uri: "https://api.calendly.com/scheduled_events/EV1/invitees/INV1",
      email: "Laura@Mail.com",
      name: "Laura Pérez",
      status: "active",
      text_reminder_number: "+34 600 11 22 33",
      questions_and_answers: [{ question: "¿Tu usuario de Instagram?", answer: "https://instagram.com/laura.coach/" }],
      scheduled_event: {
        uri: "https://api.calendly.com/scheduled_events/EV1",
        name: "Llamada con Mariona",
        start_time: "2026-12-16T10:00:00.000000Z",
        end_time: "2026-12-16T10:30:00.000000Z",
      },
      ...extra,
    },
  });
  it("lee una reserva", () => {
    const c = leerAvisoCalendly(aviso("invitee.created"));
    expect(c).toMatchObject({
      externalId: "INV1",
      estado: "confirmada",
      email: "laura@mail.com",
      nombre: "Laura Pérez",
      telefono: "+34 600 11 22 33",
      instagram: "laura.coach",
      calendario: "Llamada con Mariona",
    });
    expect(c?.inicio.toISOString()).toBe("2026-12-16T10:00:00.000Z");
  });
  it("una cancelacion sale como cancelada y otros eventos se ignoran", () => {
    expect(leerAvisoCalendly(aviso("invitee.canceled", { status: "canceled" }))?.estado).toBe("cancelada");
    expect(leerAvisoCalendly(aviso("routing_form_submission.created"))).toBeNull();
    expect(leerAvisoCalendly({})).toBeNull();
  });
});

describe("eventos de Google Calendar", () => {
  const evento = (extra: Record<string, unknown> = {}) => ({
    id: "g1",
    status: "confirmed",
    summary: "Llamada de valoración",
    start: { dateTime: "2026-12-16T10:00:00+01:00" },
    end: { dateTime: "2026-12-16T10:30:00+01:00" },
    attendees: [
      { email: "mariona@socialseogrowth.com", self: true, responseStatus: "accepted" },
      { email: "Laura@Mail.com", displayName: "Laura", responseStatus: "accepted" },
    ],
    ...extra,
  });
  it("una reunion con un invitado es una cita", () => {
    expect(citaDeEventoGoogle(evento())).toMatchObject({ externalId: "g1", estado: "confirmada", email: "laura@mail.com", nombre: "Laura" });
  });
  it("sin invitados, de dia entero o con sala no es una cita", () => {
    expect(citaDeEventoGoogle(evento({ attendees: [] }))).toBeNull();
    expect(citaDeEventoGoogle(evento({ start: { date: "2026-12-16" }, end: { date: "2026-12-17" } }))).toBeNull();
    expect(citaDeEventoGoogle(evento({ attendees: [{ email: "sala@x.com", resource: true }] }))).toBeNull();
  });
  it("cancelada o rechazada por el invitado sale como cancelada", () => {
    expect(citaDeEventoGoogle({ id: "g1", status: "cancelled" })?.estado).toBe("cancelada");
    const rechazada = evento({ attendees: [{ email: "yo@x.com", self: true }, { email: "l@x.com", responseStatus: "declined" }] });
    expect(citaDeEventoGoogle(rechazada)?.estado).toBe("cancelada");
  });
});

describe("aviso de borrado de GoHighLevel (sin firma)", () => {
  it("no cancela si la cita sigue viva en GHL", () => {
    expect(decisionBorradoGhl(200, { appointment: { id: "a", appointmentStatus: "confirmed" } })).toBe("ignorar");
  });
  it("cancela si GHL ya no la tiene o figura cancelada", () => {
    expect(decisionBorradoGhl(404, {})).toBe("cancelar");
    expect(decisionBorradoGhl(400, {})).toBe("cancelar");
    expect(decisionBorradoGhl(200, { appointment: { appointmentStatus: "cancelled" } })).toBe("cancelar");
  });
  it("reintenta si GHL no puede contestar", () => {
    for (const st of [401, 403, 429, 500, 503]) expect(decisionBorradoGhl(st, {})).toBe("reintentar");
  });
});
