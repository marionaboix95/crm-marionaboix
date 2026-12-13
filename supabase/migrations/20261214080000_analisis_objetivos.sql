-- Analisis de conversaciones (con recargas), transcripciones de estilo y objetivos por plan. Idempotente.
alter table cerebros add column if not exists enlace_setting text;
alter table cerebros add column if not exists enlace_closing text;
alter table cerebros add column if not exists reglas_objetivo text;
alter table cerebro_documentos add column if not exists uso text not null default 'negocio';
alter table tenants add column if not exists analisis_extra integer not null default 0;

create table if not exists analisis_estilo (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  conversaciones integer not null default 0,
  mensajes integer not null default 0,
  resultado jsonb not null,
  credito text not null default 'plan',
  created_at timestamptz not null default now(),
  created_by uuid references team_members(id) on delete set null
);
create index if not exists analisis_estilo_tenant_idx on analisis_estilo(tenant_id, created_at);
alter table analisis_estilo enable row level security;
drop policy if exists analisis_estilo_lectura on analisis_estilo;
create policy analisis_estilo_lectura on analisis_estilo for select to authenticated using (es_miembro_de(tenant_id));
