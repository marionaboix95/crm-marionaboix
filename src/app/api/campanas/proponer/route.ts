import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { proponerPrimerMensaje } from "@/lib/lead-magnet-propuesta";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** La IA propone el primer mensaje privado a partir de la campana y del cerebro. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const mensaje = await proponerPrimerMensaje(auth.member.tenantId, {
    nombre: typeof b?.nombre === "string" ? b.nombre.slice(0, 80) : "",
    descripcion: typeof b?.descripcion === "string" ? b.descripcion.slice(0, 600) : "",
    pideDatos: Array.isArray(b?.pedirDatos) && b.pedirDatos.length > 0,
    primerDato: Array.isArray(b?.pedirDatos) && typeof b.pedirDatos[0] === "string" ? b.pedirDatos[0] : null,
    preguntaExtra: typeof b?.preguntaExtra === "string" ? b.preguntaExtra.slice(0, 200) : "",
  });
  return NextResponse.json({ mensaje });
}
