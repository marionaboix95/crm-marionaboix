import "server-only";
import { randomBytes } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { citas, conexionesCalendario } from "@/db/schema";
import { cifrar, descifrar } from "@/lib/cifrado";
import { leerCitaGhl, registrarCita } from "@/lib/citas";
import {
  NOMBRE_PROVEEDOR,
  PROVEEDORES,
  citaDeEventoGoogle,
  credencialesApp,
  decisionBorradoGhl,
  type Proveedor,
} from "@/lib/calendarios-reglas";

/**
 * Calendarios conectados con un clic: Google Calendar, GoHighLevel y Calendly.
 * Ver specs/goodwood/calendarios.md. Las reglas puras estan en calendarios-reglas.ts.
 */

type Conexion = typeof conexionesCalendario.$inferSelect;
type Datos = Record<string, unknown>;

const GHL_API = "https://services.leadconnectorhq.com";
const CALENDLY_API = "https://api.calendly.com";

export function urlBaseApp(): string {
  return (process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
}

/**
 * GoHighLevel no acepta direcciones de vuelta que contengan «ghl», «highlevel» ni
 * «leadconnector» (apps de marca blanca), asi que la suya usa el alias «subcuenta».
 */
export const ALIAS_URL: Partial<Record<Proveedor, string>> = { ghl: "subcuenta" };

export function urlVuelta(p: Proveedor): string {
  return `${urlBaseApp()}/api/calendarios/${ALIAS_URL[p] ?? p}/vuelta`;
}

async function pedir(url: string, init: RequestInit & { form?: Record<string, string> } = {}) {
  const { form, ...resto } = init;
  const r = await fetch(url, {
    ...resto,
    ...(form
      ? {
          method: resto.method ?? "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", ...(resto.headers ?? {}) },
          body: new URLSearchParams(form).toString(),
        }
      : {}),
    signal: AbortSignal.timeout(15_000),
  });
  const texto = await r.text();
  let json: Record<string, unknown> = {};
  try {
    json = texto ? (JSON.parse(texto) as Record<string, unknown>) : {};
  } catch {
    json = { texto: texto.slice(0, 300) };
  }
  return { ok: r.ok, status: r.status, json };
}

const s = (v: unknown) => (typeof v === "string" ? v : "");
const caducidad = (segundos: unknown) =>
  typeof segundos === "number" && segundos > 0 ? new Date(Date.now() + segundos * 1000) : null;

// ---------------------------------------------------------------------------
// Conectar: codigo → tokens → identidad → guardar → preparar avisos
// ---------------------------------------------------------------------------

interface Tokens {
  access: string;
  refresh: string | null;
  caduca: Date | null;
  cuentaExterna: string;
  nombre: string;
  datos: Datos;
}

