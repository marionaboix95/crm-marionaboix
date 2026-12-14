-- Resultados, ventas atribuidas y test A/B de la IA (15 dic 2026). Idempotente.

-- Codigo corto de cada contacto: va en el enlace de agenda (utm_content=sv_<ref>) para
-- unir la reserva del calendario con su conversacion de Instagram o Facebook.
alter table contacts add column if not exists ref text;
create unique index if not exists contacts_tenant_ref_key on contacts(tenant_id, ref) where ref is not null;

-- Cuando la IA (o el equipo) mando el enlace de agenda en esa conversacion, y que
-- version de la IA la atiende (test A/B).
alter table conversations add column if not exists enlace_enviado_at timestamptz;
alter table conversations add column if not exists variante_id text;

-- Secreto de la URL de avisos de ventas (Hotmart, Stripe, GoHighLevel...). Uno por cuenta.
alter table tenants add column if not exists ventas_webhook_secreto text;
create unique index if not exists tenants_ventas_webhook_secreto_key on tenants(ventas_webhook_secreto) where ventas_webhook_secreto is not null;

-- Ventas de los clientes de cada cuenta (lo que cobran ELLOS, no lo que pagan a Settervia).
create table if not exists ventas (
  id text primary key,
  tenant_id uuid not null references tenants(id) on delete cascade,
  contact_id text references contacts(id) on delete set null,
  fuente text not null default 'manual',
  external_id text,
  importe integer not null default 0,
  moneda text not null default 'EUR',
  producto text,
  email text,
  telefono text,
  nombre text,
  estado text not null default 'pagada',
  como_se_asigno text,
  pagado_at timestamptz not null default now(),
  creada_por uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ventas_tenant_fecha_idx on ventas(tenant_id, pagado_at);
create index if not exists ventas_contacto_idx on ventas(contact_id);
create unique index if not exists ventas_externa_key on ventas(tenant_id, fuente, external_id) where external_id is not null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ventas_estado_check') then
    alter table ventas add constraint ventas_estado_check check (estado in ('pagada', 'reembolsada'));
  end if;
end $$;
alter table ventas enable row level security;
drop policy if exists ventas_lectura on ventas;
create policy ventas_lectura on ventas for select to authenticated using (es_miembro_de(tenant_id));

-- Test A/B: versiones de la IA. La «base» es el cerebro tal cual; cada variante anade sus
-- instrucciones encima y se lleva un porcentaje de las conversaciones nuevas.
create table if not exists variantes_ia (
  id text primary key,
  tenant_id uuid not null references tenants(id) on delete cascade,
  nombre text not null,
  instrucciones text not null default '',
  porcentaje integer not null default 50,
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists variantes_ia_tenant_idx on variantes_ia(tenant_id);
alter table variantes_ia enable row level security;
drop policy if exists variantes_ia_lectura on variantes_ia;
create policy variantes_ia_lectura on variantes_ia for select to authenticated using (es_miembro_de(tenant_id));
