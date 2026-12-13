import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { anularBaja, esMotivoBaja, pedirBaja } from "@/lib/facturacion";

export const dynamic = "force-dynamic";

/** Pedir la baja: la suscripcion sigue hasta el final de la prueba o del periodo pagado. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  if (auth.member.soloLectura) {
    return NextResponse.json({ error: "En modo solo lectura no se puede cancelar" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as { motivo?: unknown; comentario?: unknown } | null;
  if (!esMotivoBaja(body?.motivo)) return NextResponse.json({ error: "Elige un motivo" }, { status: 400 });
  const comentario = typeof body?.comentario === "string" ? body.comentario.trim() : "";
  try {
    const r = await pedirBaja(auth.member.tenantId, body.motivo, comentario || null);
    return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
  } catch {
    return NextResponse.json({ error: "No se pudo cancelar ahora. Prueba en unos minutos." }, { status: 502 });
  }
}

/** Deshacer la baja mientras la suscripcion sigue viva. */
export async function DELETE() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  if (auth.member.soloLectura) {
    return NextResponse.json({ error: "En modo solo lectura no se puede cambiar" }, { status: 403 });
  }
  try {
    const r = await anularBaja(auth.member.tenantId);
    return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
  } catch {
    return NextResponse.json({ error: "No se pudo reactivar ahora. Prueba en unos minutos." }, { status: 502 });
  }
}
