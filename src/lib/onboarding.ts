import "server-only";
import { db } from "@/db";
import { agentConfigs, cerebroDocumentos, cerebros, channelAccounts, conversations, messages, tenantMembers, tenants } from "@/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { PROVEEDOR_SIMULADOR } from "@/lib/simulador";

/**
 * Guia de inicio de una cuenta nueva: pasos en orden de importancia, cuales estan hechos
 * (se calcula con los datos reales de la cuenta) y cuales se pueden omitir.
 */
export const PRUEBAS_NECESARIAS = 3;

export interface Paso {
  id: "instagram" | "facebook" | "idioma" | "negocio" | "voz" | "objetivo" | "equipo" | "etapas" | "pruebas" | "activar";
  titulo: string;
  texto: string;
  enlace: string;
  boton: string;
  hecho: boolean;
  omitido: boolean;
  omitible: boolean;
  minutos: number;
  progreso?: string;
}

export interface EstadoInicio {
  pasos: Paso[];
  hechos: number;
  total: number;
  porcentaje: number;
  completada: boolean;
  puedeActivar: boolean;
  faltaParaActivar: string[];
}

type Flags = { equipo?: "omitido"; etapas?: "ok"; facebook?: "omitido"; completada?: boolean };

export async function leerFlags(tenantId: string): Promise<Flags> {
  const [t] = await db.select({ o: tenants.onboarding }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  return (t?.o ?? {}) as Flags;
}

export async function guardarFlag(tenantId: string, cambio: Partial<Flags>) {
  await db
    .update(tenants)
    .set({ onboarding: sql`${tenants.onboarding} || ${JSON.stringify(cambio)}::jsonb`, updatedAt: new Date() })
    .where(eq(tenants.id, tenantId));
}

export async function estadoInicio(tenantId: string): Promise<EstadoInicio> {
  const flags = await leerFlags(tenantId);
  const [canales, [cerebro], [docs], [equipo], [pruebas], agentes] = await Promise.all([
    db.select({ platform: channelAccounts.platform }).from(channelAccounts)
      .where(and(eq(channelAccounts.tenantId, tenantId), eq(channelAccounts.status, "active"))),
    db.select({ idioma: cerebros.idioma, negocio: cerebros.negocio, instrucciones: cerebros.instrucciones, objetivo: cerebros.objetivo, enlaceSetting: cerebros.enlaceSetting, enlaceClosing: cerebros.enlaceClosing }).from(cerebros).where(eq(cerebros.tenantId, tenantId)).limit(1),
    db.select({ n: sql<number>`count(*)::int` }).from(cerebroDocumentos).where(eq(cerebroDocumentos.tenantId, tenantId)),
    db.select({ n: sql<number>`count(*)::int` }).from(tenantMembers).where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.active, true))),
    db.select({ n: sql<number>`count(distinct ${conversations.id})::int` })
      .from(conversations)
      .innerJoin(messages, and(eq(messages.conversationId, conversations.id), eq(messages.direction, "out")))
      .where(and(eq(conversations.tenantId, tenantId), eq(conversations.provider, PROVEEDOR_SIMULADOR))),
    db.select({ channel: agentConfigs.channel }).from(agentConfigs)
      .where(and(eq(agentConfigs.tenantId, tenantId), eq(agentConfigs.enabled, true), inArray(agentConfigs.channel, ["instagram", "facebook"]))),
  ]);
  const plataformas = new Set(canales.map((c) => c.platform));
  const ig = plataformas.has("instagram");
  const fb = plataformas.has("facebook");
  const idioma = Boolean(cerebro?.idioma);
  const negocio = (cerebro?.negocio ?? "").trim().length >= 80 || (docs?.n ?? 0) > 0;
  const voz = (cerebro?.instrucciones ?? "").trim().length >= 80;
  const objetivoElegido = cerebro?.objetivo ?? "call_setting";
  const conEnlace = (v: string | null | undefined) => /^https:\/\//.test((v ?? "").trim());
  const objetivo =
    (objetivoElegido === "closing" || conEnlace(cerebro?.enlaceSetting)) &&
    (objetivoElegido === "call_setting" || conEnlace(cerebro?.enlaceClosing));
  const nPruebas = pruebas?.n ?? 0;
  const activo = agentes.length > 0;

  const pasos: Paso[] = [
    { id: "instagram", titulo: "Conecta tu Instagram", texto: "La cuenta profesional donde te escriben tus clientes.", enlace: "/settings#canales", boton: "Conectar", hecho: ig, omitido: false, omitible: false, minutos: 3 },
    { id: "facebook", titulo: "Conecta tu Facebook", texto: "Tu página de Facebook, para contestar también por Messenger.", enlace: "/settings#canales", boton: "Conectar", hecho: fb, omitido: flags.facebook === "omitido", omitible: true, minutos: 2 },
    { id: "idioma", titulo: "Elige el idioma de tu setter", texto: "En qué idioma escribe tu IA a tus clientes (español, catalán, inglés, francés o alemán) y si cambia al idioma de quien le escribe. El panel sigue en español.", enlace: "/cerebro#idioma", boton: "Elegir idioma", hecho: idioma, omitido: false, omitible: false, minutos: 1 },
    { id: "negocio", titulo: "Sube la información de tu negocio", texto: "Qué vendes, a quién, precios orientativos y preguntas frecuentes. Puedes pegar texto o subir PDF y Word.", enlace: "/cerebro", boton: "Ir al cerebro", hecho: negocio, omitido: false, omitible: false, minutos: 15 },
    { id: "voz", titulo: "Enséñale cómo hablas tú", texto: "La IA analiza tus conversaciones reales de Instagram y Facebook y te propone cómo hablas. Si quieres, sube también transcripciones de tus llamadas.", enlace: "/cerebro#estilo", boton: "Analizar mis conversaciones", hecho: voz, omitido: false, omitible: false, minutos: 7 },
    { id: "objetivo", titulo: "Elige a qué llamada lleva tu setter", texto: "Llamada de conocimiento (call setting) o llamada de venta (closing), con tu enlace para reservar.", enlace: "/cerebro", boton: "Elegir objetivo", hecho: objetivo, omitido: false, omitible: false, minutos: 3 },
    { id: "equipo", titulo: "Añade a tu equipo", texto: "Las personas que van a ver las conversaciones y hacer las llamadas.", enlace: "/settings#equipo", boton: "Añadir personas", hecho: (equipo?.n ?? 0) > 1, omitido: flags.equipo === "omitido", omitible: true, minutos: 3 },
    { id: "etapas", titulo: "Revisa las etapas de tu pipeline", texto: "Ya tienes unas etapas de base. Déjalas como están o adáptalas a tu proceso.", enlace: "/pipeline", boton: "Personalizar", hecho: flags.etapas === "ok", omitido: false, omitible: false, minutos: 3 },
    { id: "pruebas", titulo: `Haz ${PRUEBAS_NECESARIAS} conversaciones de prueba`, texto: "Escríbele como si fueras un cliente y corrige en el cerebro lo que no te guste.", enlace: "/simulador", boton: "Abrir el simulador", hecho: nPruebas >= PRUEBAS_NECESARIAS, omitido: false, omitible: false, minutos: 15, progreso: `${Math.min(nPruebas, PRUEBAS_NECESARIAS)} de ${PRUEBAS_NECESARIAS}` },
    { id: "activar", titulo: "Activa tu setter", texto: "A partir de aquí contesta solo en Instagram y Facebook. Puedes pausarlo cuando quieras.", enlace: "/inicio", boton: "Activar", hecho: activo, omitido: false, omitible: false, minutos: 1 },
  ];

  const faltaParaActivar: string[] = [];
  if (!ig && !fb) faltaParaActivar.push("conectar Instagram o Facebook");
  if (!idioma) faltaParaActivar.push("el idioma de tu setter");
  if (!negocio) faltaParaActivar.push("la información del negocio");
  if (!voz) faltaParaActivar.push("cómo hablas");
  if (!objetivo) faltaParaActivar.push("el objetivo de la llamada con su enlace");
  if (nPruebas < PRUEBAS_NECESARIAS) faltaParaActivar.push(`${PRUEBAS_NECESARIAS} conversaciones de prueba`);

  const hechos = pasos.filter((p) => p.hecho || p.omitido).length;
  return {
    pasos,
    hechos,
    total: pasos.length,
    porcentaje: Math.round((hechos / pasos.length) * 100),
    completada: Boolean(flags.completada) || activo,
    puedeActivar: faltaParaActivar.length === 0,
    faltaParaActivar,
  };
}

/** Enciende el agente en los canales conectados (Instagram y/o Facebook). */
/** Apaga la IA en Instagram y Facebook (se vuelve a encender con activarSetter). */
export async function pausarSetter(tenantId: string): Promise<void> {
  for (const channel of ["instagram", "facebook"] as const) {
    await db
      .update(agentConfigs)
      .set({ enabled: false, updatedAt: new Date() })
      .where(and(eq(agentConfigs.tenantId, tenantId), eq(agentConfigs.channel, channel)));
  }
}

export async function activarSetter(tenantId: string): Promise<string[]> {
  const canales = await db.select({ platform: channelAccounts.platform }).from(channelAccounts)
    .where(and(eq(channelAccounts.tenantId, tenantId), eq(channelAccounts.status, "active")));
  const activar = [...new Set(canales.map((c) => c.platform))].filter((p) => p === "instagram" || p === "facebook");
  for (const channel of activar) {
    await db
      .insert(agentConfigs)
      .values({ tenantId, channel, enabled: true })
      .onConflictDoUpdate({ target: [agentConfigs.tenantId, agentConfigs.channel], set: { enabled: true, updatedAt: new Date() } });
  }
  if (activar.length) await guardarFlag(tenantId, { completada: true });
  return activar;
}
