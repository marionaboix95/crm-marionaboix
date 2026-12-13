import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/api-auth";
import { RECARGA_RESPUESTAS } from "../../../../../config/planes";

export const dynamic = "force-dynamic";

/** Recarga automatica de respuestas: encendida o no y cuantas como mucho al mes. */
export async function PUT(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => null)) as { auto?: unknown; tope?: unknown } | null;
  const auto = body?.auto === true;
  const tope = Math.min(Math.max(Math.round(Number(body?.tope) || 1), 1), RECARGA_RESPUESTAS.topeMaximo);
  await db.update(tenants).set({ recargaAuto: auto, recargaTopeMes: tope, updatedAt: new Date() }).where(eq(tenants.id, auth.member.tenantId));
  return NextResponse.json({ auto, tope });
}
