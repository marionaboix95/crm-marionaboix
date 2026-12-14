-- Instagram desde Chrome (15 dic 2026, solo la cuenta original): lo que la tarea del Chrome
-- de Mariona envia fuera de la ventana de 24 h. Idempotente.
create table if not exists envios_chrome (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  clave text not null,
  tipo text not null,
  flujo text not null,
  paso integer not null default 1,
  contact_id text references contacts(id) on delete set null,
  conversation_id text references conversations(id) on delete set null,
  usuario_ig text not null,
  nombre text,
  texto text not null,
  texto_visto text,
  motivo text,
  estado text not null default 'propuesto',
  error text,
  created_at timestamptz not null default now(),
  aprobado_at timestamptz,
  enviado_at timestamptz,
  updated_at timestamptz not null default now()
);
create unique index if not exists envios_chrome_clave on envios_chrome (tenant_id, clave);
create index if not exists envios_chrome_estado on envios_chrome (tenant_id, estado, created_at desc);
create index if not exists envios_chrome_contacto on envios_chrome (contact_id);
alter table envios_chrome enable row level security;
drop policy if exists envios_chrome_lectura on envios_chrome;
create policy envios_chrome_lectura on envios_chrome for select to authenticated using (es_miembro_de(tenant_id));

create table if not exists chrome_ajustes (
  tenant_id uuid primary key references tenants(id) on delete cascade,
  aprobar boolean not null default true,
  inicio timestamptz not null default now(),
  pausado_hasta timestamptz,
  motivo_pausa text,
  ultima_ejecucion timestamptz,
  updated_at timestamptz not null default now()
);
alter table chrome_ajustes enable row level security;
drop policy if exists chrome_ajustes_lectura on chrome_ajustes;
create policy chrome_ajustes_lectura on chrome_ajustes for select to authenticated using (es_miembro_de(tenant_id));
