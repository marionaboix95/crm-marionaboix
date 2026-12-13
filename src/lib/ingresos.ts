import "server-only";
import { db } from "@/db";
import { cobros, messages, recargasRespuestas, teamMembers, tenants } from "@/db/schema";
import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { inicioDeMes, planPorId } from "@/lib/planes";
import { catalogoProductos, nombreProducto } from "@/lib/productos-venta";
import { limitesConsulta, puntosSerie, rangoVentas, type RangoVentas } from "@/lib/ventas-periodo";
import { PLANES_CATALOGO } from "../../config/planes";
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

export function mesDe(fecha = new Date()): string {
  return `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, "0")}`;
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
  cobradoPeriodo: number;
  recomprasPeriodo: { veces: number; importe: number };
  totalPagado: number;
  ultimaRecompra: string | null;
}

export async function informeIngresos(rango: RangoVentas = rangoVentas("mes")) {
  const { desde, hasta } = limitesConsulta(rango);
  const puntos = puntosSerie(rango);
  const formato = rango.paso === "dia" ? "YYYY-MM-DD" : "YYYY-MM";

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
  const [duenas, usoMes, recargasMes, serie, porCuenta, ultimas, porProducto] = await Promise.all([
    ownerIds.length ? db.select({ id: teamMembers.id, email: teamMembers.email }).from(teamMembers).where(inArray(teamMembers.id, ownerIds)) : [],
    db.select({ tenantId: messages.tenantId, n: sql<number>`count(*)::int` }).from(messages)
      .where(and(eq(messages.origin, "agent"), eq(messages.direction, "out"), gte(messages.createdAt, inicioDeMes())))
      .groupBy(messages.tenantId),
    db.select({ tenantId: recargasRespuestas.tenantId, n: sql<number>`coalesce(sum(${recargasRespuestas.cantidad}),0)::int` }).from(recargasRespuestas)
      .where(and(eq(recargasRespuestas.mes, `${mesDe()}-01`), eq(recargasRespuestas.estado, "pagada")))
      .groupBy(recargasRespuestas.tenantId),
    db.select({
      punto: sql<string>`to_char(${cobros.cobradoAt} at time zone 'UTC', ${formato})`,
      tipo: cobros.tipo,
      total: sql<number>`sum(${cobros.importeCentimos})::int`,
      unidades: sql<number>`count(*) filter (where ${cobros.importeCentimos} > 0)::int`,
    })
      .from(cobros).where(and(gte(cobros.cobradoAt, desde), lt(cobros.cobradoAt, hasta)))
      .groupBy(sql`1`, cobros.tipo),
    db.select({
      tenantId: cobros.tenantId,
      total: sql<number>`sum(${cobros.importeCentimos})::int`,
      periodo: sql<number>`coalesce(sum(${cobros.importeCentimos}) filter (where ${cobros.cobradoAt} >= ${desde.toISOString()}::timestamptz and ${cobros.cobradoAt} < ${hasta.toISOString()}::timestamptz), 0)::int`,
      recompraVeces: sql<number>`count(*) filter (where ${inArray(cobros.tipo, RECOMPRAS)} and ${cobros.importeCentimos} > 0 and ${cobros.cobradoAt} >= ${desde.toISOString()}::timestamptz and ${cobros.cobradoAt} < ${hasta.toISOString()}::timestamptz)::int`,
      recompraImporte: sql<number>`coalesce(sum(${cobros.importeCentimos}) filter (where ${inArray(cobros.tipo, RECOMPRAS)} and ${cobros.cobradoAt} >= ${desde.toISOString()}::timestamptz and ${cobros.cobradoAt} < ${hasta.toISOString()}::timestamptz), 0)::int`,
      ultimaRecompra: sql<string | null>`max(${cobros.cobradoAt}) filter (where ${inArray(cobros.tipo, RECOMPRAS)})`,
    }).from(cobros).groupBy(cobros.tenantId),
    db.select({ id: cobros.id, fecha: cobros.cobradoAt, tenantId: cobros.tenantId, tipo: cobros.tipo, producto: cobros.producto, concepto: cobros.concepto, importe: cobros.importeCentimos, ref: cobros.stripeRef })
      .from(cobros).where(and(gte(cobros.cobradoAt, desde), lt(cobros.cobradoAt, hasta))).orderBy(desc(cobros.cobradoAt)).limit(300),
    db.select({
      producto: sql<string>`coalesce(${cobros.producto}, ${cobros.tipo})`,
      total: sql<number>`sum(${cobros.importeCentimos})::int`,
      unidades: sql<number>`count(*) filter (where ${cobros.importeCentimos} > 0)::int`,
    }).from(cobros).where(and(gte(cobros.cobradoAt, desde), lt(cobros.cobradoAt, hasta))).groupBy(sql`1`),
  ]);

  const n = (lista: Array<{ tenantId: string | null; n: number }>, id: string) => lista.find((x) => x.tenantId === id)?.n ?? 0;
  const nombreDe = (id: string | null) => todas.find((t) => t.id === id)?.nombre ?? "Cuenta borrada";
  // Los cobros de una cuenta adicional (no deberia haberlos) se suman a su principal.
  const principalDeId = (id: string | null) => todas.find((t) => t.id === id)?.principal ?? id;

  const emailDe = (id: string | null) => {
    const owner = todas.find((t) => t.id === id)?.owner;
    return duenas.find((d) => d.id === owner)?.email ?? null;
  };
  // Clientes con el producto contratado ahora (planes, cuentas extra y acompanamiento).
  const vigente = (t: (typeof todas)[number]) => !t.cortesia && ["activa", "prueba", "impago"].includes(t.estadoPago);
  const activosDe = (id: string): number | null => {
    const periodo = id.endsWith("_anual") ? "anual" : id.endsWith("_trimestral") ? "trimestral" : "mensual";
    const base = id.replace(/_(anual|trimestral)$/, "");
    const mismoPeriodo = (t: (typeof todas)[number]) => (t.periodo || "mensual") === periodo;
    if (base === "cuenta_extra") return principales.filter((t) => vigente(t) && mismoPeriodo(t)).reduce((a, t) => a + t.extra, 0);
    if (base === "acompanamiento") return principales.filter((t) => t.modalidad === "acompanado").length;
    if (PLANES_CATALOGO.some((p) => p.id === base)) return principales.filter((t) => vigente(t) && t.plan === base && mismoPeriodo(t)).length;
    return null;
  };

  const clientes: ClienteIngresos[] = principales.map((p) => {
    const ids = grupo(p.id);
    const cap = capacidadCuentas(p.plan, p.extra, ids.length);
    const plan = planPorId(p.plan);
    const filas = porCuenta.filter((f) => principalDeId(f.tenantId) === p.id);
    const suma = (k: "total" | "periodo" | "recompraVeces" | "recompraImporte") => filas.reduce((a, f) => a + Number(f[k] ?? 0), 0);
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
      cobradoPeriodo: suma("periodo") / 100,
      recomprasPeriodo: { veces: suma("recompraVeces"), importe: suma("recompraImporte") / 100 },
      totalPagado: suma("total") / 100,
      ultimaRecompra: ultima ? new Date(ultima).toISOString() : null,
    };
  });

  const tipos = Object.keys(NOMBRE_COBRO) as TipoCobro[];
  const porTipo = tipos
    .map((t) => {
      const filas = serie.filter((x) => x.tipo === t);
      return {
        tipo: t,
        nombre: NOMBRE_COBRO[t],
        importe: filas.reduce((a, x) => a + x.total, 0) / 100,
        unidades: filas.reduce((a, x) => a + x.unidades, 0),
      };
    })
    .filter((x) => x.importe !== 0 || x.unidades > 0);
  const vendido = porTipo.reduce((a, x) => a + x.importe, 0);
  const recompras = porTipo.filter((x) => RECOMPRAS.includes(x.tipo)).reduce((a, x) => a + x.importe, 0);
  const ventas = porTipo.reduce((a, x) => a + x.unidades, 0);

  return {
    rango,
    resumen: {
      vendido,
      ventas,
      ticketMedio: ventas ? Math.round((vendido / ventas) * 100) / 100 : 0,
      recompras,
      vecesRecompra: clientes.reduce((a, c) => a + c.recomprasPeriodo.veces, 0),
      mrr: Math.round(clientes.reduce((a, c) => a + c.cuotaMensual, 0) * 100) / 100,
      clientesPago: clientes.filter((c) => c.cuotaMensual > 0).length,
      enPrueba: clientes.filter((c) => c.estadoPago === "prueba").length,
      cuentasExtra: clientes.reduce((a, c) => a + (c.cortesia ? 0 : c.cuentas.extra), 0),
      porTipo,
    },
    serie: puntos.map((pt) => ({
      punto: pt,
      total: serie.filter((x) => x.punto === pt).reduce((a, x) => a + x.total, 0) / 100,
    })),
    productos: catalogoProductos().map((pr) => {
      const v = porProducto.find((x) => x.producto === pr.id);
      return {
        ...pr,
        vendido: (v?.total ?? 0) / 100,
        unidades: v?.unidades ?? 0,
        activos: activosDe(pr.id),
      };
    }),
    clientes: clientes.sort((a, b) => b.cuotaMensual - a.cuotaMensual || b.totalPagado - a.totalPagado),
    ultimosCobros: ultimas.map((c) => ({
      id: c.id,
      fecha: c.fecha.toISOString(),
      cuenta: nombreDe(principalDeId(c.tenantId)),
      email: emailDe(principalDeId(c.tenantId)),
      tipo: c.tipo,
      nombreTipo: NOMBRE_COBRO[c.tipo as TipoCobro] ?? c.tipo,
      producto: nombreProducto(c.producto, NOMBRE_COBRO[c.tipo as TipoCobro] ?? "Otro"),
      concepto: c.concepto,
      importe: c.importe / 100,
      // Referencia corta de la factura de Stripe (para buscarla alli).
      ref: (c.ref.startsWith("devolucion:") ? c.ref.slice(11) : c.ref.split(":")[0]).replace(/^(in|re)_/, "").slice(-10).toUpperCase(),
    })),
  };
}

export type InformeIngresos = Awaited<ReturnType<typeof informeIngresos>>;
