import { NextRequest, NextResponse } from "next/server";
import { autorizadoPorSecreto } from "@/lib/secreto-worker";
import { barrerSeguimientos } from "@/lib/seguimientos";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Barrido de seguimientos automaticos, informe semanal de los lunes, avisos de cobros fallidos, borrado de cuentas canceladas y citas de Google Calendar (cron o barridos internos, con AGENT_WORKER_SECRET). */
export async function GET(request: NextRequest) {
  if (!autorizadoPorSecreto(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const seguimientos = await barrerSeguimientos();
  const { enviarInformesSemanales } = await import("@/lib/informe");
  const informes = await enviarInformesSemanales().catch(() => 0);
  // Cuentas canceladas hace mas de 90 dias: se borran (config/planes.ts › DIAS_CONSERVAR_CANCELADAS).
  const { borrarCuentasCanceladas } = await import("@/lib/borrado-canceladas");
  const borrado = await borrarCuentasCanceladas().catch((err) => {
    console.warn("[borrado] fallo:", err instanceof Error ? err.message : err);
    return null;
  });
  // Cobros fallidos: avisos de los dias 3, 7 y 12 y cancelacion el dia 14 (src/lib/impagos.ts).
  const { revisarImpagos } = await import("@/lib/impagos");
  const impagos = await revisarImpagos().catch((err) => {
    console.warn("[impagos] fallo:", err instanceof Error ? err.message : err);
    return null;
  });
  // Citas nuevas de Google Calendar (Calendly y GoHighLevel avisan solos).
  const { sincronizarGoogleDe } = await import("@/lib/calendarios");
  const citasGoogle = await sincronizarGoogleDe().catch((err) => {
    console.error("[calendarios] barrido", err instanceof Error ? err.message : err);
    return 0;
  });
  return NextResponse.json({ ...seguimientos, informes, borrado, impagos, citasGoogle });
}
