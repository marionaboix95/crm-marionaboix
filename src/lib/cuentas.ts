import "server-only";
import { db } from "@/db";
import {
  agentConfigs,
  campanasLead,
  entregasLead,
  channelAccounts,
  contacts,
  messages,
  pipelineStages,
  pipelines,
  teamMembers,
  tenantMembers,
  tenants,
} from "@/db/schema";
import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";
import { costeEstimadoMes, inicioDeMes, planPorId } from "@/lib/planes";
import { ETAPAS_BASE } from "../../config/planes";
import { cuotaMensual } from "@/lib/multicuenta-reglas";
import { CHANNELS } from "@/lib/channels/types";

/**
 * Cuentas (espacios) de la plataforma. Spec: specs/goodwood/espacios-y-acceso.md.
 *
 * Crear una cuenta le deja a su propietaria un panel igual al de Mariona pero vacio:
 * el mismo pipeline de config/cliente.ts, el agente APAGADO en los tres canales y ningun
 * canal conectado. Su cerebro empieza en el prompt generico (nunca el de Mariona).
 */

function slugAleatorio(nombre: string): string {
  const base =
    nombre
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 30) || "cuenta";
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

/** Pipeline con el que nace una cuenta de cliente (config/planes.ts › ETAPAS_BASE). */
export async function crearPipelineBase(tenantId: string) {
  const [existe] = await db.select({ id: pipelines.id }).from(pipelines).where(eq(pipelines.tenantId, tenantId)).limit(1);
  if (existe) return;
  const [p] = await db
    .insert(pipelines)
    .values({ tenantId, name: "Setter Instagram", isDefault: true, order: 0 })
    .returning({ id: pipelines.id });
  await db.insert(pipelineStages).values(
    ETAPAS_BASE.map((e, i) => ({
      tenantId,
      pipelineId: p.id,
      key: e.clave,
      name: e.nombre,
      color: e.color,
      order: i,
      isWon: Boolean(e.ganada),
      isLost: Boolean(e.perdida),
      instruccion: e.instruccion,
    }))
  );
}

export async function crearCuenta(input: {
  nombre: string;
  propietariaId: string;
  plan?: string;
  acompanamiento?: boolean;
  cortesia?: boolean;
}): Promise<{ tenantId: string }> {
  const [cuenta] = await db
    .insert(tenants)
    .values({
      name: input.nombre.trim().slice(0, 120) || "Cuenta",
      slug: slugAleatorio(input.nombre),
      ownerId: input.propietariaId,
      plan: input.plan ?? "sin_plan",
      modalidad: input.acompanamiento ? "acompanado" : "autonomo",
      cortesia: input.cortesia ?? false,
      status: "activa",
    })
    .returning({ id: tenants.id });

  await db
    .insert(tenantMembers)
    .values({ tenantId: cuenta.id, userId: input.propietariaId, role: "propietaria", active: true })
    .onConflictDoNothing();

  await crearPipelineBase(cuenta.id);

  // Agente apagado en todos los canales hasta que la propietaria lo encienda.
  await db
    .insert(agentConfigs)
    .values(CHANNELS.map((channel) => ({ tenantId: cuenta.id, channel, enabled: false })))
    .onConflictDoNothing();

  return { tenantId: cuenta.id };
}

export interface FilaUsuarioAdmin {
  id: string;
  email: string;
  nombre: string | null;
  activo: boolean;
  esSuperadmin: boolean;
  debeCambiarClave: boolean;
  claveTemporalCaduca: string | null;
  ultimoAcceso: string | null;
  creado: string;
  cuentas: Array<{
    tenantId: string;
    nombre: string;
    rol: string;
    plan: string;
    acompanamiento: boolean;
    acompanamientoSolicitado: string | null;
    montaje: string | null;
    cortesia: boolean;
    estadoPago: string;
    precioMes: number;
    principal: string | null;
    cuentasExtra: number;
    estado: string;
    instagram: boolean;
    facebook: boolean;
    iaActiva: boolean;
    contactos: number;
    mensajesIaMes: number;
    limiteMes: number | null;
    costeEstimadoMes: number;
    /** Campanas de palabra clave activas y documentos entregados en 30 dias. */
    campanas: number;
    entregas30: number;
  }>;
}

/**
 * Lista para el panel de administradora. Solo datos de gestion (quien es, en que cuentas
 * esta, plan, si tiene canales e IA): NUNCA conversaciones ni contactos de los clientes,
 * solo cuantos hay (FR-043).
 */
