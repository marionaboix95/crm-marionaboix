import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/team";
import { MiPlan } from "@/components/cerebro/MiPlan";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mi plan" };

export default async function PlanPage() {
  const member = await getCurrentMember();
  if (!member) redirect("/sin-acceso");
  return <MiPlan />;
}
