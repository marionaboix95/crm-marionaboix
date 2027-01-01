import { NextRequest, NextResponse } from "next/server";
import { emitContactCreated } from "@/lib/contacts/events";
import { db } from "@/db";
import { contacts } from "@/db/schema";
import { requireMember } from "@/lib/api-auth";

// Tope por llamada: sin el, una sola peticion con millones de filas bloquea el
// servidor y llena la base de la cuenta.
const MAX_CONTACTOS_IMPORTACION = 5000;

function texto(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

export async function POST(request: NextRequest) {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalido" }, { status: 400 });
  }
  const { contacts: contactList } = body;

  if (!Array.isArray(contactList) || contactList.length === 0) {
    return NextResponse.json(
      { error: "Se requiere un array de contactos" },
      { status: 400 }
    );
  }
  if (contactList.length > MAX_CONTACTOS_IMPORTACION) {
    return NextResponse.json(
      { error: `Como maximo ${MAX_CONTACTOS_IMPORTACION} contactos por importacion` },
      { status: 413 }
    );
  }

  const results = {
    imported: 0,
    failed: 0,
    errors: [] as string[],
  };

  const now = new Date();

  for (const [i, raw] of contactList.entries()) {
    const contact = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const name = texto(contact.name, 200);
    if (!name) {
      results.failed++;
      results.errors.push(`Fila ${i + 1}: contacto sin nombre`);
      continue;
    }

    try {
      const [created] = await db
        .insert(contacts)
        .values({
          tenantId: auth.member.tenantId,
          ownerId: auth.member.role === "admin" ? null : auth.member.id,
          name,
          email: texto(contact.email, 320),
          phone: texto(contact.phone, 50),
          company: texto(contact.company, 200),
          source: texto(contact.source, 50) ?? "import",
          score: Number.isInteger(contact.score) ? (contact.score as number) : 0,
          notes: texto(contact.notes, 5000),
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: contacts.id, name: contacts.name, source: contacts.source, tenantId: contacts.tenantId });
      await emitContactCreated(created.tenantId, created.id, { name: created.name, source: created.source });
      results.imported++;
    } catch {
      // Sin el mensaje de la base: no se ensenan detalles internos al usuario.
      results.failed++;
      results.errors.push(`Fila ${i + 1}: no se pudo importar ${name}`);
    }
  }

  return NextResponse.json(results, {
    status: results.failed > 0 ? 207 : 201,
  });
}
