-- Varias cuentas por plan (Premium incluye 3; cuenta extra de pago en cualquier plan) y
-- registro de cobros para el panel de ingresos. Idempotente.

-- Cuenta adicional: apunta a la cuenta principal, que es la que paga y comparte las respuestas.
alter table tenants add column if not exists cuenta_principal_id uuid references tenants(id) on delete set null;
create index if not exists tenants_cuenta_principal on tenants(cuenta_principal_id) where cuenta_principal_id is not null;
-- Cuentas extra pagadas (cantidad de la linea "cuenta extra" de la suscripcion) o regaladas.
alter table tenants add column if not exists cuentas_extra integer not null default 0;
-- mensual | anual: periodo de la suscripcion del plan (para calcular la cuota mensual).
alter table tenants add column if not exists periodo text not null default 'mensual';

-- Cobros: una fila por linea de cada factura pagada en Stripe.
create table if not exists cobros (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete set null,
  -- plan | cuenta_extra | recarga_respuestas | analisis_extra | acompanamiento | montaje | otro
  tipo text not null,
  concepto text not null default '',
  importe_centimos integer not null,
  moneda text not null default 'eur',
  stripe_ref text not null,
  cobrado_at timestamptz not null default now()
);
create unique index if not exists cobros_ref on cobros(stripe_ref);
create index if not exists cobros_tenant on cobros(tenant_id, cobrado_at);
create index if not exists cobros_fecha on cobros(cobrado_at);
alter table cobros enable row level security;
drop policy if exists cobros_lectura on cobros;
create policy cobros_lectura on cobros for select to authenticated using (es_miembro_de(tenant_id));
