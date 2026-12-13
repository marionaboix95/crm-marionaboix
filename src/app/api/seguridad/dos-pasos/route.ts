import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUsuarioSesion } from "@/lib/team";
import { confiarEnDispositivo, dispositivoDeConfianza } from "@/lib/dispositivos";
import { COOKIE_DISPOSITIVO } from "@/lib/dispositivo";

export const dynamic = "force-dynamic";

/**
 * Verificacion en dos pasos desde el SERVIDOR.
 *
 * Las cookies de sesion son httpOnly (ver src/lib/supabase/cookies.ts): el cliente de
 * Supabase del navegador no las ve y cualquier llamada de MFA desde ahi sale sin sesion
 * ("invalid claim: missing sub claim"). Por eso el alta, el codigo al entrar y la baja
 * pasan por aqui, con el cliente de servidor, que lee y reescribe esas cookies (al
 * verificar, la sesion sube a aal2 y la cookie nueva sale en esta respuesta).
 *
 * Acciones: estado | empezar | confirmar | verificar | quitar | salir
 */
export async function POST(request: NextRequest) {
  const cuerpo = (await request.json().catch(() => ({}))) as {
    accion?: string;
    factorId?: string;
    codigo?: string;
    /** Recordar este dispositivo 30 dias (por defecto si). */
    recordar?: boolean;
  };
  const recordar = cuerpo.recordar !== false;
  const ua = request.headers.get("user-agent");
  const supabase = await createClient();
  const { data: sesion } = await supabase.auth.getUser();
  if (!sesion?.user) {
    return NextResponse.json({ error: "Tu sesion ha caducado. Vuelve a iniciar sesion." }, { status: 401 });
  }
  const codigo = (cuerpo.codigo ?? "").replace(/\D/g, "").slice(0, 6);

  // El middleware deja pasar esta ruta sin el codigo (si no, no se podria poner). Asi que
  // aqui: quien tiene la verificacion activada y aun no ha puesto el codigo solo puede
  // verificar o salir; nada de quitarla ni de dar de alta otra.
  if (cuerpo.accion !== "verificar" && cuerpo.accion !== "salir") {
    const { data: nivel } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (nivel?.nextLevel === "aal2" && nivel.currentLevel !== "aal2") {
      const confianza = await dispositivoDeConfianza(request.cookies.get(COOKIE_DISPOSITIVO)?.value, sesion.user.id);
      if (!confianza) return NextResponse.json({ error: "Falta el código de verificación" }, { status: 401 });
    }
  }

  switch (cuerpo.accion) {
    case "estado": {
      const { data } = await supabase.auth.mfa.listFactors();
      const activada = (data?.totp ?? []).some((f) => f.status === "verified");
      return NextResponse.json({ activada });
    }

    case "empezar": {
      // Restos de un alta a medias: se quitan para empezar limpio.
      const { data } = await supabase.auth.mfa.listFactors();
      for (const f of data?.all ?? []) {
        if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data: nuevo, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Settervia ${new Date().toISOString().slice(0, 16)}`,
        issuer: "Settervia",
      });
      if (error || !nuevo) {
        return NextResponse.json({ error: error?.message ?? "No se pudo empezar" }, { status: 400 });
      }
      return NextResponse.json({ factorId: nuevo.id, qr: nuevo.totp.qr_code, secreto: nuevo.totp.secret });
    }

    case "confirmar": {
      if (!cuerpo.factorId || codigo.length !== 6) {
        return NextResponse.json({ error: "Escribe el codigo de 6 cifras." }, { status: 400 });
      }
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: cuerpo.factorId, code: codigo });
      if (error) {
        return NextResponse.json({ error: "El código no es correcto. Prueba con el que sale ahora en la app." }, { status: 400 });
      }
      const res = NextResponse.json({ ok: true });
      // El dispositivo donde se activa queda como de confianza.
      await confiarEnDispositivo(res, sesion.user.id, ua).catch((e) => console.error("[dispositivo]", e));
      return res;
    }

    case "verificar": {
      if (codigo.length !== 6) {
        return NextResponse.json({ error: "Escribe el codigo de 6 cifras." }, { status: 400 });
      }
      const { data } = await supabase.auth.mfa.listFactors();
      const factor = (data?.totp ?? []).find((f) => f.status === "verified");
      if (!factor) {
        return NextResponse.json({ error: "No encontramos tu verificación. Vuelve a iniciar sesión." }, { status: 400 });
      }
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: codigo });
      if (error) {
        return NextResponse.json({ error: "El código no es correcto o ha caducado. Prueba con el siguiente." }, { status: 400 });
      }
      const res = NextResponse.json({ ok: true });
      if (recordar) await confiarEnDispositivo(res, sesion.user.id, ua).catch((e) => console.error("[dispositivo]", e));
      return res;
    }

    case "quitar": {
      // Para las administradoras de la plataforma es obligatoria: no se quita.
      const usuario = await getUsuarioSesion();
      if (usuario?.esSuperadmin) {
        return NextResponse.json({ error: "Para administradoras es obligatoria." }, { status: 403 });
      }
      const { data } = await supabase.auth.mfa.listFactors();
      for (const f of data?.totp ?? []) {
        const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
        if (error) return NextResponse.json({ error: "No se pudo quitar." }, { status: 400 });
      }
      return NextResponse.json({ ok: true });
    }

    case "salir": {
      await supabase.auth.signOut();
      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json({ error: "Accion no valida" }, { status: 400 });
  }
}
