import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/team";
import { CerebroEditor } from "@/components/cerebro/CerebroEditor";
import { TestAB } from "@/components/cerebro/TestAB";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cerebro" };

export default async function CerebroPage() {
  const member = await getCurrentMember();
  if (!member) redirect("/sin-acceso");
  return (
    <>
      <CerebroEditor />
      <TestAB esAdmin={member.role === "admin"} />
    </>
  );
}
