import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { cerebros, comentariosRespondidos } from "@/db/schema";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { requireAdmin, requireMember } from "@/lib/api-auth";
import { MENSAJE_POR_DEFECTO, enlaceDocumentoValido, limitePalabras, reglasDesdeAntiguas, type ReglaComentario } from "@/lib/comentarios-reglas";
import { planDeCuenta } from "@/lib/limites";

export const dynamic = "force-dynamic";

/** Modo supervisado y comentario a mensaje privado de la cuenta. */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const t = auth.member.tenantId;
  const [[c], [stats], ultimos] = await Promise.all([
    db
      .select({ supervisado: cerebros.modoSupervisado, activos: cerebros.comentariosActivos, palabras: cerebros.comentariosPalabras, mensaje: cerebros.comentariosMensaje, reglas: cerebros.comentariosReglas })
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
  // Las palabras de antes (lista con comas) pasan a una regla por palabra la primera vez.
  let reglas = (c?.reglas ?? []) as ReglaComentario[];
  if (!reglas.length && c?.palabras?.trim()) {
    reglas = reglasDesdeAntiguas(c.palabras, c.mensaje);
    await db.update(cerebros).set({ comentariosReglas: reglas }).where(eq(cerebros.tenantId, t));
  }
  return NextResponse.json({
    supervisado: c?.supervisado ?? false,
    comentarios: {
      activos: c?.activos ?? false,
      palabras: c?.palabras ?? "",
      mensaje: c?.mensaje ?? "",
      reglas,
      limite: limitePalabras(await planDeCuenta(t)),
      porDefecto: MENSAJE_POR_DEFECTO,
      enviados30: stats?.n ?? 0,
      ultimos,
    },
  });
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = (await request.json().catch(() => null)) as {
    supervisado?: unknown;
    comentarios?: { activos?: unknown; palabras?: unknown; mensaje?: unknown };
    regla?: { id?: unknown; palabra?: unknown; mensaje?: unknown; documentoUrl?: unknown };
    borrarRegla?: unknown;
  } | null;

  // Una palabra clave: crear o cambiar (con su mensaje y documento opcional) o borrar.
  if (b?.regla || typeof b?.borrarRegla === "string") {
    const t = auth.member.tenantId;
    const [c] = await db.select({ reglas: cerebros.comentariosReglas }).from(cerebros).where(eq(cerebros.tenantId, t)).limit(1);
    let reglas = (c?.reglas ?? []) as ReglaComentario[];
    if (typeof b.borrarRegla === "string") {
      reglas = reglas.filter((r) => r.id !== b.borrarRegla);
    } else if (b.regla) {
      const palabra = typeof b.regla.palabra === "string" ? b.regla.palabra.trim().toUpperCase().slice(0, 40) : "";
      if (!palabra) return NextResponse.json({ error: "Escribe la palabra clave" }, { status: 400 });
      const mensaje = typeof b.regla.mensaje === "string" ? b.regla.mensaje.trim().slice(0, 900) : "";
      const crudo = typeof b.regla.documentoUrl === "string" ? b.regla.documentoUrl.trim() : "";
      const url = crudo ? enlaceDocumentoValido(crudo) : "";
      if (url === null) return NextResponse.json({ error: "El enlace del documento tiene que empezar por https:// (máximo 500 caracteres)" }, { status: 400 });
      // Solo se respeta un id que ya existe en la cuenta; cualquier otro es una regla nueva.
      const id = typeof b.regla.id === "string" && reglas.some((r) => r.id === b.regla!.id) ? b.regla.id : crypto.randomUUID();
      const otra = reglas.find((r) => r.palabra === palabra && r.id !== id);
      if (otra) return NextResponse.json({ error: `La palabra ${palabra} ya está creada` }, { status: 400 });
      const existe = reglas.some((r) => r.id === id);
      if (!existe) {
        const limite = limitePalabras(await planDeCuenta(t));
        if (reglas.length >= limite) {
          return NextResponse.json({ error: `Tu plan incluye hasta ${limite} palabras clave. Mejora tu plan en «Mi plan» para añadir más.`, limite: true }, { status: 403 });
        }
      }
      const nueva: ReglaComentario = { id, palabra, mensaje, documentoUrl: url || null };
      reglas = existe ? reglas.map((r) => (r.id === id ? nueva : r)) : [...reglas, nueva];
    }
    await db
      .insert(cerebros)
      .values({ tenantId: t, comentariosReglas: reglas, comentariosPalabras: null, updatedBy: auth.member.id })
      .onConflictDoUpdate({ target: cerebros.tenantId, set: { comentariosReglas: reglas, comentariosPalabras: null, updatedAt: new Date(), updatedBy: auth.member.id } });
    return NextResponse.json({ ok: true, reglas });
  }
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
