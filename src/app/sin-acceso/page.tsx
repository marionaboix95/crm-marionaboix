import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldOff } from "lucide-react";
import { signOut } from "@/app/login/actions";
import { getUsuarioSesion } from "@/lib/team";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { COOKIE_DISPOSITIVO } from "@/lib/dispositivo";
import { verificacionPendiente } from "@/lib/dispositivos";
import { modoLocal } from "@/lib/modo-local";

export const dynamic = "force-dynamic";

/**
 * Usuario autenticado pero fuera del equipo: se desactivo, o entro por un signup que
 * ya no deberia estar abierto. No se le muestra nada del CRM.
 */
export default async function SinAccesoPage() {
  // Con contrasena temporal, lo que falta es crear la propia.
  const usuario = await getUsuarioSesion().catch(() => null);
  if (usuario?.debeCambiarClave) redirect("/cambiar-clave");
  // Su dispositivo de confianza se quito desde Seguridad: a poner el codigo otra vez.
  if (!usuario && !modoLocal()) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    if (data.user) {
      const destino = await verificacionPendiente(supabase, data.user.id, (await cookies()).get(COOKIE_DISPOSITIVO)?.value).catch(() => null);
      if (destino) redirect(destino);
    }
  }
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center gap-4 px-4">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border bg-card shadow-sm">
        <ShieldOff className="h-5 w-5 text-muted-foreground" />
      </div>
      <h1 className="text-lg font-medium">Tu usuario no forma parte del equipo</h1>
      <p className="text-sm text-muted-foreground max-w-sm">
        Pide a un administrador que te agregue desde Ajustes → Equipo. Si ya te
        agregaron, cierra sesión y vuelve a entrar.
      </p>
      <form action={signOut}>
        <button
          type="submit"
          className="text-sm text-primary hover:underline cursor-pointer"
        >
          Cerrar sesión
        </button>
      </form>
      {usuario?.esSuperadmin && (
        <Link href="/admin" className="text-sm text-primary hover:underline">
          Ir al panel de administradora
        </Link>
      )}
      <Link href="/login" className="text-xs text-muted-foreground hover:underline">
        Ir al inicio de sesión
      </Link>
    </div>
  );
}
