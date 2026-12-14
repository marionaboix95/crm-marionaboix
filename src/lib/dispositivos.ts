import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { codigosAcceso, dispositivosConfianza } from "@/db/schema";
import { firmar } from "@/lib/cifrado";
import { correoActivo, enviarCorreo, htmlCorreo } from "@/lib/correo";
import {
  COOKIE_DISPOSITIVO,
  DIAS_CONFIANZA,
  crearCookieDispositivo,
  destinoVerificacion,
  leerCookieDispositivo,
  nuevoDispositivo,
} from "@/lib/dispositivo";
import { opcionesDeCookie } from "@/lib/supabase/cookies";

/**
 * Dispositivos de confianza (servidor). La cookie firmada vive en src/lib/dispositivo.ts;
 * aqui se guarda cada dispositivo para poder quitarlo, y el codigo por correo para
 * entrar desde un dispositivo nuevo cuando no hay app de verificacion.
 */

export const MINUTOS_CODIGO = 10;
const INTENTOS_MAXIMOS = 5;
const ESPERA_REENVIO_MS = 60_000;

function nombreDispositivo(userAgent: string | null): string {
  const ua = userAgent ?? "";
  const sistema = /iPhone|iPad/.test(ua)
    ? "iPhone/iPad"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X/.test(ua)
        ? "Mac"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : "Dispositivo";
  const navegador = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "";
  return navegador ? `${navegador} en ${sistema}` : sistema;
}

/** Guarda este navegador como de confianza y pone la cookie en la respuesta. */
export async function confiarEnDispositivo(res: NextResponse, userId: string, userAgent: string | null): Promise<void> {
  const d = nuevoDispositivo(userId);
  await db.insert(dispositivosConfianza).values({
    id: d.d,
    userId,
    nombre: nombreDispositivo(userAgent),
    caducaEn: new Date(d.e),
  });
  res.cookies.set(COOKIE_DISPOSITIVO, await crearCookieDispositivo(d), {
    ...opcionesDeCookie(),
    maxAge: DIAS_CONFIANZA * 24 * 3600,
  });
}

/** Cookie firmada valida y dispositivo que sigue guardado (se puede quitar desde Seguridad). */
export async function dispositivoDeConfianza(valor: string | undefined, userId: string): Promise<boolean> {
  const d = await leerCookieDispositivo(valor, userId);
  if (!d) return false;
  const [fila] = await db
    .select({ id: dispositivosConfianza.id })
    .from(dispositivosConfianza)
    .where(
      and(
        eq(dispositivosConfianza.id, d.d),
        eq(dispositivosConfianza.userId, userId),
        gt(dispositivosConfianza.caducaEn, new Date())
      )
    )
    .limit(1);
  return Boolean(fila);
}

/**
 * El middleware (edge) solo puede comprobar la firma de la cookie del dispositivo, no que
 * siga guardado. Esta es la comprobacion completa, en el servidor: si la sesion entra solo
 * gracias a un dispositivo que se quito desde Seguridad, devuelve adonde mandarla a poner
 * el codigo otra vez. null = la sesion esta bien.
 */
export async function verificacionPendiente(
  supabase: { auth: { mfa: { getAuthenticatorAssuranceLevel: () => Promise<{ data: { currentLevel: string | null; nextLevel: string | null } | null }> } } },
  userId: string,
  valorCookie: string | undefined
): Promise<"/auth/verificar" | "/auth/nuevo-dispositivo" | null> {
  const { data: nivel } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const base = {
    nivelActual: nivel?.currentLevel,
    nivelSiguiente: nivel?.nextLevel,
    correoPlataforma: correoActivo(),
  };
  // Sin necesidad de codigo no se consulta la base.
  if (destinoVerificacion({ ...base, dispositivoValido: false }) === null) return null;
  return destinoVerificacion({ ...base, dispositivoValido: await dispositivoDeConfianza(valorCookie, userId) });
}

export async function tieneDispositivos(userId: string): Promise<boolean> {
  const [fila] = await db
    .select({ id: dispositivosConfianza.id })
    .from(dispositivosConfianza)
    .where(eq(dispositivosConfianza.userId, userId))
    .limit(1);
  return Boolean(fila);
}

const hashCodigo = (userId: string, codigo: string) => firmar(`codigo-acceso:${userId}:${codigo}`);

/** Manda un codigo de 6 cifras al correo. Devuelve false si se pidio otro hace menos de 1 min. */
export async function enviarCodigoCorreo(userId: string, email: string): Promise<"enviado" | "espera" | "sin_correo"> {
  if (!correoActivo()) return "sin_correo";
  const [previo] = await db.select().from(codigosAcceso).where(eq(codigosAcceso.userId, userId)).limit(1);
  if (previo && Date.now() - previo.creadoEn.getTime() < ESPERA_REENVIO_MS) return "espera";
  const bytes = crypto.getRandomValues(new Uint32Array(1));
  const codigo = String(bytes[0] % 1_000_000).padStart(6, "0");
  const fila = {
    codigoHash: hashCodigo(userId, codigo),
    caducaEn: new Date(Date.now() + MINUTOS_CODIGO * 60_000),
    intentos: 0,
    creadoEn: new Date(),
  };
  await db
    .insert(codigosAcceso)
    .values({ userId, ...fila })
    .onConflictDoUpdate({ target: codigosAcceso.userId, set: fila });
  const ok = await enviarCorreo({
    para: [email],
    asunto: `${codigo} es tu código para entrar en Settervia`,
    html: htmlCorreo({
      titulo: "Entrada desde un dispositivo nuevo",
      parrafos: [
        `Tu código es <strong style="font-size:22px;letter-spacing:4px">${codigo}</strong>`,
        `Caduca en ${MINUTOS_CODIGO} minutos. Si no has sido tú, cambia tu contraseña: alguien la conoce.`,
      ],
    }),
    texto: `Tu código para entrar en Settervia es ${codigo}. Caduca en ${MINUTOS_CODIGO} minutos. Si no has sido tú, cambia tu contraseña.`,
  });
  return ok ? "enviado" : "sin_correo";
}

export async function comprobarCodigoCorreo(userId: string, codigo: string): Promise<"ok" | "mal" | "caducado"> {
  const [fila] = await db.select().from(codigosAcceso).where(eq(codigosAcceso.userId, userId)).limit(1);
  if (!fila || fila.caducaEn.getTime() < Date.now() || fila.intentos >= INTENTOS_MAXIMOS) return "caducado";
  if (fila.codigoHash !== hashCodigo(userId, codigo)) {
    await db
      .update(codigosAcceso)
      .set({ intentos: sql`${codigosAcceso.intentos} + 1` })
      .where(eq(codigosAcceso.userId, userId));
    return "mal";
  }
  await db.delete(codigosAcceso).where(eq(codigosAcceso.userId, userId));
  return "ok";
}
