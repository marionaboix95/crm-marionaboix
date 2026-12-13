import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireSuperadmin } from "@/lib/api-auth";
import { PLANES } from "@/lib/planes";

export const dynamic = "force-dynamic";

/**
 * La administradora asigna el plan de una cuenta a mano (accesos gratis o acuerdos
 * especiales): { plan, acompanamiento, cortesia, nota }. Con cortesia = true la cuenta no
 * paga y nunca se bloquea por pago.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSuperadmin();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as {
    plan?: unknown;
    acompanamiento?: unknown;
    cortesia?: unknown;
    nota?: unknown;
    montajeHecho?: unknown;
  } | null;

  const cambios: Partial<typeof tenants.$inferInsert> = { updatedAt: new Date() };
  if (typeof body?.plan === "string") {
    if (!PLANES.some((p) => p.id === body.plan)) {
      return NextResponse.json({ error: "Plan desconocido" }, { status: 400 });
    }
    cambios.plan = body.plan;
  }
  if (typeof body?.acompanamiento === "boolean") {
    cambios.modalidad = body.acompanamiento ? "acompanado" : "autonomo";
    if (body.acompanamiento) cambios.acompanamientoSolicitadoEn = null;
  }
  if (typeof body?.cortesia === "boolean") cambios.cortesia = body.cortesia;
  if (body?.montajeHecho === true) cambios.montajeEstado = "hecho";
  if (typeof body?.nota === "string") cambios.cortesiaNota = body.nota.slice(0, 300) || null;

  const filas = await db.update(tenants).set(cambios).where(eq(tenants.id, id)).returning({ id: tenants.id });
  if (filas.length === 0) return NextResponse.json({ error: "Cuenta no encontrada" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