export async function listarUsuariosAdmin(): Promise<FilaUsuarioAdmin[]> {
  const usuarios = await db.select().from(teamMembers).orderBy(asc(teamMembers.createdAt));
  const membresias = await db
    .select({
      userId: tenantMembers.userId,
      tenantId: tenantMembers.tenantId,
      rol: tenantMembers.role,
      nombre: tenants.name,
      plan: tenants.plan,
      modalidad: tenants.modalidad,
      solicitado: tenants.acompanamientoSolicitadoEn,
      montaje: tenants.montajeEstado,
      cortesia: tenants.cortesia,
      estadoPago: tenants.estadoPago,
      estado: tenants.status,
      principal: tenants.cuentaPrincipalId,
      cuentasExtra: tenants.cuentasExtra,
      periodo: tenants.periodo,
    })
    .from(tenantMembers)
    .innerJoin(tenants, eq(tenants.id, tenantMembers.tenantId))
    .where(eq(tenantMembers.active, true));

  const ids = [...new Set(membresias.map((m) => m.tenantId))];
  const canales = ids.length
    ? await db
        .select({ tenantId: channelAccounts.tenantId, platform: channelAccounts.platform })
        .from(channelAccounts)
        .where(and(inArray(channelAccounts.tenantId, ids), eq(channelAccounts.status, "active")))
    : [];
  const ia = ids.length
    ? await db
        .select({ tenantId: agentConfigs.tenantId })
        .from(agentConfigs)
        .where(and(inArray(agentConfigs.tenantId, ids), eq(agentConfigs.enabled, true)))
    : [];
  const conteos = ids.length
    ? await db
        .select({ tenantId: contacts.tenantId, n: sql<number>`count(*)::int` })
        .from(contacts)
        .where(inArray(contacts.tenantId, ids))
        .groupBy(contacts.tenantId)
    : [];

  const usoMes = ids.length
    ? await db
        .select({ tenantId: messages.tenantId, n: sql<number>`count(*)::int` })
        .from(messages)
        .where(
          and(
            inArray(messages.tenantId, ids),
            eq(messages.origin, "agent"),
            eq(messages.direction, "out"),
            gte(messages.createdAt, inicioDeMes())
          )
        )
        .groupBy(messages.tenantId)
    : [];

  // Campanas de lead magnet (si la tabla aun no existe, cero).
  const [campanas, entregas] = ids.length
    ? await Promise.all([
        db
          .select({ tenantId: campanasLead.tenantId, n: sql<number>`count(*)::int` })
          .from(campanasLead)
          .where(and(inArray(campanasLead.tenantId, ids), eq(campanasLead.activa, true)))
          .groupBy(campanasLead.tenantId)
          .catch(() => []),
        db
          .select({ tenantId: entregasLead.tenantId, n: sql<number>`count(${entregasLead.entregadoAt})::int` })
          .from(entregasLead)
          .where(and(inArray(entregasLead.tenantId, ids), gte(entregasLead.createdAt, new Date(Date.now() - 30 * 86_400_000))))
          .groupBy(entregasLead.tenantId)
          .catch(() => []),
      ])
    : [[], []];

  return usuarios.map((u) => ({
    id: u.id,
    email: u.email,
    nombre: u.name,
    activo: u.active,
    esSuperadmin: u.esSuperadmin,
    debeCambiarClave: u.debeCambiarClave,
    claveTemporalCaduca: u.claveTemporalCaduca?.toISOString() ?? null,
    ultimoAcceso: u.ultimoAcceso?.toISOString() ?? null,
    creado: u.createdAt.toISOString(),
    cuentas: membresias
      .filter((m) => m.userId === u.id)
      .map((m) => ({
        tenantId: m.tenantId,
        nombre: m.nombre,
        rol: m.rol,
        plan: m.plan,
        acompanamiento: m.modalidad === "acompanado",
        acompanamientoSolicitado: m.solicitado ? new Date(m.solicitado).toISOString() : null,
        montaje: m.montaje,
        cortesia: m.cortesia,
        estadoPago: m.estadoPago,
        // Cuota mensual real (plan + cuentas extra + acompanamiento, anual repartido); 0 en las adicionales.
        precioMes: m.principal
          ? 0
          : cuotaMensual({ plan: m.plan, periodo: m.periodo, cuentasExtra: m.cuentasExtra, acompanamiento: m.modalidad === "acompanado", cortesia: m.cortesia, estadoPago: m.estadoPago }),
        principal: m.principal ? membresias.find((x) => x.tenantId === m.principal)?.nombre ?? "otra cuenta" : null,
        cuentasExtra: m.cuentasExtra,
        estado: m.estado,
        instagram: canales.some((c) => c.tenantId === m.tenantId && c.platform === "instagram"),
        facebook: canales.some((c) => c.tenantId === m.tenantId && c.platform === "facebook"),
        iaActiva: ia.some((c) => c.tenantId === m.tenantId),
        contactos: conteos.find((c) => c.tenantId === m.tenantId)?.n ?? 0,
        mensajesIaMes: usoMes.find((c) => c.tenantId === m.tenantId)?.n ?? 0,
        limiteMes: planPorId(m.plan).mensajesMes,
        costeEstimadoMes: costeEstimadoMes(usoMes.find((c) => c.tenantId === m.tenantId)?.n ?? 0),
        campanas: campanas.find((c) => c.tenantId === m.tenantId)?.n ?? 0,
        entregas30: entregas.find((c) => c.tenantId === m.tenantId)?.n ?? 0,
      })),
  }));
}
