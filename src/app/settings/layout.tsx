import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/team";
import { PageHeader } from "@/components/layout/PageHeader";
import { SettingsNav } from "@/components/settings/SettingsNav";

// Las paginas son de cliente, asi que la puerta va aca: sin membresia, /sin-acceso.
export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const member = await getCurrentMember();
  if (!member) redirect("/sin-acceso");
  return (
    <div>
      <PageHeader title="Configuración" subtitle="Tu cuenta, tu plan y cómo funciona tu setter" />
      <SettingsNav />
      {children}
    </div>
  );
}
