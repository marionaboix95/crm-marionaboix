import "server-only";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import type { TeamMember } from "@/lib/team";
import { getConfig } from "@/lib/config";
import { EMBUDO_VACIO, type Embudo, type TipoEmbudo } from "@/lib/metricas-reglas";
import { tenants } from "@/db/schema";
import { eq } from "drizzle-orm";
import { PLANES_CATALOGO, MESES_PAGADOS_ANUAL, precioTrimestral } from "../../config/planes";
import { mapaCalendarios, objetivoDeCuenta } from "@/lib/tipo-llamada";
import { clavesDe, type ObjetivoCuenta } from "@/lib/tipo-llamada-reglas";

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
  ventas: { cantidad: number; importe: number; anterior: number; cantidadAnterior: number; moneda: string; sinAsignar: number };
  /** Bienvenidas (outbound) enviadas y respondidas cada dia del periodo. */
  bienvenidasPorDia: Array<{ dia: string; enviadas: number; respondidas: number }>;
  /** Objetivo de la cuenta y embudo de llamadas (call setting / closing). */
  llamadas: {
    objetivo: ObjetivoCuenta;
    vista: VistaLlamada;
    actual: EmbudoLlamadas;
    anterior: EmbudoLlamadas;
    /** Asistencia por tipo de llamada (citas con fecha en el periodo que ya pasaron). */
    asistencia: { setting: Llamadas; closing: Llamadas };
    sinResultado: SettingSinResultado[];
    /** Hay citas en calendarios sin marcar (solo cuentas con los dos objetivos). */
    calendariosSinMarcar: boolean;
  };
  /** Tu negocio: llamadas, velocidad y lo que cuesta el plan (para el retorno). */
  negocio: {
    llamadas: { actual: Llamadas; anterior: Llamadas };
    /** Mediana de minutos entre el primer mensaje del lead y la primera respuesta de la IA. */
    primeraRespuestaMin: { actual: number | null; anterior: number | null };
    /** Mediana de dias desde que empieza la conversacion hasta que agenda. */
    diasHastaAgendar: { actual: number | null; anterior: number | null };
    /** Euros al mes que paga por su plan (null = sin plan de pago o cortesia). */
    planMes: number | null;
  };
  /** Agendas creadas en el periodo (aunque la conversacion empezara antes). */
  agendasPeriodo: { actual: number; anterior: number };
}

/** Vista del panel segun la llamada: todo, solo call setting o solo closing. */
export type VistaLlamada = "todo" | "setting" | "closing";
export const VISTAS_LLAMADA: Array<{ id: VistaLlamada; nombre: string }> = [
  { id: "todo", nombre: "Todo" },
  { id: "setting", nombre: "Call setting" },
  { id: "closing", nombre: "Closing" },
];

/** Embudo de llamadas de las conversaciones del periodo (por objetivo). */
export interface EmbudoLlamadas {
  settingAgendado: number;
  settingHecho: number;
  /** Tras el setting, reservo en un calendario de closing (o el equipo marco «pasa al closer»). */
  pasoCloser: number;
  /** La IA lo marco cualificado por chat (objetivo closing). */
  cualificados: number;
  /** La IA lo descarto: no ocupo agenda del closer. */
  descartados: number;
  cierreAgendado: number;
  cierreHecho: number;
  pagaron: number;
}
export const EMBUDO_LLAMADAS_VACIO: EmbudoLlamadas = {
  settingAgendado: 0, settingHecho: 0, pasoCloser: 0, cualificados: 0, descartados: 0, cierreAgendado: 0, cierreHecho: 0, pagaron: 0,
};

/** Cita de call setting que ya paso y nadie marco como acabo. */
export interface SettingSinResultado {
  citaId: string;
  contactId: string;
  nombre: string;
  inicio: string;
}

