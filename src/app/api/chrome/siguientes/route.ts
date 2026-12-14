import { NextResponse } from "next/server";
import { requireCuentaOriginal } from "@/lib/api-auth";
import { siguientesParaEnviar } from "@/lib/instagram-chrome";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Para la tarea de Chrome: lo aprobado que se puede enviar ahora (horario, pausa y límites). */
export async function GET() {
  const auth = await requireCuentaOriginal();
  if ("response" in auth) return auth.response;
  return NextResponse.json(await siguientesParaEnviar(auth.member.tenantId));
}