async function intercambiar(p: Proveedor, codigo: string): Promise<Tokens> {
  const app = credencialesApp(p);
  if (!app) throw new Error(`${NOMBRE_PROVEEDOR[p]} no esta configurado`);
  const vuelta = urlVuelta(p);

  if (p === "google") {
    const t = await pedir("https://oauth2.googleapis.com/token", {
      form: { code: codigo, client_id: app.id, client_secret: app.secreto, redirect_uri: vuelta, grant_type: "authorization_code" },
    });
    if (!t.ok) throw new Error(`Google no acepto el codigo (${t.status})`);
    const access = s(t.json.access_token);
    const yo = await pedir("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${access}` } });
    const email = s(yo.json.email);
    return {
      access,
      refresh: s(t.json.refresh_token) || null,
      caduca: caducidad(t.json.expires_in),
      cuentaExterna: email || "google",
      nombre: email,
      datos: { calendarId: "primary" },
    };
  }

  if (p === "calendly") {
    const t = await pedir("https://auth.calendly.com/oauth/token", {
      form: { grant_type: "authorization_code", code: codigo, redirect_uri: vuelta, client_id: app.id, client_secret: app.secreto },
    });
    if (!t.ok) throw new Error(`Calendly no acepto el codigo (${t.status})`);
    const access = s(t.json.access_token);
    const yo = await pedir(`${CALENDLY_API}/users/me`, { headers: { Authorization: `Bearer ${access}` } });
    const recurso = (yo.json.resource ?? {}) as Datos;
    return {
      access,
      refresh: s(t.json.refresh_token) || null,
      caduca: caducidad(t.json.expires_in),
      cuentaExterna: s(t.json.owner) || s(recurso.uri),
      nombre: s(recurso.email) || s(recurso.name),
      datos: { organization: s(t.json.organization) || s(recurso.current_organization), user: s(t.json.owner) || s(recurso.uri) },
    };
  }

  // GoHighLevel: instalacion en una subcuenta (Location).
  const t = await pedir(`${GHL_API}/oauth/token`, {
    form: {
      client_id: app.id,
      client_secret: app.secreto,
      grant_type: "authorization_code",
      code: codigo,
      user_type: "Location",
      redirect_uri: vuelta,
    },
  });
  if (!t.ok) throw new Error(`GoHighLevel no acepto el codigo (${t.status})`);
  const access = s(t.json.access_token);
  const locationId = s(t.json.locationId);
  if (!locationId) throw new Error("GoHighLevel no devolvio la subcuenta: elige una subcuenta al conectar");
  const loc = await pedir(`${GHL_API}/locations/${locationId}`, {
    headers: { Authorization: `Bearer ${access}`, Version: "2021-07-28", Accept: "application/json" },
  });
  const location = (loc.json.location ?? {}) as Datos;
  return {
    access,
    refresh: s(t.json.refresh_token) || null,
    caduca: caducidad(t.json.expires_in),
    cuentaExterna: locationId,
    nombre: s(location.name) || locationId,
    datos: { companyId: s(t.json.companyId) },
  };
}

export async function completarConexion(
  tenantId: string,
  userId: string,
  p: Proveedor,
  codigo: string
): Promise<Conexion> {
  const tk = await intercambiar(p, codigo);
  // Una subcuenta de GHL o un usuario de Calendly solo puede estar en una cuenta de Settervia:
  // los avisos se reparten por esa identidad.
  if (p !== "google") {
    const [otra] = await db
      .select({ tenantId: conexionesCalendario.tenantId })
      .from(conexionesCalendario)
      .where(and(eq(conexionesCalendario.proveedor, p), eq(conexionesCalendario.cuentaExterna, tk.cuentaExterna)))
      .limit(1);
    if (otra && otra.tenantId !== tenantId) {
      throw new Error(`Ese ${NOMBRE_PROVEEDOR[p]} ya esta conectado en otra cuenta de Settervia`);
    }
  }
  const valores = {
    cuentaExterna: tk.cuentaExterna,
    nombre: tk.nombre || null,
    accessToken: cifrar(tk.access),
    refreshToken: tk.refresh ? cifrar(tk.refresh) : null,
    caducaEn: tk.caduca,
    datos: tk.datos,
    estado: "activa",
    ultimoError: null,
    conectadaPor: userId,
    updatedAt: new Date(),
  };
  const [previa] = await db
    .select()
    .from(conexionesCalendario)
    .where(and(eq(conexionesCalendario.tenantId, tenantId), eq(conexionesCalendario.proveedor, p)))
    .limit(1);
  // Al reconectar Google sin refresh_token nuevo se conserva el anterior.
  if (previa && !valores.refreshToken) valores.refreshToken = previa.refreshToken;
  const [con] = previa
    ? await db.update(conexionesCalendario).set(valores).where(eq(conexionesCalendario.id, previa.id)).returning()
    : await db.insert(conexionesCalendario).values({ tenantId, proveedor: p, ...valores }).returning();

  if (p === "calendly") await prepararAvisosCalendly(con, previa);
  if (p === "google") await sincronizarGoogle(con).catch((e) => console.error("[calendarios] primera sync", e));
  return con;
}

// ---------------------------------------------------------------------------
// Tokens: refrescar cuando caducan
// ---------------------------------------------------------------------------

async function tokenVigente(con: Conexion): Promise<string> {
  const actual = descifrar(con.accessToken);
  if (actual && (!con.caducaEn || con.caducaEn.getTime() > Date.now() + 60_000)) return actual;
  const refresh = descifrar(con.refreshToken);
  const app = credencialesApp(con.proveedor as Proveedor);
  if (!refresh || !app) throw new Error("Hay que volver a conectar el calendario");
  const p = con.proveedor as Proveedor;
  const t =
    p === "google"
      ? await pedir("https://oauth2.googleapis.com/token", {
          form: { client_id: app.id, client_secret: app.secreto, refresh_token: refresh, grant_type: "refresh_token" },
        })
      : p === "calendly"
        ? await pedir("https://auth.calendly.com/oauth/token", {
            form: { grant_type: "refresh_token", refresh_token: refresh, client_id: app.id, client_secret: app.secreto },
          })
        : await pedir(`${GHL_API}/oauth/token`, {
            form: {
              client_id: app.id,
              client_secret: app.secreto,
              grant_type: "refresh_token",
              refresh_token: refresh,
              user_type: "Location",
            },
          });
  if (!t.ok) {
    await marcarError(con.id, "La conexion ha caducado: vuelve a conectar el calendario");
    throw new Error(`No se pudo renovar el acceso (${t.status})`);
  }
  const nuevo = s(t.json.access_token);
  const nuevoRefresh = s(t.json.refresh_token);
  await db
    .update(conexionesCalendario)
    .set({
      accessToken: cifrar(nuevo),
      ...(nuevoRefresh ? { refreshToken: cifrar(nuevoRefresh) } : {}),
      caducaEn: caducidad(t.json.expires_in),
      estado: "activa",
      ultimoError: null,
      updatedAt: new Date(),
    })
    .where(eq(conexionesCalendario.id, con.id));
  return nuevo;
}

async function marcarError(id: string, mensaje: string) {
  await db
    .update(conexionesCalendario)
    .set({ estado: "error", ultimoError: mensaje.slice(0, 300), updatedAt: new Date() })
    .where(eq(conexionesCalendario.id, id));
}

// ---------------------------------------------------------------------------
// Calendly: suscripcion de webhook con clave de firma propia
// ---------------------------------------------------------------------------

function urlAvisoCalendly(con: Conexion) {
  return `${urlBaseApp()}/api/webhooks/calendly/${con.id}`;
}

async function prepararAvisosCalendly(con: Conexion, previa?: Conexion) {
  const token = await tokenVigente(con);
  const datos = (con.datos ?? {}) as Datos;
  const viejos = (previa?.datos ?? {}) as Datos;
  if (s(viejos.webhook)) await borrarSuscripcionCalendly(token, s(viejos.webhook));
  const clave = randomBytes(24).toString("base64url");
  const crear = () =>
    pedir(`${CALENDLY_API}/webhook_subscriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        url: urlAvisoCalendly(con),
        events: ["invitee.created", "invitee.canceled"],
        organization: s(datos.organization),
        user: s(datos.user),
        scope: "user",
        signing_key: clave,
      }),
    });
  let r = await crear();
  if (r.status === 409) {
    // Ya habia una suscripcion a esta misma URL: se borra y se vuelve a crear con clave nueva.
    const q = new URLSearchParams({ organization: s(datos.organization), user: s(datos.user), scope: "user" });
    const lista = await pedir(`${CALENDLY_API}/webhook_subscriptions?${q}`, { headers: { Authorization: `Bearer ${token}` } });
    const coleccion = Array.isArray(lista.json.collection) ? (lista.json.collection as Datos[]) : [];
    for (const w of coleccion.filter((w) => s(w.callback_url) === urlAvisoCalendly(con))) {
      await borrarSuscripcionCalendly(token, s(w.uri));
    }
    r = await crear();
  }
  if (!r.ok) {
    const msg = `Calendly no dejo crear el aviso de citas (${r.status})`;
    await marcarError(con.id, msg);
    throw new Error(msg);
  }
  const recurso = (r.json.resource ?? {}) as Datos;
  await db
    .update(conexionesCalendario)
    .set({ datos: { ...datos, webhook: s(recurso.uri), clave: cifrar(clave) }, updatedAt: new Date() })
    .where(eq(conexionesCalendario.id, con.id));
}

async function borrarSuscripcionCalendly(token: string, uri: string) {
  if (!uri.startsWith(CALENDLY_API)) return;
  await pedir(uri, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
}

/** Clave de firma de la suscripcion de Calendly de esta conexion (para comprobar los avisos). */
export async function conexionCalendly(id: string): Promise<{ tenantId: string; clave: string } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [con] = await db
    .select()
    .from(conexionesCalendario)
    .where(and(eq(conexionesCalendario.id, id), eq(conexionesCalendario.proveedor, "calendly")))
    .limit(1);
  const clave = descifrar(s(((con?.datos ?? {}) as Datos).clave));
  return con && clave ? { tenantId: con.tenantId, clave } : null;
}

// ---------------------------------------------------------------------------
// GoHighLevel: aviso de la app → se relee la cita con la API de esa subcuenta
// ---------------------------------------------------------------------------

export async function procesarAvisoGhl(cuerpo: unknown): Promise<{ ok: boolean; motivo?: string }> {
  const b = (cuerpo ?? {}) as Datos;
  const tipo = s(b.type);
  if (!/^Appointment(Create|Update|Delete)$/.test(tipo)) return { ok: true, motivo: "evento ignorado" };
  const locationId = s(b.locationId);
  const cita = (b.appointment ?? {}) as Datos;
  const citaId = s(cita.id);
  if (!locationId || !citaId) return { ok: false, motivo: "faltan datos" };
  const [con] = await db
    .select()
    .from(conexionesCalendario)
    .where(and(eq(conexionesCalendario.proveedor, "ghl"), eq(conexionesCalendario.cuentaExterna, locationId)))
    .limit(1);
  if (!con) return { ok: true, motivo: "subcuenta no conectada" };

  // No se fia del cuerpo: se lee la cita y el contacto con el token de esa subcuenta.
  const token = await tokenVigente(con);
  const cabeceras = { Authorization: `Bearer ${token}`, Version: "2021-04-15", Accept: "application/json" };

  if (tipo === "AppointmentDelete") {
    // El aviso no va firmado: solo se cancela si GHL confirma que la cita ya no esta viva.
    const rb = await pedir(`${GHL_API}/calendars/events/appointments/${encodeURIComponent(citaId)}`, { headers: cabeceras });
    const decision = decisionBorradoGhl(rb.status, rb.json);
    if (decision === "ignorar") return { ok: true, motivo: "la cita sigue en GoHighLevel" };
    if (decision === "reintentar") return { ok: false, motivo: `no se pudo comprobar la cita (${rb.status})` };
    await registrarCita(
      con.tenantId,
      { externalId: citaId, inicio: new Date(0), fin: null, estado: "cancelada", calendario: "", titulo: "", nombre: "", email: "", telefono: "", instagram: "", ghlContactId: "" },
      "ghl"
    );
    return { ok: true };
  }

  const rc = await pedir(`${GHL_API}/calendars/events/appointments/${encodeURIComponent(citaId)}`, { headers: cabeceras });
  if (!rc.ok) return { ok: false, motivo: `no se pudo leer la cita (${rc.status})` };
  const appt = ((rc.json.appointment ?? rc.json.event ?? rc.json) as Datos) ?? {};
  let contacto: Datos = {};
  const contactId = s(appt.contactId);
  if (contactId) {
    const rk = await pedir(`${GHL_API}/contacts/${encodeURIComponent(contactId)}`, {
      headers: { ...cabeceras, Version: "2021-07-28" },
    });
    if (rk.ok) contacto = (rk.json.contact ?? {}) as Datos;
  }
  let calendario = "";
  const calendarId = s(appt.calendarId);
  if (calendarId) {
    const rcal = await pedir(`${GHL_API}/calendars/${encodeURIComponent(calendarId)}`, { headers: cabeceras });
    if (rcal.ok) calendario = s(((rcal.json.calendar ?? {}) as Datos).name);
  }
  const leida = leerCitaGhl({
    appointment: { ...appt, appointmentId: citaId, calendarName: calendario || s(appt.title) },
    contact: { ...contacto, contactId },
  });
  if (!leida) return { ok: false, motivo: "cita sin fecha" };
  await registrarCita(con.tenantId, leida, "ghl");
  await db.update(conexionesCalendario).set({ ultimaSincronizacion: new Date() }).where(eq(conexionesCalendario.id, con.id));
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Google: lectura periodica con syncToken
// ---------------------------------------------------------------------------

export async function sincronizarGoogle(con: Conexion): Promise<number> {
  const token = await tokenVigente(con);
  const datos = (con.datos ?? {}) as Datos;
  const calendario = encodeURIComponent(s(datos.calendarId) || "primary");
  let syncToken = s(datos.syncToken);
  let pagina = "";
  let nuevas = 0;
  let siguienteSync = "";
  for (let vuelta = 0; vuelta < 20; vuelta++) {
    const q = new URLSearchParams({ maxResults: "250", singleEvents: "true", showDeleted: "true" });
    if (syncToken) q.set("syncToken", syncToken);
    else q.set("timeMin", new Date(Date.now() - 24 * 3600 * 1000).toISOString());
    if (pagina) q.set("pageToken", pagina);
    const r = await pedir(`https://www.googleapis.com/calendar/v3/calendars/${calendario}/events?${q}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (r.status === 410 && syncToken) {
      // El syncToken ha caducado: se empieza de cero.
      syncToken = "";
      pagina = "";
      continue;
    }
    if (!r.ok) {
      await marcarError(con.id, `Google no dejo leer el calendario (${r.status})`);
      throw new Error(`Google respondio ${r.status}`);
    }
    for (const evento of Array.isArray(r.json.items) ? r.json.items : []) {
      const cita = citaDeEventoGoogle(evento);
      if (!cita) continue;
      // En la primera lectura no se traen citas ya pasadas de hace mas de un dia.
      if (cita.estado !== "cancelada" && cita.inicio.getTime() < Date.now() - 24 * 3600 * 1000) continue;
      const hecho = await registrarCita(con.tenantId, cita, "google").catch((e) => {
        console.error("[calendarios] google cita", e instanceof Error ? e.message : e);
        return null;
      });
      if (hecho && cita.estado === "confirmada") nuevas++;
    }
    pagina = s(r.json.nextPageToken);
    siguienteSync = s(r.json.nextSyncToken) || siguienteSync;
    if (!pagina) break;
  }
  await db
    .update(conexionesCalendario)
    .set({
      datos: { ...datos, syncToken: siguienteSync || syncToken },
      ultimaSincronizacion: new Date(),
      estado: "activa",
      ultimoError: null,
      updatedAt: new Date(),
    })
    .where(eq(conexionesCalendario.id, con.id));
  return nuevas;
}

