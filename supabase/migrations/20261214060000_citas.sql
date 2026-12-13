-- Calendario de citas por cuenta y enlace con GoHighLevel. Idempotente.
create table if not exists citas (
  id text primary key,
  tenant_id uuid not null references tenants(id) on delete cascade,
  contact_id text references contacts(id) on delete set null,
  titulo text not null,
  inicio timestamptz not null,
  fin timestamptz,
  origen text not null default 'manual',
  external_id text,
  estado text not null default 'confirmada',
  calendario text,
  notas text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists citas_tenant_inicio_idx on citas(tenant_id, inicio);
create unique index if not exists citas_externa_key on citas(tenant_id, origen, external_id) where external_id is not null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'citas_estado_check') then
    alter table citas add constraint citas_estado_check check (estado in ('confirmada', 'cancelada', 'realizada', 'no_asistio'));
  end if;
end $$;
alter table citas enable row level security;
drop policy if exists citas_lectura on citas;
create policy citas_lectura on citas for select to authenticated using (es_miembro_de(tenant_id));

-- Secreto de la URL del webhook de GoHighLevel (uno por cuenta).
alter table tenants add column if not exists ghl_webhook_secreto text;
create unique index if not exists tenants_ghl_webhook_secreto_key on tenants(ghl_webhook_secreto) where ghl_webhook_secreto is not null;
