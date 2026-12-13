import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/team";
import { Campanas } from "@/components/campanas/Campanas";

export const dynamic = "force-dynamic";
export const metadata = { title: "Palabras clave" };

export default async function CampanasPage() {
  const member = await getCurrentMember();
  if (!member) redirect("/sin-acceso");
  return <Campanas />;
}
