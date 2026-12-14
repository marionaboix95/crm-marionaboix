import { notFound, redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/team";
import { resolveDefaultTenantId } from "@/lib/tenants";
import { InstagramChrome } from "@/components/chrome/InstagramChrome";

export const dynamic = "force-dynamic";
export const metadata = { title: "Instagram (Chrome)" };

/** Solo la cuenta original (Mariona). Para el resto no existe. */
export default async function InstagramChromePage() {
  const member = await getCurrentMember();
  if (!member) redirect("/sin-acceso");
  if (!member.esSuperadmin || member.vistaAdministradora || member.role !== "admin" || member.tenantId !== (await resolveDefaultTenantId())) {
    notFound();
  }
  return <InstagramChrome />;
}
