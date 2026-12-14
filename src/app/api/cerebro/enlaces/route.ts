import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { cerebros, type EnlaceExtra } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireAdmin, requireMember } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

const MAX = 5;

/** Otros calendarios con condicion (Cerebro > Objetivo). */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const [c] = await db.select({ e: cerebros.enlacesExtra }).from(cerebros).where(eq(cerebros.tenantId, auth.member.tenantId)).limit(1);
  return NextResponse.json({ enlaces: c?.e ?? [] });
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => null)) as { enlaces?: unknown } | null;
  if (!Array.isArray(body?.enlaces)) return NextResponse.json({ error: "Formato no válido" }, { status: 400 });
  const enlaces: EnlaceExtra[] = [];
  for (const x of body.enlaces.slice(0, MAX)) {
    const o = (x ?? {}) as Record<string, unknown>;
    const nombre = typeof o.nombre === "string" ? o.nombre.trim().slice(0, 80) : "";
    const enlace = typeof o.enlace === "string" ? o.enlace.trim().slice(0, 500) : "";
    const cuando = typeof o.cuando === "string" ? o.cuando.trim().slice(0, 600) : "";
    if (!enlace && !cuando) continue;
    if (!/^https:\/\/\S+$/i.test(enlace)) return NextResponse.json({ error: "Cada enlace tiene que empezar por https://" }, { status: 400 });
    if (!cuando) return NextResponse.json({ error: "Escribe cuándo tiene que usar la IA cada enlace" }, { status: 400 });
    enlaces.push({ nombre, enlace, cuando });
  }
  const r = await db.update(cerebros).set({ enlacesExtra: enlaces, updatedAt: new Date() }).where(eq(cerebros.tenantId, auth.member.tenantId)).returning({ t: cerebros.tenantId });
  if (!r.length) await db.insert(cerebros).values({ tenantId: auth.member.tenantId, enlacesExtra: enlaces });
  return NextResponse.json({ ok: true, enlaces });
}
