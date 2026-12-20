import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { contacts, entregasLead } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { requireMember } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

/** Las ultimas personas que comentaron la palabra de una campana. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ entregas: [] });
  const filas = await db
    .select({
      id: entregasLead.id,
      autor: entregasLead.autorHandle,
      nombre: entregasLead.autorNombre,
      estado: entregasLead.estado,
      error: entregasLead.error,
      fecha: entregasLead.createdAt,
      entregado: entregasLead.entregadoAt,
      abierto: entregasLead.abiertoAt,
      contactoId: entregasLead.contactId,
      email: contacts.email,
      telefono: contacts.phone,
    })
    .from(entregasLead)
    .leftJoin(contacts, eq(contacts.id, entregasLead.contactId))
    .where(
      and(
        eq(entregasLead.campanaId, id),
        eq(entregasLead.tenantId, auth.member.tenantId),
        // Un asesor solo ve las entregas de sus contactos: el correo y el telefono de
        // los contactos ajenos no le corresponden (igual que en /ventas).
        auth.member.role === "admin" ? undefined : eq(contacts.ownerId, auth.member.id),
      ),
    )
    .orderBy(desc(entregasLead.createdAt))
    .limit(50);
  return NextResponse.json({ entregas: filas });
}
