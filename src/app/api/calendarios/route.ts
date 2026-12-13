import { NextResponse } from "next/server";
import { requireMember } from "@/lib/api-auth";
import { estadoCalendarios } from "@/lib/calendarios";

export const dynamic = "force-dynamic";

/** Estado de los calendarios conectados de la cuenta activa (sin tokens). */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  return NextResponse.json({ calendarios: await estadoCalendarios(auth.member.tenantId) });
}
