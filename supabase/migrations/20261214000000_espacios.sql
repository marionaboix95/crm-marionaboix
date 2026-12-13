-- Espacios (cuentas) y acceso: base de datos (spec specs/goodwood/espacios-y-acceso.md, F2).
--
-- Modelo:
--   tenants          = cuentas/espacios (la de Mariona, Social Growth, cada cliente)
--   team_members     = usuarios de la plataforma (id = auth.users.id), con datos globales
--   tenant_members   = a que cuentas entra cada usuario y con que rol dentro de cada una
--
-- Idempotente: se puede aplicar dos veces sin romper nada.

-- 1. Cuentas: propietario, plan y estado ------------------------------------------------
alter table tenants add column if not exists owner_id uuid;
alter table tenants add column if not exists plan text not null default 'sin_plan';
alter table tenants add column if not exists status text not null default 'activa';
alter table tenants add column if not exists updated_at timestamptz not null default now();

-- La cuenta por defecto existe siempre (la de la instalacion original).
insert into tenants (name, slug) values ('Mariona Boix', 'default')
on conflict (slug) do nothing;
update tenants set name = 'Mariona Boix' where slug = 'default' and name = 'Default';

-- 2. Usuarios: rol de plataforma y cambio obligatorio de contrasena ---------------------
alter table team_members add column if not exists es_superadmin boolean not null default false;
alter table team_members add column if not exists debe_cambiar_clave boolean not null default false;
alter table team_members add column if not exists clave_temporal_caduca timestamptz;
alter table team_members add column if not exists ultimo_acceso timestamptz;

-- 3. Pertenencia de usuarios a cuentas --------------------------------------------------
create table if not exists tenant_members (
  tenant_id uuid not null references tenants(id) on delete cascade,
  user_id uuid not null references team_members(id) on delete cascade,
  role text not null default 'equipo',          -- propietaria | administrador | equipo | lectura
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index if not exists tenant_members_user_idx on tenant_members(user_id);

-- Los usuarios que ya existian pasan a ser miembros de la cuenta por defecto.
insert into tenant_members (tenant_id, user_id, role, active)
select t.id, m.id, case when m.role = 'admin' then 'propietaria' else 'equipo' end, m.active
from team_members m cross join (select id from tenants where slug = 'default') t
on conflict do nothing;

-- El primer admin de la instalacion es la superadmin de la plataforma.
update team_members set es_superadmin = true
where id = (select id from team_members where role = 'admin' order by created_at limit 1)
  and not exists (select 1 from team_members where es_superadmin);

update tenants set owner_id = (select id from team_members where es_superadmin limit 1)
where slug = 'default' and owner_id is null;

-- 4. tenant_id en todas las tablas de negocio -------------------------------------------
do $$
declare
  t text;
  def uuid := (select id from tenants where slug = 'default');
begin
  foreach t in array array[
    'contacts','agent_jobs','pipelines','pipeline_stages','deals','activities','crm_settings',
    'messages','whatsapp_templates','whatsapp_accounts','channel_accounts','conversations',
    'contact_identities','agent_configs','automations','automation_runs','notifications','documents'
  ] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('alter table %I add column if not exists tenant_id uuid', t);
    execute format('update %I set tenant_id = %L where tenant_id is null', t, def);
    execute format('alter table %I alter column tenant_id set not null', t);
    execute format('create index if not exists %I on %I(tenant_id)', t || '_tenant_idx', t);
  end loop;
end $$;

-- 5. Claves unicas que pasan a ser por cuenta -------------------------------------------
-- crm_settings: la clave era global; ahora cada cuenta tiene sus ajustes.
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'crm_settings_pkey') then
    alter table crm_settings drop constraint crm_settings_pkey;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'crm_settings_tenant_key_pk') then
    alter table crm_settings add constraint crm_settings_tenant_key_pk primary key (tenant_id, key);
  end if;
end $$;

