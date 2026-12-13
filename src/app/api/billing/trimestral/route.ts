import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { pasarATrimestral } from "@/lib/trimestral";

export const dynamic = "force-dynamic";

/** Pasar la suscripcion a pago trimestral (10 % menos). Solo admin de la cuenta principal. */
export async function POST() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  if (auth.member.soloLectura) {
    return NextResponse.json({ error: "En modo solo lectura no se puede cambiar" }, { status: 403 });
  }
  try {
    const r = await pasarATrimestral(auth.member.tenantId);
    return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
  } catch {
    return NextResponse.json({ error: "No se pudo cambiar ahora. Prueba en unos minutos." }, { status: 502 });
  }
}
