import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/team";
import { Calendario } from "@/components/calendario/Calendario";

export const dynamic = "force-dynamic";
export const metadata = { title: "Calendario" };

export default async function CalendarioPage() {
  const member = await getCurrentMember();
  if (!member) redirect("/sin-acceso");
  return <Calendario esAdmin={member.role === "admin"} />;
}
