import { NextRequest, NextResponse } from "next/server";
import { autorizadoPorSecreto } from "@/lib/secreto-worker";
import { barrerSeguimientos } from "@/lib/seguimientos";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Barrido de seguimientos automaticos (cron o barridos internos, con AGENT_WORKER_SECRET). */
export async function GET(request: NextRequest) {
  if (!autorizadoPorSecreto(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await barrerSeguimientos());
}
