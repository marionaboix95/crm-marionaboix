import { NextRequest, NextResponse } from "next/server";
import { conexionCalendly } from "@/lib/calendarios";
import { firmaCalendlyValida, leerAvisoCalendly } from "@/lib/calendarios-reglas";
import { registrarCita } from "@/lib/citas";

export const dynamic = "force-dynamic";

/**
 * Avisos de Calendly (invitee.created / invitee.canceled). Uno por conexion: la URL lleva
 * su id y la firma se comprueba con la clave que el CRM creo al conectar.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const crudo = await request.text();
  const con = await conexionCalendly(id);
  if (!con || !firmaCalendlyValida(request.headers.get("calendly-webhook-signature"), crudo, con.clave)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  let cuerpo: unknown = null;
  try {
    cuerpo = JSON.parse(crudo);
  } catch {
    return NextResponse.json({ error: "Cuerpo no valido" }, { status: 400 });
  }
  const cita = leerAvisoCalendly(cuerpo);
  if (!cita) return NextResponse.json({ ok: true, ignorado: true });
  try {
    const r = await registrarCita(con.tenantId, cita, "calendly");
    return NextResponse.json({ ok: true, ...(r ?? { ignorada: true }) });
  } catch (err) {
    console.error("[calendly] error guardando cita", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Error guardando la cita" }, { status: 500 });
  }
}
