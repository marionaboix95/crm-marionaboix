import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { citas, contacts } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireMember } from "@/lib/api-auth";
import { canAccessContactId } from "@/lib/team";
import { citasEntre } from "@/lib/citas";

export const dynamic = "force-dynamic";

/** Citas de la cuenta activa entre `desde` y `hasta` (ISO); el asesor, solo las de sus contactos. */
export async function GET(request: NextRequest) {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const p = request.nextUrl.searchParams;
  const desde = new Date(p.get("desde") ?? "");
  const hasta = new Date(p.get("hasta") ?? "");
  if (Number.isNaN(desde.getTime()) || Number.isNaN(hasta.getTime()) || hasta <= desde) {
    return NextResponse.json({ error: "Fechas invalidas" }, { status: 400 });
  }
  if (hasta.getTime() - desde.getTime() > 62 * 86_400_000) {
    return NextResponse.json({ error: "Rango demasiado grande" }, { status: 400 });
  }
  return NextResponse.json({ citas: await citasEntre(auth.member, desde, hasta) });
}

/** Apuntar una cita a mano: { titulo, inicio, minutos, contactId?, notas? }. */
export async function POST(request: NextRequest) {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const titulo = typeof b?.titulo === "string" ? b.titulo.trim().slice(0, 200) : "";
  const inicio = new Date(typeof b?.inicio === "string" ? b.inicio : "");
  const minutos = typeof b?.minutos === "number" && b.minutos > 0 && b.minutos <= 480 ? b.minutos : 30;
  if (!titulo) return NextResponse.json({ error: "Falta el titulo" }, { status: 400 });
  if (Number.isNaN(inicio.getTime())) return NextResponse.json({ error: "Fecha invalida" }, { status: 400 });
  let contactId: string | null = null;
  if (typeof b?.contactId === "string" && b.contactId) {
    const [c] = await db.select({ id: contacts.id }).from(contacts)
      .where(and(eq(contacts.id, b.contactId), eq(contacts.tenantId, auth.member.tenantId))).limit(1);
    // Un asesor solo apunta citas a sus contactos (lo ajeno, 404).
    if (!c || !(await canAccessContactId(auth.member, c.id))) {
      return NextResponse.json({ error: "Contacto no encontrado" }, { status: 404 });
    }
    contactId = c.id;
  }
  const [cita] = await db
    .insert(citas)
    .values({
      tenantId: auth.member.tenantId,
      contactId,
      titulo,
      inicio,
      fin: new Date(inicio.getTime() + minutos * 60_000),
      origen: "manual",
      notas: typeof b?.notas === "string" ? b.notas.slice(0, 1000) : null,
    })
    .returning({ id: citas.id });
  return NextResponse.json({ ok: true, id: cita.id }, { status: 201 });
}
