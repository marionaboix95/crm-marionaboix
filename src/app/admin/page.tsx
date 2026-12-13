import { notFound } from "next/navigation";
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
  return <PanelAdministradora miId={usuario.id} />;
}
