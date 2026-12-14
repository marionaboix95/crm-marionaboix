import "server-only";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import type { TeamMember } from "@/lib/team";
import { getConfig } from "@/lib/config";
import { EMBUDO_VACIO, type Embudo, type TipoEmbudo } from "@/lib/metricas-reglas";

/**
 * Panel de resultados del usuario: embudo por conversaciones (todos / outbound / inbound),
 * tasa de la IA, bienvenidas, serie diaria, ventas y test A/B. Compara con el periodo
 * anterior de la misma duracion. Reglas y diagnostico en src/lib/metricas-reglas.ts.
 */

export const DIAS_RESULTADOS = [7, 30, 90] as const;
export type DiasResultados = (typeof DIAS_RESULTADOS)[number];

export interface Resultados {
  dias: DiasResultados;
  tipo: TipoEmbudo;
  actual: Embudo;
  anterior: Embudo;
  bienvenidas: Embudo;
  porDia: Array<{ dia: string; entraron: number; respondieron: number; agendados: number }>;
  porCanal: Array<{ canal: string; entraron: number; agendados: number }>;
  variantes: Array<{ id: string; entraron: number; respondieron: number; agendados: number; pagaron: number }>;
  ventas: { cantidad: number; importe: number; anterior: number; moneda: string; sinAsignar: number };
  /** Agendas creadas en el periodo (aunque la conversacion empezara antes). */
  agendasPeriodo: { actual: number; anterior: number };
}

type Fila = Record<string, unknown>;
const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const filas = (r: unknown): Fila[] => (Array.isArray(r) ? (r as Fila[]) : ((r as { rows?: Fila[] })?.rows ?? []));

function aEmbudo(f: Fila | undefined): Embudo {
  if (!f) return { ...EMBUDO_VACIO };
  return {
    entraron: n(f.entraron),
    respondieron: n(f.respondieron),
    contestoIa: n(f.contesto_ia),
    propuesta: n(f.propuesta),
    agendados: n(f.agendados),
    pagaron: n(f.pagaron),
    seQuedan: n(f.se_quedan),
    continuadas: n(f.continuadas),
  };
}

