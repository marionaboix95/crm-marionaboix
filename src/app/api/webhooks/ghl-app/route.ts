import { NextRequest, NextResponse } from "next/server";
import { procesarAvisoGhl } from "@/lib/calendarios";

export const dynamic = "force-dynamic";

/**
 * Avisos de la app de Settervia en el Marketplace de GoHighLevel (AppointmentCreate,
 * AppointmentUpdate, AppointmentDelete). No se fia del cuerpo: con el locationId busca la
 * subcuenta conectada y vuelve a leer la cita con su token (ver src/lib/calendarios.ts).
 * Un aviso de una subcuenta que no esta conectada se responde 200 y se ignora.
 */
export async function POST(request: NextRequest) {
  const cuerpo = await request.json().catch(() => null);
  try {
    const r = await procesarAvisoGhl(cuerpo);
    return NextResponse.json(r, { status: r.ok ? 200 : 400 });
  } catch (err) {
    console.error("[ghl-app] aviso", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
