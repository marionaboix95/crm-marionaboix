import { NextRequest, NextResponse, after } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { buscarPendientes, contestarPendientes } from "@/lib/agent/pendientes";
import { getWorkerBaseUrl, triggerAgentWorker } from "@/lib/agent/trigger";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Vista previa: hilos sin contestar de las ultimas 23 h, marcando cuales son leads. */
export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  return NextResponse.json({ pendientes: await buscarPendientes(auth.member.tenantId) });
}

/** { ids: string[] } -> la IA contesta en esos hilos. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = (await request.json().catch(() => null)) as { ids?: unknown } | null;
  const ids = Array.isArray(b?.ids) ? b.ids.filter((x): x is string => typeof x === "string") : [];
  const jobIds = await contestarPendientes(auth.member.tenantId, ids);
  after(() => triggerAgentWorker(jobIds, getWorkerBaseUrl(), "pendientes"));
  return NextResponse.json({ ok: true, encolados: jobIds.length });
}
