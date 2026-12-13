import { NextResponse } from "next/server";
import { requireMember } from "@/lib/api-auth";
import { MOTIVOS_BAJA, resumenFacturacion } from "@/lib/facturacion";
import { DIAS_CONSERVAR_CANCELADAS, DIAS_PRUEBA, RETENCION } from "../../../../../config/planes";

export const dynamic = "force-dynamic";

/** Configuracion > Plan y facturacion: estado, proximo cobro, tarjeta y facturas. */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const resumen = await resumenFacturacion(auth.member.tenantId);
  return NextResponse.json({
    ...resumen,
    diasPrueba: DIAS_PRUEBA,
    motivosBaja: MOTIVOS_BAJA,
    ofertas: RETENCION,
    diasConservar: DIAS_CONSERVAR_CANCELADAS,
    // Solo la propietaria (admin) toca pagos; el resto del equipo lo ve en lectura.
    puedeGestionar: auth.member.role === "admin" && !auth.member.soloLectura,
  });
}
