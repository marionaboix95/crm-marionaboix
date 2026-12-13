import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  comprobarCodigoCorreo,
  confiarEnDispositivo,
  enviarCodigoCorreo,
  tieneDispositivos,
} from "@/lib/dispositivos";

export const dynamic = "force-dynamic";

/**
 * Entrada desde un dispositivo nuevo sin app de verificacion: codigo por correo.
 * El middleware deja pasar esta ruta sin dispositivo de confianza (si no, no se podria
 * poner el codigo). Acciones:
 *   empezar   el primer dispositivo de la persona queda de confianza sin codigo; en los
 *             siguientes se manda un codigo al correo.
 *   reenviar  otro codigo (como mucho uno por minuto).
 *   verificar { codigo }  y el dispositivo queda de confianza 30 dias
 *   salir
 */
export async function POST(request: NextRequest) {
  const cuerpo = (await request.json().catch(() => ({}))) as { accion?: string; codigo?: string };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data?.user;
  if (!user) return NextResponse.json({ error: "Tu sesión ha caducado. Vuelve a iniciar sesión." }, { status: 401 });
  const ua = request.headers.get("user-agent");

  switch (cuerpo.accion) {
    case "empezar":
    case "reenviar": {
      if (cuerpo.accion === "empezar" && !(await tieneDispositivos(user.id))) {
        const res = NextResponse.json({ ok: true, dentro: true });
        await confiarEnDispositivo(res, user.id, ua);
        return res;
      }
      const r = await enviarCodigoCorreo(user.id, user.email ?? "");
      if (r === "sin_correo") {
        // Sin correo de la plataforma no se puede pedir codigo: se deja entrar como antes.
        const res = NextResponse.json({ ok: true, dentro: true });
        await confiarEnDispositivo(res, user.id, ua);
        return res;
      }
      return NextResponse.json({ ok: true, enviado: r === "enviado", espera: r === "espera", email: user.email });
    }

    case "verificar": {
      const codigo = (cuerpo.codigo ?? "").replace(/\D/g, "");
      if (codigo.length !== 6) return NextResponse.json({ error: "Escribe el código de 6 cifras." }, { status: 400 });
      const r = await comprobarCodigoCorreo(user.id, codigo);
      if (r === "caducado") {
        return NextResponse.json({ error: "El código ha caducado. Pide uno nuevo." }, { status: 400 });
      }
      if (r === "mal") return NextResponse.json({ error: "El código no es correcto." }, { status: 400 });
      const res = NextResponse.json({ ok: true });
      await confiarEnDispositivo(res, user.id, ua);
      return res;
    }

    case "salir": {
      await supabase.auth.signOut();
      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json({ error: "Acción no válida" }, { status: 400 });
  }
}
