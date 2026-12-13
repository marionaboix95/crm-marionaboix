import { NextRequest, NextResponse } from "next/server";
import { autorizadoPorSecreto } from "@/lib/secreto-worker";
import { barrerSeguimientos } from "@/lib/seguimientos";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Barrido de seguimientos automaticos, informe semanal de los lunes y borrado de cuentas canceladas (cron o barridos internos, con AGENT_WORKER_SECRET). */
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
  return NextResponse.json({ ...seguimientos, informes, borrado });
}
