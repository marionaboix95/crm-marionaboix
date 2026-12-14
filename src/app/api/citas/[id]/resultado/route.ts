import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { activities, citas } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireMember } from "@/lib/api-auth";
import { canAccessContactId } from "@/lib/team";

export const dynamic = "force-dynamic";

/**
 * «¿Cómo ha ido el setting?»: el equipo marca como acabo una llamada de call setting
 * cuando el calendario no lo dice solo.
 *   pasa_closer  -> hecha, pasa al closer (cuenta en «pasó al closer»)
 *   no_cualifica -> hecha, no encaja (con el motivo en la nota)
 *   no_vino      -> no se presento
 *   volver_llamar-> hay que repetirla
 */
const RESULTADOS = {
  pasa_closer: { estado: "realizada", texto: "pasa al closer" },
  no_cualifica: { estado: "realizada", texto: "no cualifica" },
  no_vino: { estado: "no_asistio", texto: "no se presentó" },
  volver_llamar: { estado: "confirmada", texto: "hay que volver a llamar" },
} as const;

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const b = (await request.json().catch(() => null)) as { resultado?: unknown; nota?: unknown } | null;
  const clave = typeof b?.resultado === "string" && b.resultado in RESULTADOS ? (b.resultado as keyof typeof RESULTADOS) : null;
  if (!clave) return NextResponse.json({ error: "Resultado no válido" }, { status: 400 });
  const nota = typeof b?.nota === "string" ? b.nota.trim().slice(0, 500) : "";
  const [cita] = await db
    .select({ id: citas.id, contactId: citas.contactId })
    .from(citas)
    .where(and(eq(citas.id, id), eq(citas.tenantId, auth.member.tenantId)))
    .limit(1);
  if (!cita || (cita.contactId && !(await canAccessContactId(auth.member, cita.contactId)))) {
    return NextResponse.json({ error: "No encontrada" }, { status: 404 });
  }
  const r = RESULTADOS[clave];
  await db
    .update(citas)
    .set({ estado: r.estado, resultado: clave === "no_vino" ? null : clave, resultadoNota: nota || null, updatedAt: new Date() })
    .where(eq(citas.id, cita.id));
  if (cita.contactId) {
    await db.insert(activities).values({
      type: "note",
      description: `Resultado del call setting: ${r.texto}${nota ? `. ${nota}` : ""}`,
      contactId: cita.contactId,
      tenantId: auth.member.tenantId,
    });
  }
  return NextResponse.json({ ok: true });
}
