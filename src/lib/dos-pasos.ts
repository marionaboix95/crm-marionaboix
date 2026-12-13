import "server-only";
import { createClient } from "@/lib/supabase/server";
import { modoLocal } from "@/lib/modo-local";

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
    const [{ data: nivel }, { data: factores }] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]);
    const activada = (factores?.totp ?? []).some((f) => f.status === "verified");
    return { activada, sesionVerificada: !activada || nivel?.currentLevel === "aal2" };
  } catch {
    return { activada: false, sesionVerificada: false };
  }
}

/** Administradora de la plataforma con la verificacion activada y pasada en esta sesion. */
export async function administradoraVerificada(): Promise<boolean> {
  const e = await estadoDosPasos();
  return e.activada && e.sesionVerificada;
}