-- contact_identities: el mismo usuario de Instagram puede ser contacto de dos cuentas.
alter table contact_identities drop constraint if exists contact_identities_channel_external_key;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'contact_identities_tenant_channel_external_key') then
    alter table contact_identities add constraint contact_identities_tenant_channel_external_key
      unique (tenant_id, channel, external_id);
  end if;
end $$;

-- automations: la clave de la regla era global; ahora es por cuenta (cada cuenta tiene
-- sus reglas). automation_runs apunta a la regla de SU cuenta.
alter table automation_runs drop constraint if exists automation_runs_automation_key_automations_key_fk;
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'automations_pkey') then
    alter table automations drop constraint automations_pkey;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'automations_tenant_key_pk') then
    alter table automations add constraint automations_tenant_key_pk primary key (tenant_id, key);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'automation_runs_tenant_key_fk') then
    alter table automation_runs add constraint automation_runs_tenant_key_fk
      foreign key (tenant_id, automation_key) references automations(tenant_id, key) on delete cascade;
  end if;
end $$;

-- tenant_id apunta a su cuenta (borrar una cuenta borra sus datos).
do $$
declare t text;
begin
  foreach t in array array[
    'contacts','agent_jobs','pipelines','pipeline_stages','deals','activities','crm_settings',
    'messages','whatsapp_templates','conversations','contact_identities','automations',
    'automation_runs','notifications','documents'
  ] loop
    if not exists (select 1 from pg_constraint where conname = t || '_tenant_fk') then
      execute format('alter table %I add constraint %I foreign key (tenant_id) references tenants(id) on delete cascade', t, t || '_tenant_fk');
    end if;
  end loop;
end $$;

-- 6. Funciones para RLS por cuenta ------------------------------------------------------
create or replace function public.es_miembro_de(tid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from tenant_members tm join team_members m on m.id = tm.user_id
    where tm.tenant_id = tid and tm.user_id = auth.uid() and tm.active and m.active
  );
$$;
revoke execute on function public.es_miembro_de(uuid) from public, anon;
grant execute on function public.es_miembro_de(uuid) to authenticated;

alter table tenant_members enable row level security;
drop policy if exists tenant_members_select on tenant_members;
create policy tenant_members_select on tenant_members for select to authenticated
  using (user_id = auth.uid() or public.es_miembro_de(tenant_id));

-- Lectura por la API publica solo dentro de las cuentas del usuario (red de seguridad;
-- la app escribe y lee desde el servidor y filtra por la cuenta activa).
do $$
declare t text;
begin
  foreach t in array array[
    'contacts','pipelines','pipeline_stages','deals','activities','messages','conversations',
    'contact_identities','automations','notifications','documents'
  ] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_por_cuenta', t);
    execute format(
      'create policy %I on %I as restrictive for select to authenticated using (public.es_miembro_de(tenant_id))',
      t || '_por_cuenta', t);
  end loop;
end $$;

-- 7. Primer usuario de una instalacion nueva: superadmin y propietaria de la cuenta original.
create or replace function public.alta_miembro_desde_auth() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  hay_miembros boolean;
  cuenta uuid;
begin
  select exists (select 1 from public.team_members) into hay_miembros;
  -- Ya hay usuarios: el alta la decide una administradora, no el registro de Auth.
  if hay_miembros then
    return new;
  end if;

  insert into public.team_members (id, email, name, role, active, es_superadmin)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    'admin',
    true,
    true
  )
  on conflict (id) do nothing;

  select id into cuenta from public.tenants where slug = 'default';
  if cuenta is not null then
    insert into public.tenant_members (tenant_id, user_id, role, active)
    values (cuenta, new.id, 'propietaria', true)
    on conflict do nothing;
    update public.tenants set owner_id = new.id where id = cuenta and owner_id is null;
  end if;

  return new;
end $$;
revoke execute on function public.alta_miembro_desde_auth() from public, anon, authenticated;
