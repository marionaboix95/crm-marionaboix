import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { dispositivosConfianza } from "@/db/schema";
import { createClient } from "@/lib/supabase/server";
import { COOKIE_DISPOSITIVO, leerCookieDispositivo } from "@/lib/dispositivo";

export const dynamic = "force-dynamic";

async function usuario() {
  const { data } = await (await createClient()).auth.getUser();
  return data?.user ?? null;
}

/** Mis dispositivos de confianza (Seguridad). */
export async function GET(request: NextRequest) {
  const u = await usuario();
  if (!u) return NextResponse.json({ error: "Sin sesión" }, { status: 401 });
  const actual = await leerCookieDispositivo(request.cookies.get(COOKIE_DISPOSITIVO)?.value, u.id);
  const filas = await db
    .select()
    .from(dispositivosConfianza)
    .where(and(eq(dispositivosConfianza.userId, u.id), gt(dispositivosConfianza.caducaEn, new Date())))
    .orderBy(desc(dispositivosConfianza.ultimoUso));
  return NextResponse.json({
    dispositivos: filas.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      creado: f.creadoEn,
      caduca: f.caducaEn,
      esEste: f.id === actual?.d,
    })),
  });
}

/**
 * Quitar un dispositivo (o todos con { todos: true }): volvera a pedir el codigo.
 * No se borra la fila: se da por caducada. Asi la persona sigue constando como alguien
 * que ya tuvo dispositivos y el siguiente navegador no entra como «primer dispositivo»
 * sin codigo (ver /api/seguridad/dispositivo, accion empezar).
 */
export async function DELETE(request: NextRequest) {
  const u = await usuario();
  if (!u) return NextResponse.json({ error: "Sin sesión" }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { id?: string; todos?: boolean };
  const caducar = { caducaEn: new Date() };
  if (b.todos) {
    await db.update(dispositivosConfianza).set(caducar).where(eq(dispositivosConfianza.userId, u.id));
  } else if (typeof b.id === "string" && /^[0-9a-f-]{36}$/i.test(b.id)) {
    await db
      .update(dispositivosConfianza)
      .set(caducar)
      .where(and(eq(dispositivosConfianza.id, b.id), eq(dispositivosConfianza.userId, u.id)));
  }
  return NextResponse.json({ ok: true });
}