/** Sincroniza Google de una cuenta (al abrir el Calendario) o de todas (barrido). */
export async function sincronizarGoogleDe(tenantId?: string): Promise<number> {
  const filas = await db
    .select()
    .from(conexionesCalendario)
    .where(
      tenantId
        ? and(eq(conexionesCalendario.proveedor, "google"), eq(conexionesCalendario.tenantId, tenantId))
        : eq(conexionesCalendario.proveedor, "google")
    );
  let total = 0;
  for (const con of filas) {
    try {
      total += await sincronizarGoogle(con);
    } catch (e) {
      console.error("[calendarios] google", e instanceof Error ? e.message : e);
    }
  }
  return total;
}

// ---------------------------------------------------------------------------
// Estado y desconectar
// ---------------------------------------------------------------------------

export async function estadoCalendarios(tenantId: string) {
  const filas = await db.select().from(conexionesCalendario).where(eq(conexionesCalendario.tenantId, tenantId));
  const ultimas = await db
    .select({ origen: citas.origen, creada: citas.createdAt })
    .from(citas)
    .where(and(eq(citas.tenantId, tenantId), inArray(citas.origen, PROVEEDORES)))
    .orderBy(desc(citas.createdAt))
    .limit(50);
  return PROVEEDORES.map((p) => {
    const con = filas.find((f) => f.proveedor === p);
    return {
      proveedor: p,
      nombreProveedor: NOMBRE_PROVEEDOR[p],
      disponible: Boolean(credencialesApp(p)),
      conectado: Boolean(con),
      cuenta: con?.nombre ?? null,
      estado: con?.estado ?? null,
      error: con?.ultimoError ?? null,
      ultimaCita: ultimas.find((u) => u.origen === p)?.creada ?? null,
    };
  });
}

export async function desconectar(tenantId: string, p: Proveedor): Promise<void> {
  const [con] = await db
    .select()
    .from(conexionesCalendario)
    .where(and(eq(conexionesCalendario.tenantId, tenantId), eq(conexionesCalendario.proveedor, p)))
    .limit(1);
  if (!con) return;
  try {
    const token = await tokenVigente(con);
    if (p === "calendly") await borrarSuscripcionCalendly(token, s(((con.datos ?? {}) as Datos).webhook));
    if (p === "google") {
      await pedir(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: "POST" });
    }
  } catch {
    // Si el token ya no vale no hay nada que borrar al otro lado.
  }
  await db.delete(conexionesCalendario).where(eq(conexionesCalendario.id, con.id));
}
