import { DosPasos } from "@/components/seguridad/DosPasos";
import { Dispositivos } from "@/components/seguridad/Dispositivos";
import { getUsuarioSesion } from "@/lib/team";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seguridad de tu cuenta" };

export default async function SeguridadPage({ searchParams }: { searchParams: Promise<{ obligatorio?: string }> }) {
  const usuario = await getUsuarioSesion();
  const { obligatorio } = await searchParams;
  return (
    <div className="max-w-2xl space-y-6">
      <DosPasos administradora={Boolean(usuario?.esSuperadmin)} obligatorio={obligatorio === "1"} />
      <Dispositivos />
    </div>
  );
}
