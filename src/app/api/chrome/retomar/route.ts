import { NextResponse } from "next/server";
import { requireCuentaOriginal } from "@/lib/api-auth";
import { buscarParaRetomar } from "@/lib/instagram-chrome";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Busca conversaciones sin contestar hace más de 24 h y propone el mensaje para retomarlas. */
export async function POST() {
  const auth = await requireCuentaOriginal();
  if ("response" in auth) return auth.response;
  return NextResponse.json({ ok: true, ...(await buscarParaRetomar(auth.member.tenantId)) });
}
