import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { cerebros, comentariosRespondidos } from "@/db/schema";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { requireAdmin, requireMember } from "@/lib/api-auth";
import { MENSAJE_POR_DEFECTO } from "@/lib/comentarios-reglas";

export const dynamic = "force-dynamic";

/** Modo supervisado y comentario a mensaje privado de la cuenta. */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const t = auth.member.tenantId;
  const [[c], [stats], ultimos] = await Promise.all([
    db
      .select({ supervisado: cerebros.modoSupervisado, activos: cerebros.comentariosActivos, palabras: cerebros.comentariosPalabras, mensaje: cerebros.comentariosMensaje })
      .from(cerebros)
      .where(eq(cerebros.tenantId, t))
      .limit(1),
    db
      .select({ n: sql<number>`count(*) filter (where ${comentariosRespondidos.estado} = 'enviado')::int` })
      .from(comentariosRespondidos)
      .where(and(eq(comentariosRespondidos.tenantId, t), gte(comentariosRespondidos.createdAt, new Date(Date.now() - 30 * 86_400_000)))),
    db
      .select({ autor: comentariosRespondidos.autor, texto: comentariosRespondidos.texto, estado: comentariosRespondidos.estado, fecha: comentariosRespondidos.createdAt })
      .from(comentariosRespondidos)
      .where(eq(comentariosRespondidos.tenantId, t))
      .orderBy(desc(comentariosRespondidos.createdAt))
      .limit(5),
  ]);
  return NextResponse.json({
    supervisado: c?.supervisado ?? false,
    comentarios: { activos: c?.activos ?? false, palabras: c?.palabras ?? "", mensaje: c?.mensaje ?? "", porDefecto: MENSAJE_POR_DEFECTO, enviados30: stats?.n ?? 0, ultimos },
  });
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = (await request.json().catch(() => null)) as {
    supervisado?: unknown;
    comentarios?: { activos?: unknown; palabras?: unknown; mensaje?: unknown };
  } | null;
  const cambios: Partial<typeof cerebros.$inferInsert> = {};
  if (typeof b?.supervisado === "boolean") cambios.modoSupervisado = b.supervisado;
  if (b?.comentarios) {
    if (typeof b.comentarios.activos === "boolean") cambios.comentariosActivos = b.comentarios.activos;
    if (typeof b.comentarios.palabras === "string") cambios.comentariosPalabras = b.comentarios.palabras.slice(0, 500) || null;
    if (typeof b.comentarios.mensaje === "string") cambios.comentariosMensaje = b.comentarios.mensaje.slice(0, 900) || null;
  }
  if (!Object.keys(cambios).length) return NextResponse.json({ error: "Nada que guardar" }, { status: 400 });
  await db
    .insert(cerebros)
    .values({ tenantId: auth.member.tenantId, ...cambios, updatedBy: auth.member.id })
    .onConflictDoUpdate({ target: cerebros.tenantId, set: { ...cambios, updatedAt: new Date(), updatedBy: auth.member.id } });
  return NextResponse.json({ ok: true });
}
