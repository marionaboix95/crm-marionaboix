import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uuid,
  unique,
  primaryKey,
  date,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/** Calendario adicional con condicion (Cerebro > Objetivo). */
export interface EnlaceExtra {
  nombre: string;
  enlace: string;
  cuando: string;
}

/** Respuestas de cualificacion que guarda la IA (objetivo closing). */
export interface Cualificacion {
  situacion?: string;
  objetivo?: string;
  obstaculo?: string;
  importancia?: string;
  invertir?: "si" | "no";
  motivo?: string;
}

export const contacts = pgTable("contacts", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  company: text("company"),
  source: text("source").notNull().default("otro"),
  score: integer("score").notNull().default(0),
  notes: text("notes"),
  tags: text("tags")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  /**
   * Campos definidos por el cliente en config/cliente.ts (`contacto.campos`):
   * { clave: valor }. Validados contra la config en src/lib/config/campos.ts.
   */
  customFields: jsonb("custom_fields").notNull().default(sql`'{}'::jsonb`),
  /** Resumen del lead escrito por el agente (tool resumen_lead), con su fecha. */
  aiSummary: text("ai_summary"),
  aiSummaryAt: timestamp("ai_summary_at", { withTimezone: true }),
  /** Codigo corto para el enlace de agenda (utm_content=sv_<ref>): une la reserva con el chat. */
  ref: text("ref"),
  /** Cualificacion por chat (objetivo closing), la marca la IA: situacion, objetivo, obstaculo, importancia, invertir. */
  cualificacion: jsonb("cualificacion").$type<Cualificacion | null>(),
  cualificadoAt: timestamp("cualificado_at", { withTimezone: true }),
  /** La IA lo descarto (no quiere invertir o no encaja): no ocupa agenda del closer. */
  descartadoAt: timestamp("descartado_at", { withTimezone: true }),
  aiEnabled: boolean("ai_enabled").notNull().default(true),
  needsHuman: boolean("needs_human").notNull().default(false),
  needsHumanReason: text("needs_human_reason"),
  needsHumanAt: timestamp("needs_human_at", { withTimezone: true }),
  /**
   * Propietario: el asesor a cargo. Es la clave de visibilidad (un asesor ve solo lo
   * suyo) y lo que dispara la automatizacion `contact.assigned`. Se asigna desde la
   * ficha o por el agente (tool `asignar_asesor`); siempre via `assignContact`.
   */
  ownerId: uuid("owner_id").references(() => teamMembers.id, {
    onDelete: "set null",
  }),
  assignedAt: timestamp("assigned_at", { withTimezone: true }),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const agentJobs = pgTable("agent_jobs", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  contactId: text("contact_id")
    .notNull()
    .references(() => contacts.id, { onDelete: "cascade" }),
  conversationId: text("conversation_id").references(() => conversations.id, {
    onDelete: "cascade",
  }),
  status: text("status").notNull().default("pending"),
  processAfter: timestamp("process_after", { withTimezone: true }).notNull(),
  triggerMessageId: text("trigger_message_id"),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  attempts: integer("attempts").notNull().default(0),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const pipelines = pgTable("pipelines", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  isDefault: boolean("is_default").notNull().default(false),
  order: integer("order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const pipelineStages = pgTable(
  "pipeline_stages",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    pipelineId: text("pipeline_id")
      .notNull()
      .references(() => pipelines.id, { onDelete: "cascade" }),
    /**
     * Clave estable de la etapa en config/cliente.ts (`pipeline.etapas[].clave`). La
     * usa `sincronizarPipeline` para reconocer la etapa aunque cambie el nombre, y el
     * agente para moverla por clave. NULL = etapa creada a mano desde la UI.
     */
    key: text("key"),
    name: text("name").notNull(),
    order: integer("order").notNull(),
    color: text("color").notNull().default("#64748b"),
    isWon: boolean("is_won").notNull().default(false),
    isLost: boolean("is_lost").notNull().default(false),
    /** Cuando pasa un contacto a esta etapa: se lo dice al agente de IA en el contexto. */
    instruccion: text("instruccion"),
    /** A que llamada pertenece la etapa: ambas | setting | closing (closing se pinta aparte). */
    llamada: text("llamada").notNull().default("ambas"),
  },
  (t) => [unique("pipeline_stages_pipeline_key").on(t.pipelineId, t.key)]
);

export const deals = pgTable("deals", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  value: integer("value").notNull().default(0),
  stageId: text("stage_id")
    .notNull()
    .references(() => pipelineStages.id),
  contactId: text("contact_id")
    .notNull()
    .references(() => contacts.id, { onDelete: "cascade" }),
  expectedClose: timestamp("expected_close", { withTimezone: true }),
  probability: integer("probability").notNull().default(0),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const activities = pgTable("activities", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  description: text("description").notNull(),
  contactId: text("contact_id")
    .notNull()
    .references(() => contacts.id, { onDelete: "cascade" }),
  dealId: text("deal_id").references(() => deals.id),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const crmSettings = pgTable(
  "crm_settings",
  {
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    value: text("value").notNull(),
  },
  (t) => [primaryKey({ name: "crm_settings_tenant_key_pk", columns: [t.tenantId, t.key] })]
);

// Mensajes de TODOS los canales (antes `whatsapp_messages`). `external_id` es el id del
// proveedor y la clave de idempotencia del webhook via el indice unico (provider, external_id).
// `meta_message_id`, `from_phone` y `to_phone` son legacy del flujo Meta directo.
export const messages = pgTable("messages", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  contactId: text("contact_id").references(() => contacts.id, { onDelete: "cascade" }),
  conversationId: text("conversation_id").references(() => conversations.id, {
    onDelete: "cascade",
  }),
  channel: text("channel").notNull().default("whatsapp"),
  provider: text("provider").notNull().default("meta"),
  direction: text("direction").notNull(),
  /** Salientes: agent | human | template | webhook. Entrantes: null. Lo usan los reportes. */
  origin: text("origin"),
  type: text("type").notNull().default("text"),
  body: text("body"),
  externalId: text("external_id"),
  metaMessageId: text("meta_message_id"),
  templateName: text("template_name"),
  status: text("status").notNull().default("received"),
  errorMessage: text("error_message"),
  rawPayload: jsonb("raw_payload"),
  fromPhone: text("from_phone"),
  toPhone: text("to_phone"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  readAt: timestamp("read_at", { withTimezone: true }),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const whatsappTemplates = pgTable("whatsapp_templates", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  language: text("language").notNull().default("es"),
  category: text("category").notNull(),
  components: jsonb("components").notNull(),
  status: text("status").notNull().default("PENDING"),
  metaTemplateId: text("meta_template_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Multi-tenancy (Fase 1 WhatsApp Coexistence). RLS y tenant_members -> Fase 2.
export const tenants = pgTable("tenants", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  /** Usuario propietario de la cuenta (team_members.id). */
  ownerId: uuid("owner_id"),
  /** sin_plan | ... (FR-041) */
  plan: text("plan").notNull().default("sin_plan"),
  /** activa | suspendida */
  status: text("status").notNull().default("activa"),
  /** Perfil de Zernio de la cuenta (las redes de cada cuenta viven en su perfil). */
  zernioProfileId: text("zernio_profile_id"),
  /** autonomo | acompanado = tiene contratado el servicio de acompanamiento (aparte del plan). */
  modalidad: text("modalidad").notNull().default("autonomo"),
  /** Analisis de conversaciones comprados (recargas) y aun sin usar. */
  /** Montaje express: null | pagado | hecho. */
  montajeEstado: text("montaje_estado"),
  montajePagadoAt: timestamp("montaje_pagado_at", { withTimezone: true }),
  recargaAuto: boolean("recarga_auto").notNull().default(false),
  recargaTopeMes: integer("recarga_tope_mes").notNull().default(1),
  /** Ultimo aviso de uso mandado: "AAAA-MM:80" o "AAAA-MM:100". */
  avisoUso: text("aviso_uso"),
  /** Ultima semana con informe semanal ("AAAA-Www"). */
  informeSemana: text("informe_semana"),
  analisisExtra: integer("analisis_extra").notNull().default(0),
  /** Cuenta adicional: id de la cuenta principal (la que paga y comparte respuestas). null = principal. */
  cuentaPrincipalId: uuid("cuenta_principal_id"),
  /** Cuentas extra pagadas o regaladas (ademas de las incluidas en el plan). */
  cuentasExtra: integer("cuentas_extra").notNull().default(0),
  /** mensual | trimestral | anual (periodo de la suscripcion del plan). */
  periodo: text("periodo").notNull().default("mensual"),
  /** Guia de inicio: pasos omitidos o confirmados a mano ({ equipo, etapas, completada }). */
  onboarding: jsonb("onboarding").notNull().default(sql`'{}'::jsonb`),
  /** Secreto de la URL del webhook de GoHighLevel para las citas (null = sin conectar). */
  ghlWebhookSecreto: text("ghl_webhook_secreto"),
  /** Secreto de la URL de avisos de ventas (Hotmart, Stripe, GoHighLevel). */
  ventasWebhookSecreto: text("ventas_webhook_secreto"),
  /** Suscripcion de Stripe del servicio de acompanamiento (distinta de la del plan). */
  stripeAcompanamientoId: text("stripe_acompanamiento_id"),
  /** Cuando pidio desde la app una llamada para el acompanamiento (null = no lo ha pedido). */
  acompanamientoSolicitadoEn: timestamp("acompanamiento_solicitado_en", { withTimezone: true }),
  /** true = plan regalado por la plataforma: no se le cobra ni se le bloquea por pago. */
  cortesia: boolean("cortesia").notNull().default(false),
  cortesiaNota: text("cortesia_nota"),
  /** sin_suscripcion | prueba | activa | impago | pausada | cancelada */
  estadoPago: text("estado_pago").notNull().default("sin_suscripcion"),
  pagoFallidoDesde: timestamp("pago_fallido_desde", { withTimezone: true }),
  /** Ultimo aviso de cobro fallido mandado: "0" | "3" | "7" | "12" | "14" (cancelada). Nulo al cobrar. */
  avisoImpago: text("aviso_impago"),
  /** Cuando se le ofrecio pasar a pago trimestral (tras el primer cobro mensual). */
  ofertaTrimestralEn: timestamp("oferta_trimestral_en", { withTimezone: true }),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  suscripcionHasta: timestamp("suscripcion_hasta", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * A que cuentas entra cada usuario y con que rol en cada una.
 * propietaria | administrador -> ven todo en la cuenta; equipo -> solo lo asignado;
 * lectura -> solo ve.
 */
export const tenantMembers = pgTable(
  "tenant_members",
  {
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => teamMembers.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("equipo"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.userId] })]
);

// Una fila por numero de WhatsApp conectado. `phone_number_id` es la clave de
// routing entrante; `access_token` es texto plano en Fase 1 (solo server-side).
export const whatsappAccounts = pgTable("whatsapp_accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  phoneNumberId: text("phone_number_id").notNull().unique(),
  wabaId: text("waba_id"),
  displayPhone: text("display_phone"),
  accessToken: text("access_token"),
  status: text("status").notNull().default("active"),
  connectedAt: timestamp("connected_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ============================================================
// Multicanal via Zernio (Instagram DM + Facebook Messenger + WhatsApp)
// ============================================================

// Una fila por cuenta social conectada. `zernioAccountId` es la clave de routing
// entrante, el equivalente de `whatsappAccounts.phoneNumberId` en el flujo Meta directo.
export const channelAccounts = pgTable("channel_accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  provider: text("provider").notNull().default("zernio"),
  platform: text("platform").notNull(),
  zernioAccountId: text("zernio_account_id").unique(),
  zernioProfileId: text("zernio_profile_id"),
  username: text("username"),
  displayName: text("display_name"),
  /** phone_number_id | page_id | ig_business_id, segun la plataforma. */
  externalRef: text("external_ref"),
  status: text("status").notNull().default("active"),
  connectedAt: timestamp("connected_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// El hilo real. Un contacto puede tener varias: WhatsApp e Instagram no se mezclan.
export const conversations = pgTable(
  "conversations",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
    contactId: text("contact_id").references(() => contacts.id, {
      onDelete: "cascade",
    }),
    accountId: uuid("account_id").references(() => channelAccounts.id, {
      onDelete: "set null",
    }),
    channel: text("channel").notNull(),
    provider: text("provider").notNull().default("zernio"),
    /** conversationId de Zernio, o `legacy:<contactId>` para los hilos previos. */
    externalId: text("external_id").notNull(),
    /** Telefono E.164 | IGSID | PSID. */
    participantId: text("participant_id"),
    participantName: text("participant_name"),
    participantHandle: text("participant_handle"),
    participantPicture: text("participant_picture"),
    status: text("status").notNull().default("active"),
    unreadCount: integer("unread_count").notNull().default(0),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
    lastMessageBody: text("last_message_body"),
    lastDirection: text("last_direction"),
    /**
     * Ventana de 24h materializada del lado del servidor. La politica de Meta no se
     * puede delegar al cliente, que es donde hoy se calcula (ChatPanel.tsx).
     */
    lastInboundAt: timestamp("last_inbound_at", { withTimezone: true }),
    aiEnabled: boolean("ai_enabled").notNull().default(true),
    needsHuman: boolean("needs_human").notNull().default(false),
    needsHumanReason: text("needs_human_reason"),
    needsHumanAt: timestamp("needs_human_at", { withTimezone: true }),
    /** Seguimientos automaticos mandados desde el ultimo mensaje del lead (`seguimientoRef`). */
    seguimientosEnviados: integer("seguimientos_enviados").notNull().default(0),
    seguimientoRef: timestamp("seguimiento_ref", { withTimezone: true }),
    seguimientoUltimoAt: timestamp("seguimiento_ultimo_at", { withTimezone: true }),
    /** Primera vez que se mando el enlace de agenda en este hilo (metricas «Enlace enviado»). */
    enlaceEnviadoAt: timestamp("enlace_enviado_at", { withTimezone: true }),
    /** Version de la IA que atiende el hilo (test A/B): "base" o el id de variantes_ia. */
    varianteId: text("variante_id"),
    /** Campos ctwa_* y meta_ad_* de Zernio: de que anuncio vino el lead. */
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("conversations_provider_external_key").on(t.provider, t.externalId),
  ]
);

// Identidad por canal. Reemplaza a `contacts.phone` como clave de deduplicacion:
// Instagram usa IGSID y Messenger PSID, no hay telefono.
export const contactIdentities = pgTable(
  "contact_identities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    channel: text("channel").notNull(),
    externalId: text("external_id").notNull(),
    handle: text("handle"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("contact_identities_tenant_channel_external_key").on(
      t.tenantId,
      t.channel,
      t.externalId
    ),
  ]
);

// Un agente distinto por canal. NULL = usar el fallback (crm_settings y despues el
// default hardcodeado en src/lib/agent/prompt.ts).
export const agentConfigs = pgTable(
  "agent_configs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    channel: text("channel").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    systemPrompt: text("system_prompt"),
    enabledTools: text("enabled_tools").array(),
    model: text("model"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [unique("agent_configs_tenant_channel_key").on(t.tenantId, t.channel)]
);

/**
 * Zernio entrega at-least-once y reintenta 7 veces: el event id es la deduplicacion.
 *
 * Guarda el payload y no solo el id porque el reintento se auto-deduplica: si el
 * `after()` del handler muere despues de haber claimeado el evento, el reintento lo ve
 * como duplicado y el evento se perderia. Con el payload guardado, el sweeper reprocesa.
 */
export const webhookEvents = pgTable("webhook_events", {
  eventId: text("event_id").primaryKey(),
  provider: text("provider").notNull().default("zernio"),
  event: text("event"),
  /** received | processed | ignored | failed */
  status: text("status").notNull().default("received"),
  attempts: integer("attempts").notNull().default(0),
  payload: jsonb("payload"),
  error: text("error"),
  receivedAt: timestamp("received_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
});

// ============================================================
// Equipo, automatizaciones y push
// ============================================================

/**
 * Espejo de `auth.users` con lo que Supabase Auth no sabe: el rol y si sigue activo.
 * `id` ES el id del usuario de Auth. Los usuarios que existian antes de la migracion
 * quedaron como admin; los nuevos se crean desde Ajustes -> Equipo como asesor.
 */
export const teamMembers = pgTable("team_members", {
  id: uuid("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name"),
  /** admin | asesor */
  role: text("role").notNull().default("asesor"),
  active: boolean("active").notNull().default(true),
  /** Superadmin de la plataforma (solo Mariona): ve el panel de administradora. */
  esSuperadmin: boolean("es_superadmin").notNull().default(false),
  /** true tras crear el usuario con contrasena temporal: debe cambiarla al entrar. */
  debeCambiarClave: boolean("debe_cambiar_clave").notNull().default(false),
  claveTemporalCaduca: timestamp("clave_temporal_caduca", { withTimezone: true }),
  ultimoAcceso: timestamp("ultimo_acceso", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Una fila por dispositivo: el mismo asesor en celular y notebook tiene dos. */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => teamMembers.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (t) => [unique("push_subscriptions_member_endpoint_key").on(t.memberId, t.endpoint)]
);

/**
 * Una regla: disparador + filtros + cadena de acciones. Es DATO: se arma desde
 * /automatizaciones. El catalogo de disparadores y acciones (que existe y que hace cada
 * uno) vive en codigo, en `src/lib/automations/triggers.ts` y `actions.ts`.
 */
export const automations = pgTable("automations", {
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  trigger: text("trigger").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  config: jsonb("config").notNull().default(sql`'{}'::jsonb`),
  /** `[{ field, op, value }]` sobre el payload del disparador. Vacio = siempre. */
  filters: jsonb("filters").notNull().default(sql`'[]'::jsonb`),
  /** `[{ type, params }]` en orden de ejecucion. */
  actions: jsonb("actions").notNull().default(sql`'[]'::jsonb`),
  /** `seed` (vino en una migracion, no se borra) | `user` (creada desde la UI). */
  source: text("source").notNull().default("user"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}, (t) => [primaryKey({ name: "automations_tenant_key_pk", columns: [t.tenantId, t.key] })]);

/**
 * Cola e historial en una sola tabla. Un evento genera una fila `pending` por regla
 * activa; el worker la pasa a `done`/`skipped`/`failed`. Lo que queda es el historial
 * que se ve en Ajustes -> Automatizaciones.
 */
export const automationRuns = pgTable("automation_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  automationKey: text("automation_key").notNull(),
  trigger: text("trigger").notNull(),
  contactId: text("contact_id").references(() => contacts.id, {
    onDelete: "set null",
  }),
  /** pending | processing | done | skipped | failed */
  status: text("status").notNull().default("pending"),
  processAfter: timestamp("process_after", { withTimezone: true })
    .notNull()
    .defaultNow(),
  attempts: integer("attempts").notNull().default(0),
  payload: jsonb("payload"),
  result: jsonb("result"),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
});

/**
 * Notificaciones internas (la campanita). El push es best-effort; esto es el registro
 * que siempre queda: se ve en el CRM aunque el push no llegue, y se marca leida.
 */
export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  memberId: uuid("member_id")
    .notNull()
    .references(() => teamMembers.id, { onDelete: "cascade" }),
  /** automation | system */
  kind: text("kind").notNull().default("automation"),
  title: text("title").notNull(),
  body: text("body"),
  url: text("url"),
  contactId: text("contact_id").references(() => contacts.id, { onDelete: "set null" }),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Documentos de la ficha (PDFs, cedulas, contratos). El archivo vive en un bucket
 * S3-compatible (`src/lib/storage.ts`); aca solo su ficha. `status='pending'` mientras
 * el navegador sube; 'ready' cuando el servidor confirmo que el objeto existe.
 */
export const documents = pgTable("documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  contactId: text("contact_id")
    .notNull()
    .references(() => contacts.id, { onDelete: "cascade" }),
  dealId: text("deal_id").references(() => deals.id, { onDelete: "set null" }),
  stageId: text("stage_id").references(() => pipelineStages.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  storageKey: text("storage_key").notNull().unique(),
  /** pending | ready */
  status: text("status").notNull().default("pending"),
  uploadedBy: uuid("uploaded_by").references(() => teamMembers.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ============================================================
// Cerebro por cuenta (instrucciones, negocio y documentos de la IA)
// ============================================================

export const cerebros = pgTable("cerebros", {
  tenantId: uuid("tenant_id")
    .primaryKey()
    .references(() => tenants.id, { onDelete: "cascade" }),
  instrucciones: text("instrucciones").notNull().default(""),
  negocio: text("negocio").notNull().default(""),
  /** call_setting | closing: a que llamada lleva la IA la conversacion. */
  objetivo: text("objetivo").notNull().default("call_setting"),
  /** Enlaces de reserva de cada llamada (call setting / closing). */
  enlaceSetting: text("enlace_setting"),
  enlaceClosing: text("enlace_closing"),
  /** Con objetivo "ambos": cuando lleva a cada llamada (lo escribe el negocio). */
  reglasObjetivo: text("reglas_objetivo"),
  /** Otros calendarios con condicion: [{ nombre, enlace, cuando }]. */
  enlacesExtra: jsonb("enlaces_extra").$type<EnlaceExtra[]>().notNull().default([]),
  /** Seguimientos automaticos cuando el lead deja de contestar (apagados por defecto). */
  seguimientosActivos: boolean("seguimientos_activos").notNull().default(false),
  /** Horas desde el ultimo mensaje del lead para cada seguimiento (dentro de las 24 h de Meta). */
  seguimientoHoras: integer("seguimiento_horas").array().notNull().default(sql`'{4,22}'`),
  /** Modo supervisado: la IA deja borradores y una persona los aprueba. */
  modoSupervisado: boolean("modo_supervisado").notNull().default(false),
  /** Comentario a mensaje privado (Instagram y Facebook). */
  comentariosActivos: boolean("comentarios_activos").notNull().default(false),
  comentariosPalabras: text("comentarios_palabras"),
  comentariosMensaje: text("comentarios_mensaje"),
  comentariosRespuestaPublica: text("comentarios_respuesta_publica"),
  /** Palabras clave de comentario, una a una: [{ id, palabra, mensaje, documentoUrl }]. */
  comentariosReglas: jsonb("comentarios_reglas").$type<Array<{ id: string; palabra: string; mensaje: string; documentoUrl: string | null }>>().notNull().default(sql`'[]'::jsonb`),
  /** Idioma principal de la IA (es, ca, en, fr, de). Nulo = aun no elegido en la guia de inicio. */
  idioma: text("idioma"),
  /** Si la persona escribe en otro idioma, la IA sigue en el suyo. */
  adaptarIdioma: boolean("adaptar_idioma").notNull().default(true),
  /** Personas a las que la IA y Chrome no escriben nunca (amigos, familia, equipo). */
  noSetear: text("no_setear").array().notNull().default(sql`'{}'::text[]`),
  /** Como llevar la conversacion a call setting / a closing (solo le llega la de su objetivo). */
  instruccionesSetting: text("instrucciones_setting").notNull().default(""),
  instruccionesClosing: text("instrucciones_closing").notNull().default(""),
  /** Correcciones guardadas desde el simulador: [{ id, objetivo, texto, fecha }]. */
  correcciones: jsonb("correcciones").$type<Array<{ id: string; objetivo: "call_setting" | "closing"; texto: string; fecha: string }>>().notNull().default(sql`'[]'::jsonb`),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid("updated_by").references(() => teamMembers.id, { onDelete: "set null" }),
});

export const cerebrosHistorial = pgTable("cerebros_historial", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  instrucciones: text("instrucciones").notNull(),
  negocio: text("negocio").notNull(),
  instruccionesSetting: text("instrucciones_setting"),
  instruccionesClosing: text("instrucciones_closing"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid("created_by").references(() => teamMembers.id, { onDelete: "set null" }),
});

/** Solo el TEXTO extraido del documento: el archivo no se guarda. */
export const cerebroDocumentos = pgTable("cerebro_documentos", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  nombre: text("nombre").notNull(),
  tipo: text("tipo").notNull(),
  caracteres: integer("caracteres").notNull(),
  texto: text("texto").notNull(),
  /** negocio (entra en el prompt) | estilo (transcripciones: solo para el analisis de como habla). */
  uso: text("uso").notNull().default("negocio"),
  /** null = para todo; call_setting | closing = solo cuando la conversacion va a esa llamada. */
  objetivo: text("objetivo"),
  activo: boolean("activo").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid("created_by").references(() => teamMembers.id, { onDelete: "set null" }),
});

// ============================================================
// Cobros (Stripe)
// ============================================================

export const billingPrecios = pgTable(
  "billing_precios",
  {
    plan: text("plan").notNull(),
    modalidad: text("modalidad").notNull(),
    importeCentimos: integer("importe_centimos").notNull(),
    moneda: text("moneda").notNull().default("eur"),
    stripeProductId: text("stripe_product_id").notNull(),
    stripePriceId: text("stripe_price_id").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.plan, t.modalidad, t.importeCentimos] })]
);

export const billingEventos = pgTable("billing_eventos", {
  id: text("id").primaryKey(),
  tipo: text("tipo").notNull(),
  tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
  procesadoEn: timestamp("procesado_en", { withTimezone: true }).notNull().defaultNow(),
});

/** Pagos hechos desde la web: la persona crea su cuenta despues en /bienvenida. */
export const altasWeb = pgTable("altas_web", {
  sessionId: text("session_id").primaryKey(),
  email: text("email").notNull(),
  nombre: text("nombre"),
  plan: text("plan").notNull(),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
  /** Pago con montaje express incluido. */
  montaje: boolean("montaje").notNull().default(false),
  creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
  usadaEn: timestamp("usada_en", { withTimezone: true }),
});

/** Citas del calendario de cada cuenta (manuales o llegadas de GoHighLevel). */
export const citas = pgTable("citas", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  contactId: text("contact_id").references(() => contacts.id, { onDelete: "set null" }),
  titulo: text("titulo").notNull(),
  inicio: timestamp("inicio", { withTimezone: true }).notNull(),
  fin: timestamp("fin", { withTimezone: true }),
  /** manual | ghl | calendly | google */
  origen: text("origen").notNull().default("manual"),
  externalId: text("external_id"),
  /** confirmada | cancelada | realizada | no_asistio */
  estado: text("estado").notNull().default("confirmada"),
  calendario: text("calendario"),
  notas: text("notas"),
  /** Id del calendario en el proveedor (el nombre puede faltar o repetirse). */
  calendarioId: text("calendario_id"),
  /** Resultado del call setting marcado por el equipo: pasa_closer | no_cualifica | volver_llamar. */
  resultado: text("resultado"),
  resultadoNota: text("resultado_nota"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Que es cada calendario de la cuenta (por id o nombre): setting | closing | ignorar. */
export const calendariosTipo = pgTable(
  "calendarios_tipo",
  {
    tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    clave: text("clave").notNull(),
    nombre: text("nombre").notNull().default(""),
    llamada: text("llamada").notNull().default("setting"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.clave] })]
);

/**
 * Calendario conectado con un clic (Google, GoHighLevel o Calendly). Ver
 * specs/goodwood/calendarios.md. Tokens cifrados con src/lib/cifrado.ts; RLS sin politicas.
 */
export const conexionesCalendario = pgTable(
  "conexiones_calendario",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    /** google | ghl | calendly */
    proveedor: text("proveedor").notNull(),
    cuentaExterna: text("cuenta_externa").notNull(),
    nombre: text("nombre"),
    accessToken: text("access_token").notNull(),
    refreshToken: text("refresh_token"),
    caducaEn: timestamp("caduca_en", { withTimezone: true }),
    datos: jsonb("datos").notNull().default({}),
    /** activa | error */
    estado: text("estado").notNull().default("activa"),
    ultimoError: text("ultimo_error"),
    ultimaSincronizacion: timestamp("ultima_sincronizacion", { withTimezone: true }),
    conectadaPor: uuid("conectada_por").references(() => teamMembers.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("conexiones_calendario_tenant_id_proveedor_key").on(t.tenantId, t.proveedor)]
);

/** Navegadores de confianza (no vuelven a pedir el codigo en 30 dias). Ver src/lib/dispositivo.ts. */
export const dispositivosConfianza = pgTable("dispositivos_confianza", {
  id: uuid("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => teamMembers.id, { onDelete: "cascade" }),
  nombre: text("nombre"),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  ultimoUso: timestamp("ultimo_uso", { withTimezone: true }).notNull().defaultNow(),
  caducaEn: timestamp("caduca_en", { withTimezone: true }).notNull(),
});

/** Codigo por correo para entrar desde un dispositivo nuevo (uno vigente por persona). */
export const codigosAcceso = pgTable("codigos_acceso", {
  userId: uuid("user_id").primaryKey().references(() => teamMembers.id, { onDelete: "cascade" }),
  codigoHash: text("codigo_hash").notNull(),
  caducaEn: timestamp("caduca_en", { withTimezone: true }).notNull(),
  intentos: integer("intentos").notNull().default(0),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

/** Analisis de conversaciones: propuesta de como habla el negocio y sus preguntas frecuentes. */
export const analisisEstilo = pgTable("analisis_estilo", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  conversaciones: integer("conversaciones").notNull().default(0),
  mensajes: integer("mensajes").notNull().default(0),
  /** { comoHablas, expresiones[], preguntas[], objeciones[] } */
  resultado: jsonb("resultado").notNull(),
  /** plan | extra: de donde salio el credito. */
  credito: text("credito").notNull().default("plan"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid("created_by").references(() => teamMembers.id, { onDelete: "set null" }),
});

export const recargasRespuestas = pgTable("recargas_respuestas", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  /** Primer dia del mes en que valen (no se acumulan). */
  mes: date("mes", { mode: "string" }).notNull(),
  cantidad: integer("cantidad").notNull(),
  /** manual | auto | regalo */
  origen: text("origen").notNull().default("manual"),
  /** pendiente | pagada */
  estado: text("estado").notNull().default("pagada"),
  importeCentimos: integer("importe_centimos").notNull().default(0),
  stripeRef: text("stripe_ref"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const borradoresIa = pgTable("borradores_ia", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  conversationId: text("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  texto: text("texto").notNull(),
  /** pendiente | enviado | descartado */
  estado: text("estado").notNull().default("pendiente"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  resueltoAt: timestamp("resuelto_at", { withTimezone: true }),
  resueltoPor: uuid("resuelto_por").references(() => teamMembers.id, { onDelete: "set null" }),
});

export const comentariosRespondidos = pgTable("comentarios_respondidos", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  commentId: text("comment_id").notNull().unique(),
  platform: text("platform").notNull(),
  autor: text("autor"),
  texto: text("texto"),
  /** enviado | error | sin_palabra */
  estado: text("estado").notNull().default("enviado"),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Cobros: una fila por linea de factura pagada (panel de ingresos de la administradora). */
export const cobros = pgTable("cobros", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
  /** plan | cuenta_extra | recarga_respuestas | analisis_extra | acompanamiento | montaje | otro */
  tipo: text("tipo").notNull(),
  concepto: text("concepto").notNull().default(""),
  /** Producto concreto: basico, pro_anual, cuenta_extra, recarga_respuestas... (src/lib/productos-venta.ts). */
  producto: text("producto"),
  importeCentimos: integer("importe_centimos").notNull(),
  moneda: text("moneda").notNull().default("eur"),
  stripeRef: text("stripe_ref").notNull(),
  cobradoAt: timestamp("cobrado_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Campanas de palabra clave con lead magnet: quien comenta la palabra recibe por privado el
 * documento prometido (antes se le pueden pedir datos) y despues sigue el setter de IA.
 * Ver specs/goodwood/lead-magnets.md.
 */
export const campanasLead = pgTable("campanas_lead", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  nombre: text("nombre").notNull(),
  activa: boolean("activa").notNull().default(true),
  palabras: text("palabras").notNull(),
  descripcion: text("descripcion"),
  /** archivo | enlace */
  recursoTipo: text("recurso_tipo").notNull().default("enlace"),
  recursoUrl: text("recurso_url"),
  archivoKey: text("archivo_key"),
  archivoNombre: text("archivo_nombre"),
  archivoMime: text("archivo_mime"),
  /** nombre | email | telefono */
  pedirDatos: text("pedir_datos").array().notNull().default(sql`'{}'::text[]`),
  preguntaExtra: text("pregunta_extra"),
  mensaje: text("mensaje").notNull(),
  /** setting | solo_entregar */
  despues: text("despues").notNull().default("setting"),
  etapaId: text("etapa_id").references(() => pipelineStages.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const entregasLead = pgTable("entregas_lead", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  campanaId: uuid("campana_id").notNull().references(() => campanasLead.id, { onDelete: "cascade" }),
  codigo: text("codigo").notNull().unique(),
  commentId: text("comment_id").notNull().unique(),
  platform: text("platform").notNull(),
  autorId: text("autor_id"),
  autorHandle: text("autor_handle"),
  autorNombre: text("autor_nombre"),
  comentario: text("comentario"),
  contactId: text("contact_id").references(() => contacts.id, { onDelete: "set null" }),
  /** enviado | error | datos_pedidos | entregado */
  estado: text("estado").notNull().default("enviado"),
  error: text("error"),
  entregadoAt: timestamp("entregado_at", { withTimezone: true }),
  abiertoAt: timestamp("abierto_at", { withTimezone: true }),
  aperturas: integer("aperturas").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Ventas de los clientes de cada cuenta, unidas (si se puede) al contacto que las genero. */
export const ventas = pgTable("ventas", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  contactId: text("contact_id").references(() => contacts.id, { onDelete: "set null" }),
  /** manual | hotmart | stripe | ghl | webhook */
  fuente: text("fuente").notNull().default("manual"),
  externalId: text("external_id"),
  /** Centimos. */
  importe: integer("importe").notNull().default(0),
  moneda: text("moneda").notNull().default("EUR"),
  producto: text("producto"),
  email: text("email"),
  telefono: text("telefono"),
  nombre: text("nombre"),
  /** pagada | reembolsada */
  estado: text("estado").notNull().default("pagada"),
  /** ref | email | telefono | manual | null (sin asignar) */
  comoSeAsigno: text("como_se_asigno"),
  pagadoAt: timestamp("pagado_at", { withTimezone: true }).notNull().defaultNow(),
  creadaPor: uuid("creada_por"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Test A/B: versiones de la IA que se reparten las conversaciones nuevas. */
export const variantesIa = pgTable("variantes_ia", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  nombre: text("nombre").notNull(),
  instrucciones: text("instrucciones").notNull().default(""),
  porcentaje: integer("porcentaje").notNull().default(50),
  activa: boolean("activa").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Instagram desde Chrome (solo la cuenta original): mensajes que la tarea del Chrome de
 * Mariona envia fuera de la ventana de 24 h (seguimientos, reactivacion a 60 dias y
 * aperturas a nuevos seguidores). Se proponen, se aprueban y la tarea los marca enviados.
 */
export const enviosChrome = pgTable("envios_chrome", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  /** Evita proponer dos veces lo mismo. */
  clave: text("clave").notNull(),
  /** seguimiento | apertura | reactivacion */
  tipo: text("tipo").notNull(),
  /** se_calla | enlace | apertura | reactivacion */
  flujo: text("flujo").notNull(),
  paso: integer("paso").notNull().default(1),
  contactId: text("contact_id").references(() => contacts.id, { onDelete: "set null" }),
  conversationId: text("conversation_id").references(() => conversations.id, { onDelete: "set null" }),
  usuarioIg: text("usuario_ig").notNull(),
  nombre: text("nombre"),
  texto: text("texto").notNull(),
  /** Texto alternativo si la persona ha visto el mensaje anterior (lo elige la tarea). */
  textoVisto: text("texto_visto"),
  motivo: text("motivo"),
  /** propuesto | aprobado | enviado | saltado | error | cancelado */
  estado: text("estado").notNull().default("propuesto"),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  aprobadoAt: timestamp("aprobado_at", { withTimezone: true }),
  enviadoAt: timestamp("enviado_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const chromeAjustes = pgTable("chrome_ajustes", {
  tenantId: uuid("tenant_id").primaryKey().references(() => tenants.id, { onDelete: "cascade" }),
  /** Aprobar la lista de hoy antes de que la tarea envie nada. */
  aprobar: boolean("aprobar").notNull().default(true),
  /** Dia en que empezaron las aperturas: 10/20/30 al dia segun la semana. */
  inicio: timestamp("inicio", { withTimezone: true }).notNull().defaultNow(),
  pausadoHasta: timestamp("pausado_hasta", { withTimezone: true }),
  motivoPausa: text("motivo_pausa"),
  ultimaEjecucion: timestamp("ultima_ejecucion", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
