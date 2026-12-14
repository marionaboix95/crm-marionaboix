import { NextResponse } from "next/server";
import { requireCuentaOriginal } from "@/lib/api-auth";
import { anadirSeguidores } from "@/lib/instagram-chrome";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** La tarea de Chrome manda los nuevos seguidores que ve en Instagram. */
export async function POST(request: Request) {
  const auth = await requireCuentaOriginal();
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => ({}))) as { seguidores?: unknown };
  const lista = Array.isArray(body.seguidores)
    ? body.seguidores
        .filter((s): s is { usuario: string; nombre?: string } => Boolean(s) && typeof (s as { usuario?: unknown }).usuario === "string")
        .map((s) => ({ usuario: s.usuario, nombre: typeof s.nombre === "string" ? s.nombre : null }))
    : [];
  return NextResponse.json({ ok: true, ...(await anadirSeguidores(auth.member.tenantId, lista)) });
}
