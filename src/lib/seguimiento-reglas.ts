/**
 * Seguimiento del enlace de agenda (sin dependencias: se prueba en tests/).
 *
 * Cada contacto tiene un codigo corto (`ref`). Cuando sale un mensaje con el enlace de
 * agenda, se le anade `utm_content=sv_<ref>`. El calendario (Calendly, GoHighLevel) guarda
 * ese parametro con la reserva y lo devuelve en su aviso: asi la cita se une a SU
 * conversacion aunque deje otro nombre, otro correo u otro telefono. Con la cita llegan el
 * correo y el telefono, que luego sirven para reconocer sus pagos (Hotmart, Stripe...).
 */

const ALFABETO = "abcdefghjkmnpqrstuvwxyz23456789";

/** Codigo de 8 caracteres sin letras ambiguas (ni 0/o ni 1/l/i). */
export function generarRef(aleatorio: () => number = Math.random): string {
  let r = "";
  for (let i = 0; i < 8; i++) r += ALFABETO[Math.floor(aleatorio() * ALFABETO.length) % ALFABETO.length];
  return r;
}

const PATRON_REF = /\bsv[_-]([a-hj-np-z2-9]{8})\b/i;

/** Calendarios conocidos: aunque el enlace no este en el cerebro, se marca igual. */
const CALENDARIOS = [
  /(^|\.)calendly\.com$/i,
  /(^|\.)cal\.com$/i,
  /(^|\.)leadconnectorhq\.com$/i,
  /(^|\.)msgsndr\.com$/i,
  /(^|\.)gohighlevel\.com$/i,
  /(^|\.)tidycal\.com$/i,
  /(^|\.)zcal\.co$/i,
];

function urlValida(s: string): URL | null {
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? u : null;
  } catch {
    return null;
  }
}

/** Mismo sitio y misma ruta (sin parametros ni barra final). */
function mismaPagina(a: URL, b: URL): boolean {
  const ruta = (u: URL) => u.pathname.replace(/\/+$/, "").toLowerCase();
  return a.host.toLowerCase().replace(/^www\./, "") === b.host.toLowerCase().replace(/^www\./, "") && ruta(a) === ruta(b);
}

/** ¿Es un enlace de agenda? Los del cerebro de la cuenta, mas los calendarios conocidos. */
export function esEnlaceAgenda(url: string, enlacesCuenta: string[]): boolean {
  const u = urlValida(url);
  if (!u) return false;
  for (const e of enlacesCuenta) {
    const c = urlValida(e.trim());
    if (c && mismaPagina(u, c)) return true;
  }
  const host = u.hostname;
  if (/(^|\.)leadconnectorhq\.com$|(^|\.)msgsndr\.com$/i.test(host)) return /\/widget\/booking|\/widget\/bookings|\/booking/i.test(u.pathname);
  return CALENDARIOS.some((re) => re.test(host));
}

/** Anade (o sustituye) utm_content=sv_<ref> en una URL. */
export function conRef(url: string, ref: string): string {
  const u = urlValida(url);
  if (!u) return url;
  u.searchParams.set("utm_content", `sv_${ref}`);
  return u.toString();
}

const URL_EN_TEXTO = /https?:\/\/[^\s<>"')\]]+/gi;

/**
 * Marca los enlaces de agenda de un mensaje con el codigo del contacto. Devuelve el texto
 * nuevo y si habia algun enlace de agenda (para apuntar «enlace enviado»).
 */
export function marcarEnlacesAgenda(
  texto: string,
  ref: string,
  enlacesCuenta: string[]
): { texto: string; habiaEnlace: boolean } {
  let habiaEnlace = false;
  const nuevo = texto.replace(URL_EN_TEXTO, (encontrada) => {
    // Puntuacion pegada al final de la frase ("...reserva aqui: https://x.com/a.") no es de la URL.
    const sobrante = /[.,;:!?]+$/.exec(encontrada)?.[0] ?? "";
    const url = sobrante ? encontrada.slice(0, -sobrante.length) : encontrada;
    if (!esEnlaceAgenda(url, enlacesCuenta)) return encontrada;
    habiaEnlace = true;
    return conRef(url, ref) + sobrante;
  });
  return { texto: nuevo, habiaEnlace };
}

/**
 * Busca un codigo sv_<ref> en cualquier parte del aviso del calendario (parametros UTM,
 * campos personalizados, URL de la pagina de reserva, descripcion del evento...).
 */
export function buscarRef(valor: unknown, profundidad = 0): string {
  if (profundidad > 6 || valor === null || valor === undefined) return "";
  if (typeof valor === "string") {
    const m = PATRON_REF.exec(valor);
    return m ? m[1].toLowerCase() : "";
  }
  if (Array.isArray(valor)) {
    for (const v of valor) {
      const r = buscarRef(v, profundidad + 1);
      if (r) return r;
    }
    return "";
  }
  if (typeof valor === "object") {
    for (const v of Object.values(valor as Record<string, unknown>)) {
      const r = buscarRef(v, profundidad + 1);
      if (r) return r;
    }
  }
  return "";
}
