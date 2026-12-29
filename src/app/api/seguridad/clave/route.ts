import { NextRequest, NextResponse } from "next/server";
import { createClient as clienteSuelto } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { validarClave } from "@/lib/clave";

export const dynamic = "force-dynamic";

/**
 * Cambiar la contrasena desde Mi cuenta. Va por el servidor porque la sesion vive en
 * cookies httpOnly que el navegador no puede leer (ver dos-pasos/route.ts).
 *
 * La contrasena actual se comprueba con un cliente aparte que no guarda sesion: si se
 * comprobara con el de la sesion, esa sesion se sustituiria por una nueva de nivel aal1
 * y a quien tiene la verificacion en dos pasos le volveria a pedir el codigo.
 */
export async function POST(request: NextRequest) {
  const { actual, nueva } = (await request.json().catch(() => ({}))) as { actual?: string; nueva?: string };
  const supabase = await createClient();
  const { data: sesion } = await supabase.auth.getUser();
  const email = sesion?.user?.email;
  if (!email) return NextResponse.json({ error: "Tu sesion ha caducado. Vuelve a iniciar sesion." }, { status: 401 });
  if (typeof actual !== "string" || typeof nueva !== "string" || !actual || !nueva) return NextResponse.json({ error: "Faltan datos." }, { status: 400 });

  const problema = validarClave(nueva, email);
  if (problema) return NextResponse.json({ error: problema }, { status: 400 });

  const comprobador = clienteSuelto(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: errorActual } = await comprobador.auth.signInWithPassword({ email, password: actual });
  if (errorActual) return NextResponse.json({ error: "La contraseña actual no es correcta." }, { status: 400 });
  await comprobador.auth.signOut({ scope: "local" }).catch(() => {});

  const { error } = await supabase.auth.updateUser({ password: nueva });
  if (error) return NextResponse.json({ error: "No se pudo cambiar. Prueba con otra contraseña." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
