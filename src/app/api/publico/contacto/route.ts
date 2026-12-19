import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { activities, contacts } from "@/db/schema";
import { and, eq, gte } from "drizzle-orm";
import { resolveDefaultTenantId } from "@/lib/tenants";

export const dynamic = "force-dynamic";

/**
 * Formulario "Habla con nosotros" de la web (acompanamiento y dudas). Cada solicitud
 * entra como contacto en el CRM de la cuenta principal, con fuente "web". Publico: lo
 * frenan un campo trampa, limites de longitud y un maximo por correo y por hora.
 */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

const recientes = new Map<string, number[]>();
function demasiadas(ip: string): boolean {
  const ahora = Date.now();
  // Ruta publica: sin esta poda el mapa crece con cada IP distinta y nunca se vacia.
  if (recientes.size > 2000) {
    for (const [clave, tiempos] of recientes) {
      if (!tiempos.some((t) => ahora - t < 3600_000)) recientes.delete(clave);
    }
    if (recientes.size > 2000) recientes.clear();
  }
  const lista = (recientes.get(ip) ?? []).filter((t) => ahora - t < 3600_000);
  lista.push(ahora);
  recientes.set(ip, lista);
  return lista.length > 5;
}

export async function POST(request: NextRequest) {
  const responder = (cuerpo: object, status = 200) => NextResponse.json(cuerpo, { status, headers: CORS });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const t = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  // Campo trampa: los robots lo rellenan; a ellos se les dice que todo bien.
  if (t(body?.web, 200)) return responder({ ok: true });

  const nombre = t(body?.nombre, 120);
  const email = t(body?.email, 160).toLowerCase();
  const instagram = t(body?.instagram, 80);
  const interes = t(body?.interes, 60);
  const mensaje = t(body?.mensaje, 1500);
  if (!nombre) return responder({ error: "Falta tu nombre" }, 400);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return responder({ error: "Revisa tu correo" }, 400);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "?";
  if (demasiadas(ip)) return responder({ error: "Demasiados envios. Prueba mas tarde." }, 429);

  const tenantId = await resolveDefaultTenantId();
  if (!tenantId) return responder({ error: "No disponible" }, 503);
  const [repetido] = await db
    .select({ id: contacts.id })
    .from(contacts)
    .where(
      and(
        eq(contacts.tenantId, tenantId),
        eq(contacts.email, email),
        gte(contacts.createdAt, new Date(Date.now() - 86_400_000))
      )
    )
    .limit(1);
  if (repetido) return responder({ ok: true });

  const notas = [
    interes && `Interes: ${interes}`,
    instagram && `Instagram: ${instagram}`,
    mensaje && `Mensaje: ${mensaje}`,
  ]
    .filter(Boolean)
    .join("\n");
  const ahora = new Date();
  const [c] = await db
    .insert(contacts)
    .values({
      tenantId,
      name: nombre,
      email,
      source: "web",
      score: 0,
      notes: notas || null,
      createdAt: ahora,
      updatedAt: ahora,
    })
    .returning({ id: contacts.id });
  await db.insert(activities).values({
    type: "note",
    description: `Solicitud desde la web de Settervia${interes ? ` (${interes})` : ""}`,
    contactId: c.id,
    tenantId,
    createdAt: ahora,
  });
  return responder({ ok: true });
}
