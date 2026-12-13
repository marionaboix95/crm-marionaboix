import { NextResponse } from "next/server";
import { requireSuperadmin } from "@/lib/api-auth";
import { altasPendientes } from "@/lib/altas-web";

export const dynamic = "force-dynamic";

/** Personas que pagaron en la web y aun no crearon su cuenta. */
export async function GET() {
  const auth = await requireSuperadmin();
  if ("response" in auth) return auth.response;
  return NextResponse.json({ altas: await altasPendientes() });
}
