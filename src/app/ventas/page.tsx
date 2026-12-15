import { redirect } from "next/navigation";
import { getCurrentMember, visibleOwnerId } from "@/lib/team";
import { listarVentas, tieneUrlVentas, ventasSinAsignar } from "@/lib/ventas";
import { PageHeader } from "@/components/layout/PageHeader";
import { VentasPanel } from "@/components/ventas/VentasPanel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ventas" };

export default async function VentasPage() {
  const member = await getCurrentMember();
  if (!member) redirect("/sin-acceso");
  const hasta = new Date();
  const desde = new Date(hasta.getTime() - 90 * 86_400_000);
  const esAdmin = member.role === "admin";
  const [lista, sinAsignar, conectada] = await Promise.all([
    listarVentas(member.tenantId, desde, hasta, visibleOwnerId(member)),
    esAdmin ? ventasSinAsignar(member.tenantId) : Promise.resolve([]),
    tieneUrlVentas(member.tenantId),
  ]);
  const serial = <T extends { pagadoAt: Date }>(x: T) => ({ ...x, pagadoAt: x.pagadoAt.toISOString() });
  return (
    <div>
      <PageHeader title="Ventas" subtitle="Quién ha pagado y de qué conversación venía. Últimos 90 días." />
      <VentasPanel ventas={lista.map(serial)} sinAsignar={sinAsignar.map(serial)} esAdmin={esAdmin} conectada={conectada} />
    </div>
  );
}
