import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireAdmin, requireMember } from "@/lib/api-auth";
import { PLANES, planPorId, usoDelPlan } from "@/lib/planes";

export const dynamic = "force-dynamic";

/** Plan de la cuenta activa, uso del mes y planes disponibles. */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const uso = await usoDelPlan(auth.member.tenantId);
  return NextResponse.json({
    ...uso,
    planes: PLANES.filter((p) => p.elegible),
    puedeCambiar: auth.member.role === "admin" && uso.plan.id !== "interno",
  });
}

/** Elegir plan (gratis por ahora). Solo admin de la cuenta; el plan interno no se toca. */
export async function PUT(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => null)) as { plan?: unknown } | null;
  const plan = planPorId(typeof body?.plan === "string" ? body.plan : null);
  if (!plan.elegible) return NextResponse.json({ error: "Plan no disponible" }, { status: 400 });
  const actual = await usoDelPlan(auth.member.tenantId);
  if (actual.plan.id === "interno") {
    return NextResponse.json({ error: "Esta cuenta es interna y no tiene limite" }, { status: 400 });
  }
  await db.update(tenants).set({ plan: plan.id, updatedAt: new Date() }).where(eq(tenants.id, auth.member.tenantId));
  return NextResponse.json({ ok: true, plan: plan.id });
}
