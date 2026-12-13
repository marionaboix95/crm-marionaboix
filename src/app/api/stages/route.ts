import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { pipelineStages, pipelines } from "@/db/schema";
import { and, asc, eq } from "drizzle-orm";
import { puedeCrear } from "@/lib/limites";
import { requireAdmin } from "@/lib/api-auth";

export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalido" }, { status: 400 });
  }

  const pipelineId = typeof body.pipelineId === "string" ? body.pipelineId : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const color = typeof body.color === "string" ? body.color : "#64748b";
  const instruccion = typeof body.instruccion === "string" ? body.instruccion.trim().slice(0, 500) : "";
  const tipo = body.tipo === "ganada" || body.tipo === "perdida" ? body.tipo : "normal";
  const llamada = body.llamada === "setting" || body.llamada === "closing" ? body.llamada : "ambas";

  if (!pipelineId || !name) {
    return NextResponse.json(
      { error: "pipelineId y name son requeridos" },
      { status: 400 }
    );
  }

  const pipelineExists = await db
    .select({ id: pipelines.id })
    .from(pipelines)
    .where(and(eq(pipelines.id, pipelineId), eq(pipelines.tenantId, auth.member.tenantId)))
    .limit(1);

  if (pipelineExists.length === 0) {
    return NextResponse.json({ error: "Pipeline no encontrado" }, { status: 404 });
  }

  const lim = await puedeCrear(auth.member.tenantId, "etapas", { pipelineId });
  if (!lim.ok) return NextResponse.json({ error: lim.error, limite: true }, { status: 403 });

  const existing = await db
    .select({ order: pipelineStages.order })
    .from(pipelineStages)
    .where(and(eq(pipelineStages.pipelineId, pipelineId), eq(pipelineStages.tenantId, auth.member.tenantId)))
    .orderBy(asc(pipelineStages.order));

  const nextOrder =
    typeof body.order === "number"
      ? body.order
      : existing.length > 0
        ? Math.max(...existing.map((s) => s.order)) + 1
        : 0;

  const insertedRows = await db
    .insert(pipelineStages)
    .values({
      tenantId: auth.member.tenantId,
      pipelineId,
      name: name.slice(0, 60),
      color,
      order: nextOrder,
      instruccion: instruccion || null,
      llamada,
      isWon: tipo === "ganada",
      isLost: tipo === "perdida",
    })
    .returning();

  return NextResponse.json(insertedRows[0], { status: 201 });
}
