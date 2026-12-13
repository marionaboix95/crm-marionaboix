import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { campanasLead } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/api-auth";
import { comprobarCampana } from "@/lib/lead-magnet-api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f-]{36}$/i;

/** Editar una campana (tambien activarla o pausarla). */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  const t = auth.member.tenantId;
  const [actual] = await db.select().from(campanasLead).where(and(eq(campanasLead.id, id), eq(campanasLead.tenantId, t))).limit(1);
  if (!actual) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  const cuerpo = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  // Solo cambiar si esta activa: se completa con lo que ya tenia.
  const completo = cuerpo && Object.keys(cuerpo).length === 1 && "activa" in cuerpo ? { ...actual, activa: cuerpo.activa } : cuerpo;
  const r = await comprobarCampana(t, completo, id);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  await db.update(campanasLead).set({ ...r.campana, updatedAt: new Date() }).where(and(eq(campanasLead.id, id), eq(campanasLead.tenantId, t)));
  // Si cambio el archivo, el viejo se borra del bucket.
  if (actual.archivoKey && actual.archivoKey !== r.campana.archivoKey) await borrarArchivo(actual.archivoKey);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  const [borrada] = await db
    .delete(campanasLead)
    .where(and(eq(campanasLead.id, id), eq(campanasLead.tenantId, auth.member.tenantId)))
    .returning({ archivoKey: campanasLead.archivoKey });
  if (!borrada) return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  if (borrada.archivoKey) await borrarArchivo(borrada.archivoKey);
  return NextResponse.json({ ok: true });
}

async function borrarArchivo(key: string) {
  try {
    const { deleteObject, storageConfigured } = await import("@/lib/storage");
    if (storageConfigured()) await deleteObject(key);
  } catch (err) {
    console.warn("[campanas] no se pudo borrar el archivo", err instanceof Error ? err.message : err);
  }
}
