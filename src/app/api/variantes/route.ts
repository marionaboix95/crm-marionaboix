import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { variantesIa } from "@/db/schema";
import { requireAdmin, requireMember } from "@/lib/api-auth";
import { listarVariantes } from "@/lib/variantes";
import { MENSAJE_SIN_TEST, validarReparto } from "@/lib/variantes-reglas";
import { variantesPermitidas } from "@/lib/limites";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const [variantes, permitidas] = await Promise.all([listarVariantes(auth.member.tenantId), variantesPermitidas(auth.member.tenantId)]);
  return NextResponse.json({ variantes, permitidas });
}

/** Nueva variante: { nombre, instrucciones, porcentaje }. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const nombre = typeof b?.nombre === "string" ? b.nombre.trim().slice(0, 80) : "";
  const instrucciones = typeof b?.instrucciones === "string" ? b.instrucciones.trim().slice(0, 8000) : "";
  const porcentaje = typeof b?.porcentaje === "number" ? Math.round(b.porcentaje) : 50;
  if (!nombre) return NextResponse.json({ error: "Ponle un nombre (p. ej. «Bienvenida más corta»)" }, { status: 400 });
  if (!instrucciones) return NextResponse.json({ error: "Escribe qué cambia en esta versión" }, { status: 400 });
  const actuales = await listarVariantes(auth.member.tenantId);
  const permitidas = await variantesPermitidas(auth.member.tenantId);
  if (permitidas === 0) return NextResponse.json({ error: MENSAJE_SIN_TEST }, { status: 403 });
  if (actuales.filter((v) => v.activa).length >= permitidas) {
    return NextResponse.json({ error: `Tu plan permite ${permitidas} ${permitidas === 1 ? "variante activa" : "variantes activas"} a la vez. Pausa o borra una, o mejora tu plan.` }, { status: 403 });
  }
  const error = validarReparto([...actuales, { id: "nueva", porcentaje, activa: true }]);
  if (error) return NextResponse.json({ error }, { status: 400 });
  const [v] = await db
    .insert(variantesIa)
    .values({ tenantId: auth.member.tenantId, nombre, instrucciones, porcentaje })
    .returning();
  return NextResponse.json({ ok: true, variante: v }, { status: 201 });
}
