import { NextResponse } from "next/server";
import { db } from "@/db";
import { cerebros, chromeAjustes } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireCuentaOriginal } from "@/lib/api-auth";
import { ajustesChrome } from "@/lib/instagram-chrome";

export const dynamic = "force-dynamic";

/** Aprobar antes de enviar (sí/no) y pausa. La tarea pausa 48 h si Instagram avisa de algo. */
export async function PATCH(request: Request) {
  const auth = await requireCuentaOriginal();
  if ("response" in auth) return auth.response;
  const tenantId = auth.member.tenantId;
  await ajustesChrome(tenantId);
  const body = (await request.json().catch(() => ({}))) as { aprobar?: unknown; pausarHoras?: unknown; reanudar?: unknown; motivo?: unknown; noSetear?: unknown };
  if (Array.isArray(body.noSetear)) {
    const lista = body.noSetear.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, 80)).filter(Boolean).slice(0, 500);
    await db.update(cerebros).set({ noSetear: lista }).where(eq(cerebros.tenantId, tenantId));
    return NextResponse.json({ ok: true });
  }
  const set: Partial<typeof chromeAjustes.$inferInsert> = { updatedAt: new Date() };
  if (typeof body.aprobar === "boolean") set.aprobar = body.aprobar;
  if (typeof body.pausarHoras === "number" && body.pausarHoras > 0) {
    set.pausadoHasta = new Date(Date.now() + Math.min(body.pausarHoras, 24 * 30) * 3600 * 1000);
    set.motivoPausa = typeof body.motivo === "string" ? body.motivo.slice(0, 300) : null;
  }
  if (body.reanudar === true) {
    set.pausadoHasta = null;
    set.motivoPausa = null;
  }
  await db.update(chromeAjustes).set(set).where(eq(chromeAjustes.tenantId, tenantId));
  return NextResponse.json({ ok: true });
}
