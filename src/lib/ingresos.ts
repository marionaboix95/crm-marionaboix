import "server-only";
import { db } from "@/db";
import { cobros, messages, recargasRespuestas, teamMembers, tenants } from "@/db/schema";
import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { planPorId } from "@/lib/planes";
import {
  NOMBRE_COBRO,
  RECOMPRAS,
  capacidadCuentas,
  cuotaMensual,
  respuestasDeExtras,
  type TipoCobro,
} from "@/lib/multicuenta-reglas";

/**
 * Panel de ingresos de la administradora: de donde sale el dinero (planes, cuentas extra,
 * respuestas extra, analisis, acompanamiento) y como usa cada cliente lo que paga.
 * Solo datos de gestion: nunca conversaciones ni contactos de los clientes.
 */

function rangoMes(mes: string): { desde: Date; hasta: Date } {
  const [a, m] = mes.split("-").map(Number);
  return { desde: new Date(Date.UTC(a, m - 1, 1)), hasta: new Date(Date.UTC(a, m, 1)) };
}

export function mesDe(fecha = new Date()): string {
  return `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, "0")}`;
}

function mesesAtras(mes: string, n: number): string[] {
  const [a, m] = mes.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => mesDe(new Date(Date.UTC(a, m - 1 - (n - 1 - i), 1))));
}

export interface ClienteIngresos {
  tenantId: string;
  nombre: string;
  email: string | null;
  plan: string;
  nombrePlan: string;
  periodo: string;
  estadoPago: string;
  cortesia: boolean;
  acompanamiento: boolean;
  cuentas: { usadas: number; total: number; extra: number; nombres: string[] };
  respuestas: { usadas: number; limite: number | null };
  cuotaMensual: number;
  cobradoMes: number;
  recomprasMes: { veces: number; importe: number };
  totalPagado: number;
  ultimaRecompra: string | null;
}

