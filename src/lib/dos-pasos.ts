import "server-only";
import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { modoLocal } from "@/lib/modo-local";
import { COOKIE_DISPOSITIVO } from "@/lib/dispositivo";
import { dispositivoDeConfianza } from "@/lib/dispositivos";

/**
 * Verificacion en dos pasos (codigo de una app como Google Authenticator), con el MFA de
 * Supabase Auth. Quien la activa tiene que poner el codigo cada vez que inicia sesion
 * (lo exige el middleware). Para las administradoras de la plataforma es obligatoria:
 * sin ella no abren el panel ni miran cuentas ajenas.
 */
export interface EstadoDosPasos {
  activada: boolean;
  /** La sesion actual ya paso el codigo (o no hace falta). */
  sesionVerificada: boolean;
}

export async function estadoDosPasos(): Promise<EstadoDosPasos> {
  if (modoLocal()) return { activada: true, sesionVerificada: true };
  try {
    const supabase = await createClient();
    const [{ data: nivel }, { data: factores }, { data: sesion }] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
      supabase.auth.getUser(),
    ]);
    const activada = (factores?.totp ?? []).some((f) => f.status === "verified");
    if (!activada || nivel?.currentLevel === "aal2") return { activada, sesionVerificada: true };
    // Dispositivo de confianza: ya puso el codigo aqui en los ultimos 30 dias.
    const valor = (await cookies()).get(COOKIE_DISPOSITIVO)?.value;
    const confianza = sesion?.user ? await dispositivoDeConfianza(valor, sesion.user.id) : false;
    return { activada, sesionVerificada: confianza };
  } catch {
    return { activada: false, sesionVerificada: false };
  }
}

/** Administradora de la plataforma con la verificacion activada y pasada en esta sesion. */
export async function administradoraVerificada(): Promise<boolean> {
  const e = await estadoDosPasos();
  return e.activada && e.sesionVerificada;
}
