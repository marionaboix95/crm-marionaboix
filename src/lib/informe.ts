import "server-only";
import { db } from "@/db";
import { citas, comentariosRespondidos, contacts, conversations, messages, tenants } from "@/db/schema";
import { and, eq, gte, isNotNull, sql } from "drizzle-orm";

/**
 * Informe semanal: lo que hizo el setter en los ultimos 7 dias. Se ve en el panel y cada
 * lunes llega un aviso con el resumen, para que el cliente vea el valor sin buscarlo.
 */

export interface InformeSemanal {
  desde: string;
  conversaciones: number;
  respuestas: number;
  seguimientos: number;
  contactosNuevos: number;
  agendas: number;
  comentarios: number;
}

export async function informeSemanal(tenantId: string, ahora = new Date()): Promise<InformeSemanal> {
  const desde = new Date(ahora.getTime() - 7 * 86_400_000);
  const [[ia], [seg], [nuevos], [ag], [com]] = await Promise.all([
    db
      .select({ conversaciones: sql<number>`count(distinct ${messages.conversationId})::int`, respuestas: sql<number>`count(*)::int` })
      .from(messages)
      .where(and(eq(messages.tenantId, tenantId), eq(messages.origin, "agent"), eq(messages.direction, "out"), gte(messages.createdAt, desde))),
    db
      .select({ n: sql<number>`coalesce(sum(${conversations.seguimientosEnviados}), 0)::int` })
      .from(conversations)
      .where(and(eq(conversations.tenantId, tenantId), isNotNull(conversations.seguimientoUltimoAt), gte(conversations.seguimientoUltimoAt, desde))),
    db.select({ n: sql<number>`count(*)::int` }).from(contacts).where(and(eq(contacts.tenantId, tenantId), gte(contacts.createdAt, desde))),
    db.select({ n: sql<number>`count(*)::int` }).from(citas).where(and(eq(citas.tenantId, tenantId), gte(citas.createdAt, desde), sql`${citas.estado} <> 'cancelada'`)),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(comentariosRespondidos)
      .where(and(eq(comentariosRespondidos.tenantId, tenantId), eq(comentariosRespondidos.estado, "enviado"), gte(comentariosRespondidos.createdAt, desde))),
  ]);
  return {
    desde: desde.toISOString(),
    conversaciones: ia?.conversaciones ?? 0,
    respuestas: ia?.respuestas ?? 0,
    seguimientos: seg?.n ?? 0,
    contactosNuevos: nuevos?.n ?? 0,
    agendas: ag?.n ?? 0,
    comentarios: com?.n ?? 0,
  };
}

/** Semana ISO ("2026-W51"). */
export function semanaIso(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dia = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dia);
  const inicio = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const n = Math.ceil(((t.getTime() - inicio.getTime()) / 86_400_000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(n).padStart(2, "0")}`;
}

/** Los lunes, un aviso por cuenta con el resumen de la semana (solo cuentas con actividad). */
export async function enviarInformesSemanales(ahora = new Date()): Promise<number> {
  if (ahora.getUTCDay() !== 1) return 0;
  const semana = semanaIso(ahora);
  const cuentas = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(and(eq(tenants.status, "activa"), sql`${tenants.informeSemana} is distinct from ${semana}`))
    .limit(200);
  let enviados = 0;
  const { avisarAdministradores } = await import("@/lib/recargas");
  for (const c of cuentas) {
    const marcada = await db
      .update(tenants)
      .set({ informeSemana: semana })
      .where(and(eq(tenants.id, c.id), sql`${tenants.informeSemana} is distinct from ${semana}`))
      .returning({ id: tenants.id });
    if (!marcada.length) continue;
    const i = await informeSemanal(c.id, ahora);
    if (i.respuestas === 0 && i.agendas === 0) continue;
    await avisarAdministradores(c.id, {
      title: "Tu semana con el setter de IA",
      body: `${i.conversaciones} conversaciones atendidas, ${i.agendas} ${i.agendas === 1 ? "llamada agendada" : "llamadas agendadas"} y ${i.seguimientos} seguimientos.`,
      url: "/#informe",
      tag: `informe-${semana}`,
      kind: "informe",
    });
    enviados++;
  }
  return enviados;
}
