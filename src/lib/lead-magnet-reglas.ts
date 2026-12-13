/**
 * Reglas puras de las campanas de lead magnet (sin base ni red): las usan el servidor,
 * la pantalla y los tests. Ver specs/goodwood/lead-magnets.md.
 */
import { coincide, leerPalabras } from "@/lib/comentarios-reglas";

export const DATOS_POSIBLES = ["nombre", "email", "telefono"] as const;
export type DatoLead = (typeof DATOS_POSIBLES)[number];
export const ETIQUETA_DATO: Record<DatoLead, string> = { nombre: "Nombre", email: "Email", telefono: "Teléfono" };

export interface CampanaEntrada {
  nombre: string;
  activa: boolean;
  palabras: string;
  descripcion: string | null;
  recursoTipo: "archivo" | "enlace";
  recursoUrl: string | null;
  archivoKey: string | null;
  archivoNombre: string | null;
  archivoMime: string | null;
  pedirDatos: DatoLead[];
  preguntaExtra: string | null;
  mensaje: string;
  despues: "setting" | "solo_entregar";
  etapaId: string | null;
}

const texto = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");

/** Valida lo que llega de la pantalla. Devuelve la campana limpia o el primer error. */
export function validarCampana(x: unknown): { ok: true; campana: CampanaEntrada } | { ok: false; error: string } {
  const b = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const nombre = texto(b.nombre, 80);
  if (!nombre) return { ok: false, error: "Ponle un nombre a la campaña" };
  const palabras = texto(b.palabras, 300)
    .split(/[,\n]/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 20);
  if (leerPalabras(palabras.join(",")).length === 0) return { ok: false, error: "Pon al menos una palabra clave" };
  const recursoTipo = b.recursoTipo === "archivo" ? "archivo" : "enlace";
  const recursoUrl = texto(b.recursoUrl, 1000) || null;
  const archivoKey = texto(b.archivoKey, 400) || null;
  if (recursoTipo === "enlace") {
    if (!recursoUrl || !/^https:\/\/[^\s]+\.[^\s]+/i.test(recursoUrl)) {
      return { ok: false, error: "Pega el enlace del documento (tiene que empezar por https://)" };
    }
  } else if (!archivoKey) {
    return { ok: false, error: "Sube el documento" };
  }
  const pedirDatos = Array.isArray(b.pedirDatos)
    ? DATOS_POSIBLES.filter((d) => (b.pedirDatos as unknown[]).includes(d))
    : [];
  const preguntaExtra = texto(b.preguntaExtra, 200) || null;
  const mensaje = texto(b.mensaje, 900);
  if (!mensaje) return { ok: false, error: "Escribe el primer mensaje" };
  const pide = pedirDatos.length > 0 || Boolean(preguntaExtra);
  if (pide && mensaje.includes("{enlace}")) {
    return { ok: false, error: "Si pides datos antes, el primer mensaje no lleva el enlace: la IA lo manda cuando te los den" };
  }
  if (!/\?\s*[\p{Emoji}\s]*$/u.test(mensaje)) {
    return { ok: false, error: "Termina el primer mensaje con una pregunta: si no contestan, Meta no deja seguir la conversación" };
  }
  return {
    ok: true,
    campana: {
      nombre,
      activa: b.activa !== false,
      palabras: palabras.join(", "),
      descripcion: texto(b.descripcion, 600) || null,
      recursoTipo,
      recursoUrl: recursoTipo === "enlace" ? recursoUrl : null,
      archivoKey: recursoTipo === "archivo" ? archivoKey : null,
      archivoNombre: recursoTipo === "archivo" ? texto(b.archivoNombre, 200) || null : null,
      archivoMime: recursoTipo === "archivo" ? texto(b.archivoMime, 100) || null : null,
      pedirDatos,
      preguntaExtra,
      mensaje,
      despues: b.despues === "solo_entregar" ? "solo_entregar" : "setting",
      etapaId: texto(b.etapaId, 100) || null,
    },
  };
}

/** Palabras que ya usa otra campana activa (una palabra = una campana). */
export function palabrasRepetidas(palabras: string, otras: Array<{ palabras: string }>): string[] {
  const mias = leerPalabras(palabras);
  const usadas = new Set(otras.flatMap((o) => leerPalabras(o.palabras)));
  return mias.filter((p) => usadas.has(p));
}

/** Primera campana activa cuya palabra aparece en el comentario. */
export function campanaParaComentario<T extends { activa: boolean; palabras: string }>(comentario: string, campanas: T[]): T | null {
  return campanas.find((c) => c.activa && leerPalabras(c.palabras).length > 0 && coincide(comentario, leerPalabras(c.palabras))) ?? null;
}

