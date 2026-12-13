import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { cerebros } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireAdmin, requireMember } from "@/lib/api-auth";
import { esIdioma } from "@/lib/idiomas";

export const dynamic = "force-dynamic";

/** Idioma principal de la IA de la cuenta y si puede cambiar al idioma de la persona. */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const [fila] = await db
    .select({ idioma: cerebros.idioma, adaptar: cerebros.adaptarIdioma })
    .from(cerebros)
    .where(eq(cerebros.tenantId, auth.member.tenantId))
    .limit(1);
  return NextResponse.json({ idioma: fila?.idioma ?? null, adaptar: fila?.adaptar ?? true });
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => null)) as { idioma?: unknown; adaptar?: unknown } | null;
  if (!esIdioma(body?.idioma)) return NextResponse.json({ error: "Idioma no válido" }, { status: 400 });
  const idioma = body.idioma;
  const adaptar = body?.adaptar !== false;
  await db
    .insert(cerebros)
    .values({ tenantId: auth.member.tenantId, idioma, adaptarIdioma: adaptar, updatedBy: auth.member.id })
    .onConflictDoUpdate({
      target: cerebros.tenantId,
      set: { idioma, adaptarIdioma: adaptar, updatedAt: new Date(), updatedBy: auth.member.id },
    });
  return NextResponse.json({ idioma, adaptar });
}
