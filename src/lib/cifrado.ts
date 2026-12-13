import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Cifrado de secretos guardados en la base (tokens de calendarios conectados).
 *
 * AES-256-GCM. La clave sale de `CIFRADO_CLAVE` y, si no esta, se deriva de
 * `AGENT_WORKER_SECRET` (obligatoria en produccion) con una etiqueta propia, para no
 * pedir una variable mas. Si cambia la clave, lo cifrado deja de leerse y hay que volver
 * a conectar: por eso descifrar devuelve null en vez de lanzar.
 *
 * Formato: v1.<iv>.<tag>.<datos>, todo base64url.
 */
function clave(): Buffer {
  const base = process.env.CIFRADO_CLAVE || process.env.AGENT_WORKER_SECRET;
  if (!base) throw new Error("Falta CIFRADO_CLAVE o AGENT_WORKER_SECRET para cifrar");
  return createHash("sha256").update(`settervia:cifrado:v1:${base}`).digest();
}

export function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", clave(), iv);
  const datos = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), datos.toString("base64url")].join(".");
}

export function descifrar(cifrado: string | null | undefined): string | null {
  if (!cifrado) return null;
  const [v, iv, tag, datos] = cifrado.split(".");
  if (v !== "v1" || !iv || !tag || datos === undefined) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", clave(), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(datos, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Firma corta (HMAC-SHA256) con la misma clave, para el `state` del OAuth. */
export function firmar(texto: string): string {
  return createHmac("sha256", clave()).update(texto).digest("base64url");
}

export function firmaValida(texto: string, firma: string): boolean {
  const esperada = Buffer.from(firmar(texto));
  const recibida = Buffer.from(firma);
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida);
}
