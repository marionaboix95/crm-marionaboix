import { NextResponse } from "next/server";
import { requireMember } from "@/lib/api-auth";
import { sincronizarGoogleDe } from "@/lib/calendarios";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Trae las citas nuevas de Google Calendar de la cuenta activa (lo llama el Calendario al abrirse). */
export async function POST() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const nuevas = await sincronizarGoogleDe(auth.member.tenantId);
  return NextResponse.json({ ok: true, nuevas });
}
