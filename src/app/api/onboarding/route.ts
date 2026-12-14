import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireMember } from "@/lib/api-auth";
import { activarSetter, estadoInicio, guardarFlag, pausarSetter } from "@/lib/onboarding";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  return NextResponse.json(await estadoInicio(auth.member.tenantId));
}

/** { accion: "omitir_equipo" | "omitir_facebook" | "etapas_ok" | "activar" | "terminar" } */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const tenantId = auth.member.tenantId;
  const b = (await request.json().catch(() => null)) as { accion?: string } | null;
  switch (b?.accion) {
    case "omitir_equipo":
      await guardarFlag(tenantId, { equipo: "omitido" });
      break;
    case "omitir_facebook":
      await guardarFlag(tenantId, { facebook: "omitido" });
      break;
    case "etapas_ok":
      await guardarFlag(tenantId, { etapas: "ok" });
      break;
    case "pausar":
      await pausarSetter(tenantId);
      break;
    case "terminar":
      await guardarFlag(tenantId, { completada: true });
      break;
    case "activar": {
      const estado = await estadoInicio(tenantId);
      if (!estado.puedeActivar) {
        return NextResponse.json({ error: `Antes de activarlo te falta: ${estado.faltaParaActivar.join(", ")}.` }, { status: 400 });
      }
      const canales = await activarSetter(tenantId);
      if (!canales.length) return NextResponse.json({ error: "Conecta Instagram o Facebook primero." }, { status: 400 });
      break;
    }
    default:
      return NextResponse.json({ error: "Accion desconocida" }, { status: 400 });
  }
  return NextResponse.json(await estadoInicio(tenantId));
}
