/**
 * Dispositivo de confianza (como en las demas apps): despues de verificar en un
 * dispositivo, ese navegador no vuelve a pedir el codigo durante 30 dias.
 *
 * Es una cookie httpOnly firmada con HMAC-SHA256: { u: usuario, d: dispositivo, e: caduca }.
 * Usa Web Crypto (no node:crypto) porque la lee el middleware, que puede correr en el
 * runtime de edge. La clave sale de CIFRADO_CLAVE o AGENT_WORKER_SECRET, como el resto
 * de secretos guardados (src/lib/cifrado.ts). Si cambia la clave, todos los
 * dispositivos dejan de ser de confianza y vuelven a pedir el codigo: es lo esperado.
 */

export const COOKIE_DISPOSITIVO = "sv_dispositivo";
export const DIAS_CONFIANZA = 30;

export interface Dispositivo {
  u: string;
  d: string;
  e: number;
}

const codificar = (bytes: Uint8Array) => {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const decodificarTexto = (b64: string) => {
  const normal = b64.replace(/-/g, "+").replace(/_/g, "/");
  return decodeURIComponent(
    Array.from(atob(normal), (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join("")
  );
};

async function clave(secreto?: string): Promise<CryptoKey> {
  const base = secreto ?? process.env.CIFRADO_CLAVE ?? process.env.AGENT_WORKER_SECRET;
  if (!base) throw new Error("Falta CIFRADO_CLAVE o AGENT_WORKER_SECRET");
  const material = new TextEncoder().encode(`settervia:dispositivo:v1:${base}`);
  return crypto.subtle.importKey("raw", material, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

async function firma(texto: string, secreto?: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", await clave(secreto), new TextEncoder().encode(texto));
  return codificar(new Uint8Array(sig));
}

export async function crearCookieDispositivo(datos: Dispositivo, secreto?: string): Promise<string> {
  const cuerpo = codificar(new TextEncoder().encode(JSON.stringify(datos)));
  return `${cuerpo}.${await firma(cuerpo, secreto)}`;
}

/** Devuelve el dispositivo si la cookie es valida, es de este usuario y no ha caducado. */
export async function leerCookieDispositivo(
  valor: string | undefined | null,
  userId: string,
  ahora = Date.now(),
  secreto?: string
): Promise<Dispositivo | null> {
  if (!valor || !userId) return null;
  const [cuerpo, recibida] = valor.split(".");
  if (!cuerpo || !recibida) return null;
  let esperada: string;
  try {
    esperada = await firma(cuerpo, secreto);
  } catch {
    return null;
  }
  // Comparacion de tiempo constante.
  if (esperada.length !== recibida.length) return null;
  let diferencia = 0;
  for (let i = 0; i < esperada.length; i++) diferencia |= esperada.charCodeAt(i) ^ recibida.charCodeAt(i);
  if (diferencia !== 0) return null;
  try {
    const d = JSON.parse(decodificarTexto(cuerpo)) as Dispositivo;
    if (d.u !== userId || typeof d.e !== "number" || d.e < ahora || typeof d.d !== "string") return null;
    return d;
  } catch {
    return null;
  }
}

export function nuevoDispositivo(userId: string, ahora = Date.now()): Dispositivo {
  return { u: userId, d: crypto.randomUUID(), e: ahora + DIAS_CONFIANZA * 24 * 3600 * 1000 };
}

/**
 * Adonde mandar a verificar una sesion que no ha puesto el codigo (nivel aal1) cuando
 * se exige codigo (tiene app de verificacion o hay correo de la plataforma) y su
 * dispositivo ya no es de confianza (cookie invalida, o se quito desde Seguridad).
 * null = no hace falta nada. Es la misma regla que aplica el middleware, pero aqui
 * `dispositivoValido` ya incluye que la fila siga en la base.
 */
export function destinoVerificacion(o: {
  nivelActual?: string | null;
  nivelSiguiente?: string | null;
  correoPlataforma: boolean;
  dispositivoValido: boolean;
}): "/auth/verificar" | "/auth/nuevo-dispositivo" | null {
  if (o.nivelActual === "aal2") return null;
  const tieneApp = o.nivelSiguiente === "aal2";
  if (!tieneApp && !o.correoPlataforma) return null;
  if (o.dispositivoValido) return null;
  return tieneApp ? "/auth/verificar" : "/auth/nuevo-dispositivo";
}