export async function informeIngresos(mes = mesDe()) {
  const { desde, hasta } = rangoMes(mes);
  const meses = mesesAtras(mes, 6);
  const inicioSerie = rangoMes(meses[0]).desde;

  const todas = await db
    .select({
      id: tenants.id,
      nombre: tenants.name,
      owner: tenants.ownerId,
      principal: tenants.cuentaPrincipalId,
      plan: tenants.plan,
      periodo: tenants.periodo,
      extra: tenants.cuentasExtra,
      estadoPago: tenants.estadoPago,
      cortesia: tenants.cortesia,
      modalidad: tenants.modalidad,
      status: tenants.status,
    })
    .from(tenants);
  const activas = todas.filter((t) => t.status === "activa");
  const principales = activas.filter((t) => !t.principal);
  const grupo = (id: string) => [id, ...activas.filter((t) => t.principal === id).map((t) => t.id)];

  const ownerIds = [...new Set(principales.map((p) => p.owner).filter((x): x is string => Boolean(x)))];
  const [duenas, usoMes, recargasMes, serie, porCuenta, ultimas] = await Promise.all([
    ownerIds.length ? db.select({ id: teamMembers.id, email: teamMembers.email }).from(teamMembers).where(inArray(teamMembers.id, ownerIds)) : [],
    db.select({ tenantId: messages.tenantId, n: sql<number>`count(*)::int` }).from(messages)
      .where(and(eq(messages.origin, "agent"), eq(messages.direction, "out"), gte(messages.createdAt, rangoMes(mesDe()).desde)))
      .groupBy(messages.tenantId),
    db.select({ tenantId: recargasRespuestas.tenantId, n: sql<number>`coalesce(sum(${recargasRespuestas.cantidad}),0)::int` }).from(recargasRespuestas)
      .where(and(eq(recargasRespuestas.mes, `${mesDe()}-01`), eq(recargasRespuestas.estado, "pagada")))
      .groupBy(recargasRespuestas.tenantId),
    db.select({ mes: sql<string>`to_char(${cobros.cobradoAt} at time zone 'UTC', 'YYYY-MM')`, tipo: cobros.tipo, total: sql<number>`sum(${cobros.importeCentimos})::int` })
      .from(cobros).where(and(gte(cobros.cobradoAt, inicioSerie), lt(cobros.cobradoAt, hasta)))
      .groupBy(sql`1`, cobros.tipo),
    db.select({
      tenantId: cobros.tenantId,
      total: sql<number>`sum(${cobros.importeCentimos})::int`,
      mes: sql<number>`coalesce(sum(${cobros.importeCentimos}) filter (where ${cobros.cobradoAt} >= ${desde.toISOString()}::timestamptz and ${cobros.cobradoAt} < ${hasta.toISOString()}::timestamptz), 0)::int`,
      recompraVeces: sql<number>`count(*) filter (where ${inArray(cobros.tipo, RECOMPRAS)} and ${cobros.importeCentimos} > 0 and ${cobros.cobradoAt} >= ${desde.toISOString()}::timestamptz and ${cobros.cobradoAt} < ${hasta.toISOString()}::timestamptz)::int`,
      recompraImporte: sql<number>`coalesce(sum(${cobros.importeCentimos}) filter (where ${inArray(cobros.tipo, RECOMPRAS)} and ${cobros.cobradoAt} >= ${desde.toISOString()}::timestamptz and ${cobros.cobradoAt} < ${hasta.toISOString()}::timestamptz), 0)::int`,
      ultimaRecompra: sql<string | null>`max(${cobros.cobradoAt}) filter (where ${inArray(cobros.tipo, RECOMPRAS)})`,
    }).from(cobros).groupBy(cobros.tenantId),
    db.select({ fecha: cobros.cobradoAt, tenantId: cobros.tenantId, tipo: cobros.tipo, concepto: cobros.concepto, importe: cobros.importeCentimos })
      .from(cobros).orderBy(desc(cobros.cobradoAt)).limit(60),
  ]);

  const n = (lista: Array<{ tenantId: string | null; n: number }>, id: string) => lista.find((x) => x.tenantId === id)?.n ?? 0;
  const nombreDe = (id: string | null) => todas.find((t) => t.id === id)?.nombre ?? "Cuenta borrada";
  // Los cobros de una cuenta adicional (no deberia haberlos) se suman a su principal.
  const principalDeId = (id: string | null) => todas.find((t) => t.id === id)?.principal ?? id;

  const clientes: ClienteIngresos[] = principales.map((p) => {
    const ids = grupo(p.id);
    const cap = capacidadCuentas(p.plan, p.extra, ids.length);
    const plan = planPorId(p.plan);
    const filas = porCuenta.filter((f) => principalDeId(f.tenantId) === p.id);
    const suma = (k: "total" | "mes" | "recompraVeces" | "recompraImporte") => filas.reduce((a, f) => a + Number(f[k] ?? 0), 0);
    const ultima = filas.map((f) => f.ultimaRecompra).filter(Boolean).sort().pop() ?? null;
    return {
      tenantId: p.id,
      nombre: p.nombre,
      email: duenas.find((d) => d.id === p.owner)?.email ?? null,
      plan: p.plan,
      nombrePlan: plan.nombre,
      periodo: p.periodo,
      estadoPago: p.estadoPago,
      cortesia: p.cortesia,
      acompanamiento: p.modalidad === "acompanado",
      cuentas: { usadas: ids.length, total: cap.total, extra: p.extra, nombres: ids.slice(1).map((id) => nombreDe(id)) },
      respuestas: {
        usadas: ids.reduce((a, id) => a + n(usoMes, id), 0),
        limite: plan.mensajesMes === null ? null : plan.mensajesMes + respuestasDeExtras(p.extra) + n(recargasMes, p.id),
      },
      cuotaMensual: cuotaMensual({ plan: p.plan, periodo: p.periodo, cuentasExtra: p.extra, acompanamiento: p.modalidad === "acompanado", cortesia: p.cortesia, estadoPago: p.estadoPago }),
      cobradoMes: suma("mes") / 100,
      recomprasMes: { veces: suma("recompraVeces"), importe: suma("recompraImporte") / 100 },
      totalPagado: suma("total") / 100,
      ultimaRecompra: ultima ? new Date(ultima).toISOString() : null,
    };
  });

  const tipos = Object.keys(NOMBRE_COBRO) as TipoCobro[];
  const delMes = serie.filter((s) => s.mes === mes);
  const porTipo = tipos
    .map((t) => ({ tipo: t, nombre: NOMBRE_COBRO[t], importe: (delMes.find((s) => s.tipo === t)?.total ?? 0) / 100 }))
    .filter((x) => x.importe !== 0);
  const cobradoMes = porTipo.reduce((a, x) => a + x.importe, 0);
  const recomprasMes = porTipo.filter((x) => RECOMPRAS.includes(x.tipo)).reduce((a, x) => a + x.importe, 0);

  return {
    mes,
    resumen: {
      cobradoMes,
      recomprasMes,
      vecesRecompra: clientes.reduce((a, c) => a + c.recomprasMes.veces, 0),
      mrr: Math.round(clientes.reduce((a, c) => a + c.cuotaMensual, 0) * 100) / 100,
      clientesPago: clientes.filter((c) => c.cuotaMensual > 0).length,
      enPrueba: clientes.filter((c) => c.estadoPago === "prueba").length,
      cuentasExtra: clientes.reduce((a, c) => a + (c.cortesia ? 0 : c.cuentas.extra), 0),
      porTipo,
    },
    serie: meses.map((m) => ({
      mes: m,
      total: serie.filter((s) => s.mes === m).reduce((a, s) => a + s.total, 0) / 100,
      porTipo: Object.fromEntries(serie.filter((s) => s.mes === m).map((s) => [s.tipo, s.total / 100])),
    })),
    clientes: clientes.sort((a, b) => b.cuotaMensual - a.cuotaMensual || b.totalPagado - a.totalPagado),
    ultimosCobros: ultimas.map((c) => ({
      fecha: c.fecha.toISOString(),
      cuenta: nombreDe(principalDeId(c.tenantId)),
      tipo: c.tipo,
      nombreTipo: NOMBRE_COBRO[c.tipo as TipoCobro] ?? c.tipo,
      concepto: c.concepto,
      importe: c.importe / 100,
    })),
  };
}

export type InformeIngresos = Awaited<ReturnType<typeof informeIngresos>>;
