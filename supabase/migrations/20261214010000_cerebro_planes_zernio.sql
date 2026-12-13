-- Cerebro por cuenta, perfil de Zernio por cuenta y planes (spec goodwood, FR-015/017/030).
-- Idempotente.

-- 1. Perfil de Zernio de cada cuenta. La cuenta de Zernio (y su factura) es la de la
--    plataforma; cada cuenta del CRM conecta sus redes dentro de su propio perfil.
alter table tenants add column if not exists zernio_profile_id text;
create unique index if not exists tenants_zernio_profile_key on tenants(zernio_profile_id)
  where zernio_profile_id is not null;

-- La cuenta original no tiene limite de mensajes.
update tenants set plan = 'interno' where slug = 'default' and plan = 'sin_plan';

-- 2. Cerebro: como habla la IA y que sabe del negocio. Una fila por cuenta.
create table if not exists cerebros (
  tenant_id uuid primary key references tenants(id) on delete cascade,
  instrucciones text not null default '',
  negocio text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references team_members(id) on delete set null
);

-- Historial: cada guardado deja una copia (se puede volver atras).
create table if not exists cerebros_historial (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  instrucciones text not null,
  negocio text not null,
  created_at timestamptz not null default now(),
  created_by uuid references team_members(id) on delete set null
);
create index if not exists cerebros_historial_tenant_idx on cerebros_historial(tenant_id, created_at desc);

-- Documentos del cerebro: se guarda solo el TEXTO extraido (no el archivo).
create table if not exists cerebro_documentos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  nombre text not null,
  tipo text not null,
  caracteres integer not null,
  texto text not null,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references team_members(id) on delete set null
);
create index if not exists cerebro_documentos_tenant_idx on cerebro_documentos(tenant_id);

-- Contar los mensajes de la IA del mes por cuenta tiene que ser barato.
create index if not exists messages_tenant_origin_created_idx
  on messages(tenant_id, origin, created_at);

-- 3. RLS: la app entra desde el servidor; por la API publica solo miembros de la cuenta.
do $$
declare t text;
begin
  foreach t in array array['cerebros','cerebros_historial','cerebro_documentos'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_por_cuenta', t);
    execute format(
      'create policy %I on %I for select to authenticated using (public.es_miembro_de(tenant_id))',
      t || '_por_cuenta', t);
  end loop;
end $$;
