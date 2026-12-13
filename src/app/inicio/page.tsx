import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/team";
import { GuiaInicio } from "@/components/inicio/GuiaInicio";

export const dynamic = "force-dynamic";
export const metadata = { title: "Empieza aquí" };

export default async function InicioPage() {
  const member = await getCurrentMember();
  if (!member) redirect("/sin-acceso");
  return <GuiaInicio esAdmin={member.role === "admin"} />;
}
