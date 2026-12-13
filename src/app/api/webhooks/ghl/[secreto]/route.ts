import { NextRequest, NextResponse } from "next/server";
import { cuentaDeSecretoGhl, leerCitaGhl, registrarCita } from "@/lib/citas";

export const dynamic = "force-dynamic";

/**
 * Webhook de GoHighLevel (acción «Webhook» de un workflow con disparador de citas).
 * Público por el prefijo /api/webhooks; lo protege el secreto de la URL, uno por cuenta.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ secreto: string }> }) {
  const { secreto } = await params;
  const tenantId = await cuentaDeSecretoGhl(secreto);
  if (!tenantId) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const cuerpo = await request.json().catch(() => null);
  const cita = leerCitaGhl(cuerpo);
  if (!cita) return NextResponse.json({ error: "No es una cita (falta la fecha de inicio)" }, { status: 400 });
  try {
    const r = await registrarCita(tenantId, cita, "ghl");
    return NextResponse.json({ ok: true, ...(r ?? { ignorada: true }) });
  } catch (err) {
    console.error("[ghl] error guardando cita", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Error guardando la cita" }, { status: 500 });
  }
}
