import { redirect } from "next/navigation";
import { getUsuarioSesion } from "@/lib/team";
import { FormCambiarClave } from "@/components/auth/FormCambiarClave";

export const dynamic = "force-dynamic";
export const metadata = { title: "Crea tu contrasena" };

/** Primer acceso con contrasena temporal: hay que crear una propia antes de entrar. */
export default async function CambiarClavePage() {
  const usuario = await getUsuarioSesion();
  if (!usuario) redirect("/login");
  if (!usuario.debeCambiarClave) redirect("/");
  return <FormCambiarClave email={usuario.email} caducada={claveCaducada(usuario.claveTemporalCaduca)} />;
}

function claveCaducada(caduca: Date | null): boolean {
  return Boolean(caduca) && caduca!.getTime() < new Date().getTime();
}
