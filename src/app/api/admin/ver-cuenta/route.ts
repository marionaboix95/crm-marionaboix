import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireSuperadmin } from "@/lib/api-auth";
import { COOKIE_CUENTA } from "@/lib/team";

export const dynamic = "force-dynamic";

const OPCIONES = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

/** Mirar por dentro una cuenta (solo administradoras de la plataforma, en solo lectura). */
export async function POST(request: NextRequest) {
  const auth = await requireSuperadmin();
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => null)) as { tenantId?: unknown } | null;
  const tenantId = typeof body?.tenantId === "string" ? body.tenantId : "";
  const [t] = tenantId
    ? await db.select({ id: tenants.id }).from(tenants).where(and(eq(tenants.id, tenantId), eq(tenants.status, "activa"))).limit(1)
    : [];
  if (!t) return NextResponse.json({ error: "Cuenta no encontrada" }, { status: 404 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_CUENTA, t.id, { ...OPCIONES, maxAge: 60 * 60 * 8 });
  return res;
}

/** Salir de la vista: vuelve a la cuenta propia. */
export async function DELETE() {
  const auth = await requireSuperadmin();
  if ("response" in auth) return auth.response;
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_CUENTA, "", { ...OPCIONES, maxAge: 0 });
  return res;
}
