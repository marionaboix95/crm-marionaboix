import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { variantesIa } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/api-auth";
import { listarVariantes } from "@/lib/variantes";
import { MENSAJE_SIN_TEST, validarReparto } from "@/lib/variantes-reglas";
import { variantesPermitidas } from "@/lib/limites";

export const dynamic = "force-dynamic";

/** Cambiar nombre, instrucciones, porcentaje o pausar/reanudar: { nombre?, instrucciones?, porcentaje?, activa? }. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const actuales = await listarVariantes(auth.member.tenantId);
  const v = actuales.find((x) => x.id === id);
  if (!v) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  const cambios = {
    ...(typeof b?.nombre === "string" && b.nombre.trim() ? { nombre: b.nombre.trim().slice(0, 80) } : {}),
    ...(typeof b?.instrucciones === "string" && b.instrucciones.trim() ? { instrucciones: b.instrucciones.trim().slice(0, 8000) } : {}),
    ...(typeof b?.porcentaje === "number" ? { porcentaje: Math.round(b.porcentaje) } : {}),
    ...(typeof b?.activa === "boolean" ? { activa: b.activa } : {}),
  };
  if (cambios.activa === true && !v.activa) {
    const permitidas = await variantesPermitidas(auth.member.tenantId);
    if (permitidas === 0) return NextResponse.json({ error: MENSAJE_SIN_TEST }, { status: 403 });
    if (actuales.filter((x) => x.activa).length >= permitidas) {
      return NextResponse.json({ error: `Tu plan permite ${permitidas} ${permitidas === 1 ? "variante activa" : "variantes activas"} a la vez.` }, { status: 403 });
    }
  }
  const error = validarReparto(actuales.map((x) => (x.id === id ? { ...x, ...cambios } : x)));
  if (error) return NextResponse.json({ error }, { status: 400 });
  await db.update(variantesIa).set({ ...cambios, updatedAt: new Date() }).where(and(eq(variantesIa.id, id), eq(variantesIa.tenantId, auth.member.tenantId)));
  return NextResponse.json({ ok: true });
}

/** Borrar una variante: sus conversaciones vuelven a la version base. */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const r = await db.delete(variantesIa).where(and(eq(variantesIa.id, id), eq(variantesIa.tenantId, auth.member.tenantId))).returning({ id: variantesIa.id });
  return r.length ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "No encontrada" }, { status: 404 });
}
