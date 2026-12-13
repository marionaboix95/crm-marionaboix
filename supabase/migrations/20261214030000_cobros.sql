-- Cobros (spec goodwood, planes y Stripe). Idempotente.

-- 1. Estado de facturacion de cada cuenta.
alter table tenants add column if not exists modalidad text not null default 'autonomo';
alter table tenants add column if not exists cortesia boolean not null default false;
alter table tenants add column if not exists cortesia_nota text;
alter table tenants add column if not exists estado_pago text not null default 'sin_suscripcion';
alter table tenants add column if not exists pago_fallido_desde timestamptz;
alter table tenants add column if not exists stripe_customer_id text;
alter table tenants add column if not exists stripe_subscription_id text;
alter table tenants add column if not exists suscripcion_hasta timestamptz;
create unique index if not exists tenants_stripe_customer_key on tenants(stripe_customer_id)
  where stripe_customer_id is not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tenants_modalidad_check') then
    alter table tenants add constraint tenants_modalidad_check check (modalidad in ('autonomo', 'acompanado'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tenants_estado_pago_check') then
    alter table tenants add constraint tenants_estado_pago_check check (estado_pago in
      ('sin_suscripcion', 'prueba', 'activa', 'impago', 'pausada', 'cancelada'));
  end if;
end $$;

-- 2. Precios creados en Stripe (uno por plan y modalidad).
create table if not exists billing_precios (
  plan text not null,
  modalidad text not null,
  importe_centimos integer not null,
  moneda text not null default 'eur',
  stripe_product_id text not null,
  stripe_price_id text not null unique,
  created_at timestamptz not null default now(),
  primary key (plan, modalidad, importe_centimos)
);

-- 3. Eventos de Stripe ya procesados (Stripe reintenta: cada evento se aplica una vez).
create table if not exists billing_eventos (
  id text primary key,
  tipo text not null,
  tenant_id uuid references tenants(id) on delete set null,
  procesado_en timestamptz not null default now()
);

-- Solo las lee el servidor: RLS activo y sin politicas para la API publica.
alter table billing_precios enable row level security;
alter table billing_eventos enable row level security;
