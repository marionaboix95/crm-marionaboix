import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { administradoraVerificada } from "@/lib/dos-pasos";
import { getUsuarioSesion } from "@/lib/team";
import { PanelAdministradora } from "@/components/admin/PanelAdministradora";

export const dynamic = "force-dynamic";
export const metadata = { title: "Panel de administradora" };

/**
 * Panel de la plataforma (solo superadmin). Para el resto no existe: 404.
 */
export default async function AdminPage() {
  const usuario = await getUsuarioSesion();
  if (!usuario || !usuario.esSuperadmin || usuario.debeCambiarClave) notFound();
  // Obligatoria para las administradoras: sin ella, primero la activan.
  if (!(await administradoraVerificada())) redirect("/settings/seguridad?obligatorio=1");
  return (
    <Suspense>
      <PanelAdministradora miId={usuario.id} />
    </Suspense>
  );
}
