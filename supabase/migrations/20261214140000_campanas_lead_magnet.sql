-- Campanas de palabra clave con lead magnet (13-14 dic 2026, Mariona): alguien comenta una
-- palabra en un post o reel, recibe por privado el documento prometido (antes se le pueden
-- pedir datos) y despues sigue el setter de IA. Idempotente.

create table if not exists campanas_lead (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  nombre text not null,
  activa boolean not null default true,
  palabras text not null,
  -- De que va el documento y a quien va dirigido (para la IA y para proponer el mensaje).
  descripcion text,
  -- archivo (subido al bucket) | enlace (Drive, Canva, Notion...)
  recurso_tipo text not null default 'enlace',
  recurso_url text,
  archivo_key text,
  archivo_nombre text,
  archivo_mime text,
  -- Datos a pedir antes de entregar: nombre, email, telefono.
  pedir_datos text[] not null default '{}',
  pregunta_extra text,
  mensaje text not null,
  -- setting (sigue la conversacion para agendar) | solo_entregar
  despues text not null default 'setting',
  etapa_id text references pipeline_stages(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists campanas_lead_tenant on campanas_lead(tenant_id, activa);
alter table campanas_lead enable row level security;
drop policy if exists campanas_lead_lectura on campanas_lead;
create policy campanas_lead_lectura on campanas_lead for select to authenticated using (public.es_miembro_de(tenant_id));

create table if not exists entregas_lead (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  campana_id uuid not null references campanas_lead(id) on delete cascade,
  -- Codigo corto del enlace de descarga (/d/<codigo>).
  codigo text not null unique,
  comment_id text not null unique,
  platform text not null,
  autor_id text,
  autor_handle text,
  autor_nombre text,
  comentario text,
  contact_id text references contacts(id) on delete set null,
  -- enviado | error | datos_pedidos | entregado
  estado text not null default 'enviado',
  error text,
  entregado_at timestamptz,
  abierto_at timestamptz,
  aperturas integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists entregas_lead_campana on entregas_lead(campana_id, created_at);
create index if not exists entregas_lead_autor on entregas_lead(tenant_id, autor_id);
create index if not exists entregas_lead_contacto on entregas_lead(contact_id);
alter table entregas_lead enable row level security;
drop policy if exists entregas_lead_lectura on entregas_lead;
create policy entregas_lead_lectura on entregas_lead for select to authenticated using (public.es_miembro_de(tenant_id));