export async function calcularResultados(member: TeamMember, dias: DiasResultados, tipo: TipoEmbudo): Promise<Resultados> {
  const ahora = new Date();
  const desde = new Date(ahora.getTime() - dias * 86_400_000);
  const desdePrev = new Date(desde.getTime() - dias * 86_400_000);
  const [hastaIso, desdeIso, desdePrevIso] = [ahora.toISOString(), desde.toISOString(), desdePrev.toISOString()];
  const tz = getConfig().zonaHoraria || "UTC";
  const owner =
    member.role === "admin"
      ? sql`and ct.tenant_id = ${member.tenantId}::uuid`
      : sql`and ct.tenant_id = ${member.tenantId}::uuid and ct.owner_id = ${member.id}::uuid`;

  // Una fila por conversacion empezada desde el inicio del periodo anterior, con todo lo
  // que hace falta para los dos periodos.
  const base = sql`
    with conv as (
      select c.id, c.contact_id, c.channel, c.created_at, c.variante_id, c.enlace_enviado_at,
        fo.direction as primera,
        fo.created_at as primera_salida_at,
        (select count(*) from messages mi where mi.conversation_id = c.id and mi.direction = 'in') as entrantes,
        exists (select 1 from messages mi where mi.conversation_id = c.id and mi.direction = 'in'
                and (fo2.created_at is null or mi.created_at > fo2.created_at)) as respondio,
        exists (select 1 from messages ma where ma.conversation_id = c.id and ma.direction = 'out' and ma.origin = 'agent') as ia,
        exists (select 1 from citas ci where ci.contact_id = c.contact_id and ci.estado <> 'cancelada' and ci.created_at >= c.created_at) as agendo,
        exists (select 1 from ventas v where v.contact_id = c.contact_id and v.estado = 'pagada' and v.pagado_at >= c.created_at) as pago
      from conversations c
        join contacts ct on ct.id = c.contact_id
        left join lateral (select m.direction, m.created_at from messages m where m.conversation_id = c.id order by m.created_at asc limit 1) fo on true
        left join lateral (select m.created_at from messages m where m.conversation_id = c.id and m.direction = 'out' order by m.created_at asc limit 1) fo2 on true
      where c.provider <> 'simulador' and ct.source <> 'simulador'
        and c.created_at >= ${desdePrevIso}::timestamptz and c.created_at < ${hastaIso}::timestamptz ${owner}
    ),
    sel as (
      select *, (created_at >= ${desdeIso}::timestamptz) as actual
      from conv
      where ${tipo === "outbound" ? sql`primera = 'out'` : tipo === "inbound" ? sql`coalesce(primera, 'in') = 'in'` : sql`true`}
    )`;

  const embudoSql = sql`
    count(*) as entraron,
    count(*) filter (where respondio) as respondieron,
    count(*) filter (where ia) as contesto_ia,
    count(*) filter (where respondio and (enlace_enviado_at is not null or agendo)) as propuesta,
    count(*) filter (where agendo) as agendados,
    count(*) filter (where pago and agendo) as pagaron,
    count(*) filter (where respondio and entrantes <= 2 and enlace_enviado_at is null and not agendo) as se_quedan,
    count(*) filter (where entrantes > 2) as continuadas`;

  const [periodos, bienvenidas, dia, canal, variantes, ventasR, sinAsignar, agendas] = await Promise.all([
    db.execute(sql`${base} select actual, ${embudoSql} from sel group by actual`),
    db.execute(sql`${base} select ${embudoSql} from conv where primera = 'out' and created_at >= ${desdeIso}::timestamptz`),
    db.execute(sql`${base}
      select to_char(date_trunc('day', created_at at time zone ${tz}), 'YYYY-MM-DD') as dia,
        count(*) as entraron, count(*) filter (where respondio) as respondieron, count(*) filter (where agendo) as agendados
      from sel where actual group by 1 order by 1`),
    db.execute(sql`${base}
      select channel as canal, count(*) as entraron, count(*) filter (where agendo) as agendados
      from sel where actual group by 1 order by 2 desc`),
    db.execute(sql`${base}
      select variante_id as id, count(*) as entraron, count(*) filter (where respondio) as respondieron,
        count(*) filter (where agendo) as agendados, count(*) filter (where pago and agendo) as pagaron
      from conv where variante_id is not null group by 1 order by 1`),
    db.execute(sql`
      select
        count(*) filter (where v.pagado_at >= ${desdeIso}::timestamptz) as cantidad,
        coalesce(sum(v.importe) filter (where v.pagado_at >= ${desdeIso}::timestamptz), 0) as importe,
        coalesce(sum(v.importe) filter (where v.pagado_at < ${desdeIso}::timestamptz), 0) as anterior,
        coalesce(max(v.moneda), 'EUR') as moneda
      from ventas v join contacts ct on ct.id = v.contact_id
      where v.estado = 'pagada' and v.pagado_at >= ${desdePrevIso}::timestamptz ${owner}`),
    member.role === "admin"
      ? db.execute(sql`select count(*) as n from ventas where tenant_id = ${member.tenantId}::uuid and contact_id is null and estado = 'pagada'`)
      : Promise.resolve([{ n: 0 }]),
    db.execute(sql`
      select count(*) filter (where ci.created_at >= ${desdeIso}::timestamptz) as actual,
        count(*) filter (where ci.created_at < ${desdeIso}::timestamptz) as anterior
      from citas ci join contacts ct on ct.id = ci.contact_id
      where ci.estado <> 'cancelada' and ci.created_at >= ${desdePrevIso}::timestamptz ${owner}`),
  ]);

  const p = filas(periodos);
  const v = filas(ventasR)[0] ?? {};
  const ag = filas(agendas)[0] ?? {};
  return {
    dias,
    tipo,
    actual: aEmbudo(p.find((f) => f.actual === true || f.actual === "t")),
    anterior: aEmbudo(p.find((f) => f.actual === false || f.actual === "f")),
    bienvenidas: aEmbudo(filas(bienvenidas)[0]),
    porDia: filas(dia).map((f) => ({ dia: String(f.dia), entraron: n(f.entraron), respondieron: n(f.respondieron), agendados: n(f.agendados) })),
    porCanal: filas(canal).map((f) => ({ canal: String(f.canal), entraron: n(f.entraron), agendados: n(f.agendados) })),
    variantes: filas(variantes).map((f) => ({ id: String(f.id), entraron: n(f.entraron), respondieron: n(f.respondieron), agendados: n(f.agendados), pagaron: n(f.pagaron) })),
    ventas: { cantidad: n(v.cantidad), importe: n(v.importe), anterior: n(v.anterior), moneda: String(v.moneda ?? "EUR"), sinAsignar: n(filas(sinAsignar)[0]?.n) },
    agendasPeriodo: { actual: n(ag.actual), anterior: n(ag.anterior) },
  };
}