/** Llamadas con fecha dentro del periodo que ya han pasado, por como acabaron. */
export interface Llamadas {
  realizadas: number;
  noAsistio: number;
  canceladas: number;
  /** Pasaron y nadie marco si se hizo o no. */
  sinMarcar: number;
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

const esVerdad = (x: unknown) => x === true || x === "t" || x === "true";
const porPeriodo = (fs: Fila[], actual: boolean) => fs.find((f) => esVerdad(f.actual) === actual);
const decimal = (x: unknown) => (x === null || x === undefined ? null : Math.round(Number(x) * 10) / 10);
function aLlamadas(f: Fila | undefined): Llamadas {
  return { realizadas: n(f?.realizadas), noAsistio: n(f?.no_asistio), canceladas: n(f?.canceladas), sinMarcar: n(f?.sin_marcar) };
}

/** Pasa la fila de SQL al embudo de la vista elegida. */
function aEmbudoLlamadas(f: Fila | undefined, vista: VistaLlamada): EmbudoLlamadas {
  if (!f) return { ...EMBUDO_LLAMADAS_VACIO };
  const base = {
    settingAgendado: n(f.s_ag),
    settingHecho: n(f.s_hecho),
    pasoCloser: n(f.s_closer),
    cualificados: n(f.c_cual),
    descartados: n(f.c_desc),
  };
  if (vista === "setting") return { ...base, cierreAgendado: n(f.s_closer), cierreHecho: n(f.s_cierre_hecho), pagaron: n(f.s_pago) };
  if (vista === "closing") return { ...base, cierreAgendado: n(f.c_ag), cierreHecho: n(f.c_hecho), pagaron: n(f.c_pago) };
  return { ...base, cierreAgendado: n(f.s_closer) + n(f.c_ag), cierreHecho: n(f.s_cierre_hecho) + n(f.c_hecho), pagaron: n(f.pagaron) };
}

/** Lo que paga al mes por su plan, segun el periodo. null si no paga (sin plan, cortesia, cancelada). */
function precioPlanMes(c: { plan: string; periodo: string; cortesia: boolean; estado: string } | undefined): number | null {
  if (!c || c.cortesia || !["activa", "impago", "pausada"].includes(c.estado)) return null;
  const p = PLANES_CATALOGO.find((x) => x.id === c.plan);
  if (!p) return null;
  if (c.periodo === "anual") return Math.round(((p.precio * MESES_PAGADOS_ANUAL) / 12) * 100) / 100;
  if (c.periodo === "trimestral") return Math.round((precioTrimestral(p) / 3) * 100) / 100;
  return p.precio;
}

export async function calcularResultados(member: TeamMember, dias: DiasResultados, tipo: TipoEmbudo, vistaPedida: VistaLlamada = "todo"): Promise<Resultados> {
  const [mapa, objetivo] = await Promise.all([mapaCalendarios(member.tenantId), objetivoDeCuenta(member.tenantId)]);
  // Con un solo objetivo no hay pestañas: la vista es la de su objetivo.
  const vista: VistaLlamada = objetivo === "ambos" ? vistaPedida : objetivo === "closing" ? "closing" : "setting";
  const clavesSetting = clavesDe(mapa, "setting");
  const clavesClosing = clavesDe(mapa, "closing");
  const clavesIgnorar = clavesDe(mapa, "ignorar");
  const porDefecto = objetivo === "call_setting" ? "setting" : objetivo === "closing" ? "closing" : null;
  // Tipo de cada cita: lo marcado para su calendario (id o nombre) o el objetivo unico.
  const enLista = (claves: string[]) =>
    claves.length
      ? sql`(coalesce(ci.calendario_id, '') in (${sql.join(claves.map((k) => sql`${k}`), sql`, `)}) or coalesce(ci.calendario, '') in (${sql.join(claves.map((k) => sql`${k}`), sql`, `)}))`
      : sql`false`;
  const tipoCita = sql`(case when ${enLista(clavesIgnorar)} then null when ${enLista(clavesSetting)} then 'setting' when ${enLista(clavesClosing)} then 'closing' else ${porDefecto}::text end)`;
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
    count(*) filter (where respondio or agendo) as respondieron,
    count(*) filter (where ia) as contesto_ia,
    count(*) filter (where (respondio and enlace_enviado_at is not null) or agendo) as propuesta,
    count(*) filter (where agendo) as agendados,
    count(*) filter (where pago and agendo) as pagaron,
    count(*) filter (where respondio and entrantes <= 2 and enlace_enviado_at is null and not agendo) as se_quedan,
    count(*) filter (where entrantes > 2) as continuadas`;

  const tid = sql`${member.tenantId}::uuid`;
  const citSql = sql`cit as (
      select ci.id, ci.contact_id, ci.created_at, ci.inicio, ci.estado, ci.resultado, ${tipoCita} as tipo
      from citas ci where ci.tenant_id = ${tid} and ci.contact_id is not null
    )`;
  const hayCita = (cond: ReturnType<typeof sql>) =>
    sql`exists (select 1 from cit where cit.contact_id = sel.contact_id and cit.created_at >= sel.created_at and ${cond})`;
  // Cierre directo: cita de closing sin ninguna de setting antes.
  const directo = sql`cit.tipo = 'closing' and not exists (select 1 from cit s where s.contact_id = cit.contact_id and s.tipo = 'setting' and s.created_at < cit.created_at)`;
  const trasSetting = sql`cit.tipo = 'closing' and exists (select 1 from cit s where s.contact_id = cit.contact_id and s.tipo = 'setting' and s.created_at < cit.created_at)`;

  const [periodos, bienvenidas, dia, canal, variantes, ventasR, sinAsignar, agendas, bienDia, llamadasR, respuestaR, hastaAgendaR, cuenta, embLlamadasR, asistTipoR, sinResultadoR, sinMarcarR] = await Promise.all([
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
        count(*) filter (where v.pagado_at < ${desdeIso}::timestamptz) as cantidad_anterior,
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
    db.execute(sql`${base}
      select to_char(date_trunc('day', created_at at time zone ${tz}), 'YYYY-MM-DD') as dia,
        count(*) as enviadas, count(*) filter (where respondio) as respondidas
      from conv where primera = 'out' and created_at >= ${desdeIso}::timestamptz group by 1 order by 1`),
    db.execute(sql`
      select (ci.inicio >= ${desdeIso}::timestamptz) as actual,
        count(*) filter (where ci.estado = 'realizada') as realizadas,
        count(*) filter (where ci.estado = 'no_asistio') as no_asistio,
        count(*) filter (where ci.estado = 'cancelada') as canceladas,
        count(*) filter (where ci.estado = 'confirmada') as sin_marcar
      from citas ci join contacts ct on ct.id = ci.contact_id
      where ci.inicio >= ${desdePrevIso}::timestamptz and ci.inicio < ${hastaIso}::timestamptz ${owner}
      group by 1`),
    db.execute(sql`
      select (c.created_at >= ${desdeIso}::timestamptz) as actual,
        percentile_cont(0.5) within group (order by extract(epoch from (r.created_at - pi.created_at)) / 60) as minutos
      from conversations c
        join contacts ct on ct.id = c.contact_id
        join lateral (select m.created_at from messages m where m.conversation_id = c.id and m.direction = 'in' order by m.created_at asc limit 1) pi on true
        join lateral (select m.created_at from messages m where m.conversation_id = c.id and m.direction = 'out' and m.origin = 'agent'
                      and m.created_at > pi.created_at order by m.created_at asc limit 1) r on true
      where c.provider <> 'simulador' and ct.source <> 'simulador'
        and c.created_at >= ${desdePrevIso}::timestamptz and c.created_at < ${hastaIso}::timestamptz ${owner}
      group by 1`),
    db.execute(sql`${base}
      select actual,
        percentile_cont(0.5) within group (order by extract(epoch from (pc.created_at - sel.created_at)) / 86400) as dias
      from sel
        join lateral (select ci.created_at from citas ci where ci.contact_id = sel.contact_id and ci.estado <> 'cancelada'
                      and ci.created_at >= sel.created_at order by ci.created_at asc limit 1) pc on true
      group by actual`),
    db.select({ plan: tenants.plan, periodo: tenants.periodo, cortesia: tenants.cortesia, estado: tenants.estadoPago })
      .from(tenants).where(eq(tenants.id, member.tenantId)).limit(1),
    db.execute(sql`${base}, ${citSql}
      select sel.actual,
        count(*) filter (where ${hayCita(sql`cit.tipo = 'setting' and cit.estado <> 'cancelada'`)}) as s_ag,
        count(*) filter (where ${hayCita(sql`cit.tipo = 'setting' and (cit.estado = 'realizada' or cit.resultado in ('pasa_closer', 'no_cualifica'))`)}) as s_hecho,
        count(*) filter (where ${hayCita(sql`cit.tipo = 'setting' and (cit.resultado = 'pasa_closer' or exists (
          select 1 from cit c2 where c2.contact_id = cit.contact_id and c2.tipo = 'closing' and c2.estado <> 'cancelada' and c2.created_at > cit.created_at))`)}) as s_closer,
        count(*) filter (where ${hayCita(sql`${trasSetting} and cit.estado = 'realizada'`)}) as s_cierre_hecho,
        count(*) filter (where sel.pago and ${hayCita(sql`cit.tipo = 'setting' and cit.estado <> 'cancelada'`)}) as s_pago,
        count(*) filter (where ct2.cualificado_at is not null and ct2.cualificado_at >= sel.created_at) as c_cual,
        count(*) filter (where ct2.descartado_at is not null and ct2.descartado_at >= sel.created_at) as c_desc,
        count(*) filter (where ${hayCita(sql`${directo} and cit.estado <> 'cancelada'`)}) as c_ag,
        count(*) filter (where ${hayCita(sql`${directo} and cit.estado = 'realizada'`)}) as c_hecho,
        count(*) filter (where sel.pago and ${hayCita(sql`${directo} and cit.estado <> 'cancelada'`)}) as c_pago,
        count(*) filter (where sel.pago and sel.agendo) as pagaron
      from sel join contacts ct2 on ct2.id = sel.contact_id
      group by sel.actual`),
    db.execute(sql`with ${citSql}
      select cit.tipo,
        count(*) filter (where cit.estado = 'realizada') as realizadas,
        count(*) filter (where cit.estado = 'no_asistio') as no_asistio,
        count(*) filter (where cit.estado = 'cancelada') as canceladas,
        count(*) filter (where cit.estado = 'confirmada' and cit.resultado is null) as sin_marcar
      from cit join contacts ct on ct.id = cit.contact_id
      where cit.inicio >= ${desdeIso}::timestamptz and cit.inicio < ${hastaIso}::timestamptz and cit.tipo is not null ${owner}
      group by cit.tipo`),
    db.execute(sql`with ${citSql}
      select cit.id, cit.contact_id, ct.name, cit.inicio
      from cit join contacts ct on ct.id = cit.contact_id
      where cit.tipo = 'setting' and cit.estado = 'confirmada' and cit.resultado is null
        and cit.inicio < now() - interval '1 hour' and cit.inicio >= now() - interval '30 days' ${owner}
        and not exists (select 1 from cit c2 where c2.contact_id = cit.contact_id and c2.tipo = 'closing' and c2.created_at > cit.created_at)
      order by cit.inicio desc limit 20`),
    objetivo === "ambos"
      ? db.execute(sql`with ${citSql} select count(*) as n from cit where cit.tipo is null and cit.created_at >= ${desdeIso}::timestamptz`)
      : Promise.resolve([{ n: 0 }]),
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
    ventas: { cantidad: n(v.cantidad), importe: n(v.importe), anterior: n(v.anterior), cantidadAnterior: n(v.cantidad_anterior), moneda: String(v.moneda ?? "EUR"), sinAsignar: n(filas(sinAsignar)[0]?.n) },
    agendasPeriodo: { actual: n(ag.actual), anterior: n(ag.anterior) },
    bienvenidasPorDia: filas(bienDia).map((f) => ({ dia: String(f.dia), enviadas: n(f.enviadas), respondidas: n(f.respondidas) })),
    llamadas: {
      objetivo,
      vista,
      actual: aEmbudoLlamadas(porPeriodo(filas(embLlamadasR), true), vista),
      anterior: aEmbudoLlamadas(porPeriodo(filas(embLlamadasR), false), vista),
      asistencia: {
        setting: aLlamadas(filas(asistTipoR).find((f) => f.tipo === "setting")),
        closing: aLlamadas(filas(asistTipoR).find((f) => f.tipo === "closing")),
      },
      sinResultado: filas(sinResultadoR).map((f) => ({
        citaId: String(f.id),
        contactId: String(f.contact_id),
        nombre: String(f.name ?? ""),
        inicio: new Date(String(f.inicio)).toISOString(),
      })),
      calendariosSinMarcar: n(filas(sinMarcarR)[0]?.n) > 0,
    },
    negocio: {
      llamadas: { actual: aLlamadas(porPeriodo(filas(llamadasR), true)), anterior: aLlamadas(porPeriodo(filas(llamadasR), false)) },
      primeraRespuestaMin: { actual: decimal(porPeriodo(filas(respuestaR), true)?.minutos), anterior: decimal(porPeriodo(filas(respuestaR), false)?.minutos) },
      diasHastaAgendar: { actual: decimal(porPeriodo(filas(hastaAgendaR), true)?.dias), anterior: decimal(porPeriodo(filas(hastaAgendaR), false)?.dias) },
      planMes: precioPlanMes(cuenta[0]),
    },
  };
}
