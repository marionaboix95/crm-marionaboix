-- Conectar calendario con un clic (specs/goodwood/calendarios.md): Google Calendar,
-- GoHighLevel y Calendly por OAuth. Una conexion por proveedor y cuenta. Los tokens van
-- cifrados y la tabla no tiene politicas: solo la lee el servidor. Idempotente.

create table if not exists conexiones_calendario (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  -- google | ghl | calendly
  proveedor text not null,
  -- Lo que identifica la cuenta al otro lado: email de Google, locationId de GHL, URI de usuario de Calendly.
  cuenta_externa text not null,
  nombre text,
  access_token text not null,
  refresh_token text,
  caduca_en timestamptz,
  -- Datos propios de cada proveedor (organizacion, suscripcion de webhook, syncToken...).
  datos jsonb not null default '{}'::jsonb,
  -- activa | error
  estado text not null default 'activa',
  ultimo_error text,
  ultima_sincronizacion timestamptz,
  conectada_por uuid references team_members(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, proveedor)
);
create index if not exists conexiones_calendario_externa on conexiones_calendario(proveedor, cuenta_externa);
alter table conexiones_calendario enable row level security;