/** Primer mensaje con el nombre y el enlace puestos. Si no pide datos y no lleva {enlace}, el enlace va al final. */
export function renderMensaje(plantilla: string, nombre: string | null | undefined, enlace: string, pideDatos: boolean): string {
  const primerNombre = (nombre ?? "").trim().split(/\s+/)[0] ?? "";
  let m = plantilla.replace(/\{nombre\}/g, primerNombre ? ` ${primerNombre}` : "").replace(/\s+([!?,.])/g, "$1");
  if (!pideDatos) m = m.includes("{enlace}") ? m.replace(/\{enlace\}/g, enlace) : `${m}\n\n${enlace}`;
  return m.slice(0, 1000);
}

const ALFABETO = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Codigo corto y no adivinable para el enlace de descarga. */
export function codigoEnlace(bytes: Uint8Array = crypto.getRandomValues(new Uint8Array(10))): string {
  return Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join("");
}

/** Datos que aun faltan del contacto para poder entregar. */
export function datosQueFaltan(
  pedir: string[],
  contacto: { name?: string | null; email?: string | null; phone?: string | null },
  nombreEsPlaceholder: boolean
): DatoLead[] {
  const faltan: DatoLead[] = [];
  for (const d of pedir) {
    if (d === "email" && !(contacto.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contacto.email))) faltan.push("email");
    if (d === "telefono" && !(contacto.phone && contacto.phone.replace(/\D/g, "").length >= 7)) faltan.push("telefono");
    if (d === "nombre" && (!contacto.name?.trim() || nombreEsPlaceholder)) faltan.push("nombre");
  }
  return faltan;
}

/** Bloque del prompt para la IA cuando la persona viene de una campana. */
export function bloqueParaIA(input: {
  campana: { nombre: string; descripcion: string | null; pedirDatos: string[]; preguntaExtra: string | null; despues: string };
  comentario: string | null;
  primerMensaje: string;
  entregado: boolean;
  faltan: DatoLead[];
}): string {
  const c = input.campana;
  const lineas = [
    "",
    "",
    "# LEAD MAGNET",
    `Esta persona comento${input.comentario ? ` «${input.comentario.slice(0, 120)}»` : ""} en una publicacion para recibir «${c.nombre}».`,
  ];
  if (c.descripcion) lineas.push(`De que va y para quien es: ${c.descripcion}`);
  lineas.push(`Por privado ya se le envio este primer mensaje: «${input.primerMensaje.slice(0, 600)}»`);
  if (input.entregado) {
    lineas.push("El documento YA se le entrego. No lo vuelvas a mandar salvo que lo pida (entonces usa entregar_lead_magnet).");
  } else {
    const pedir = [...input.faltan.map((d) => ETIQUETA_DATO[d].toLowerCase()), ...(c.preguntaExtra ? [c.preguntaExtra] : [])];
    if (pedir.length) {
      lineas.push(
        `Antes de entregarlo necesitas: ${pedir.join(", ")}. Pidelo de uno en uno y con naturalidad, sin formularios. ` +
          "Guarda cada dato con actualizar_contacto (la respuesta a la pregunta propia, en notas). " +
          "Si un email o telefono no parece valido, pidelo otra vez con amabilidad."
      );
    }
    lineas.push(
      "Cuando tengas lo necesario, llama a entregar_lead_magnet y manda el enlace que te devuelve TAL CUAL en tu mensaje. " +
        "Nunca inventes un enlace ni lo escribas tu."
    );
  }
  lineas.push(
    c.despues === "solo_entregar"
      ? "Despues de entregarlo: contesta lo que pregunte con amabilidad, pero NO propongas llamadas ni intentes agendar."
      : "Despues de entregarlo, sigue con tu estrategia de setting: conecta con lo que le interesa del documento y con su situacion, " +
          "cada pregunta sale de su respuesta, y cuando haya relacion propon la llamada como siempre."
  );
  return lineas.join("\n");
}

/** Primer mensaje de ejemplo si no hay IA disponible para proponerlo. */
export function mensajePorDefecto(nombreCampana: string, pideDatos: boolean): string {
  return pideDatos
    ? `Holaa{nombre}! Te paso ${nombreCampana} ahora mismo 😊 A qué email te lo envío?`
    : `Holaa{nombre}! Aquí tienes ${nombreCampana} 👉 {enlace}\n\nY cuéntame, en qué punto estás ahora mismo con esto?`;
}
