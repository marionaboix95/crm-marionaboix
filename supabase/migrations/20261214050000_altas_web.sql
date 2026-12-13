-- Altas desde la web: quien paga en la web crea despues su cuenta en /bienvenida. Idempotente.
create table if not exists altas_web (
  session_id text primary key,
  email text not null,
  nombre text,
  plan text not null,
  stripe_customer_id text,
  stripe_subscription_id text,
  tenant_id uuid references tenants(id) on delete set null,
  creada_en timestamptz not null default now(),
  usada_en timestamptz
);
create index if not exists altas_web_pendientes_idx on altas_web(creada_en) where usada_en is null;
-- Solo la lee el servidor.
alter table altas_web enable row level security;
