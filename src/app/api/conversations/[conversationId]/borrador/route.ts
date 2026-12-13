import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { borradoresIa, conversations } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireMember } from "@/lib/api-auth";
import { canAccessContactId, type TeamMember } from "@/lib/team";
import { deliverMessage } from "@/lib/channels/deliver";

export const dynamic = "force-dynamic";

async function canAccessConversationId(member: TeamMember, conversationId: string): Promise<boolean> {
  const [c] = await db
    .select({ contactId: conversations.contactId })
    .from(conversations)
    .where(and(eq(conversations.id, conversationId), eq(conversations.tenantId, member.tenantId)))
    .limit(1);
  return Boolean(c) && (!c.contactId || (await canAccessContactId(member, c.contactId)));
}

async function pendiente(tenantId: string, conversationId: string) {
  const [b] = await db
    .select()
    .from(borradoresIa)
    .where(and(eq(borradoresIa.tenantId, tenantId), eq(borradoresIa.conversationId, conversationId), eq(borradoresIa.estado, "pendiente")))
    .limit(1);
  return b ?? null;
}

/** Borrador de la IA esperando revision en esta conversacion (modo supervisado). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ conversationId: string }> }) {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const { conversationId } = await params;
  if (!(await canAccessConversationId(auth.member, conversationId))) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const b = await pendiente(auth.member.tenantId, conversationId);
  return NextResponse.json({ borrador: b ? { id: b.id, texto: b.texto, fecha: b.createdAt } : null });
}

/** { accion: "enviar", texto? } envia el borrador (tal cual o editado); { accion: "descartar" } lo tira. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ conversationId: string }> }) {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const { conversationId } = await params;
  if (!(await canAccessConversationId(auth.member, conversationId))) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { accion?: unknown; texto?: unknown } | null;
  const b = await pendiente(auth.member.tenantId, conversationId);
  if (!b) return NextResponse.json({ error: "Ya no hay respuesta pendiente" }, { status: 404 });

  // Se reclama antes de enviar: dos personas pulsando a la vez no envian dos veces.
  const reclamado = await db
    .update(borradoresIa)
    .set({ estado: body?.accion === "enviar" ? "enviado" : "descartado", resueltoAt: new Date(), resueltoPor: auth.member.id })
    .where(and(eq(borradoresIa.id, b.id), eq(borradoresIa.estado, "pendiente")))
    .returning({ id: borradoresIa.id });
  if (!reclamado.length) return NextResponse.json({ error: "Otra persona ya la ha revisado" }, { status: 409 });
  if (body?.accion !== "enviar") return NextResponse.json({ ok: true });

  const texto = typeof body.texto === "string" && body.texto.trim() ? body.texto.trim().slice(0, 2000) : b.texto;
  const entrega = await deliverMessage(conversationId, { text: texto }, "agent");
  if (!entrega.ok) {
    await db.update(borradoresIa).set({ estado: "pendiente", resueltoAt: null, resueltoPor: null }).where(eq(borradoresIa.id, b.id));
    return NextResponse.json({ error: entrega.hint ?? entrega.error ?? "No se pudo enviar" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
