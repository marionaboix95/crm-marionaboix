import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { cerebros } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireAdmin, requireMember } from "@/lib/api-auth";
import { HORAS_POR_DEFECTO, normalizarHoras } from "@/lib/seguimientos-reglas";

export const dynamic = "force-dynamic";

/** Seguimientos automaticos de la cuenta: encendidos o no y a que horas. */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const [fila] = await db
    .select({ activos: cerebros.seguimientosActivos, horas: cerebros.seguimientoHoras })
    .from(cerebros)
    .where(eq(cerebros.tenantId, auth.member.tenantId))
    .limit(1);
  return NextResponse.json({ activos: fila?.activos ?? false, horas: fila ? normalizarHoras(fila.horas) : HORAS_POR_DEFECTO });
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => null)) as { activos?: unknown; horas?: unknown } | null;
  const activos = body?.activos === true;
  const horas = normalizarHoras(body?.horas);
  await db
    .insert(cerebros)
    .values({ tenantId: auth.member.tenantId, seguimientosActivos: activos, seguimientoHoras: horas, updatedBy: auth.member.id })
    .onConflictDoUpdate({
      target: cerebros.tenantId,
      set: { seguimientosActivos: activos, seguimientoHoras: horas, updatedAt: new Date(), updatedBy: auth.member.id },
    });
  return NextResponse.json({ activos, horas });
}
