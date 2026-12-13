-- Recargas de respuestas, avisos de uso, modo supervisado, comentario a mensaje privado e
-- informe semanal. Todo apagado por defecto. Idempotente.

-- Recargas: 1.000 respuestas extra para el mes en curso (no se acumulan).
create table if not exists recargas_respuestas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  mes date not null,
  cantidad integer not null,
  origen text not null default 'manual',
  estado text not null default 'pagada',
  importe_centimos integer not null default 0,
  stripe_ref text,
  created_at timestamptz not null default now()
);
create index if not exists recargas_respuestas_tenant_mes on recargas_respuestas(tenant_id, mes);
create unique index if not exists recargas_respuestas_una_pendiente on recargas_respuestas(tenant_id) where estado = 'pendiente';
create unique index if not exists recargas_respuestas_ref on recargas_respuestas(stripe_ref) where stripe_ref is not null;
alter table recargas_respuestas enable row level security;
drop policy if exists recargas_respuestas_lectura on recargas_respuestas;
create policy recargas_respuestas_lectura on recargas_respuestas for select to authenticated using (es_miembro_de(tenant_id));

alter table tenants add column if not exists recarga_auto boolean not null default false;
alter table tenants add column if not exists recarga_tope_mes integer not null default 1;
alter table tenants add column if not exists aviso_uso text;
alter table tenants add column if not exists informe_semana text;

-- Modo supervisado: la IA deja borradores y una persona los aprueba.
alter table cerebros add column if not exists modo_supervisado boolean not null default false;
create table if not exists borradores_ia (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  conversation_id text not null references conversations(id) on delete cascade,
  texto text not null,
  estado text not null default 'pendiente',
  created_at timestamptz not null default now(),
  resuelto_at timestamptz,
  resuelto_por uuid references team_members(id) on delete set null
);
create index if not exists borradores_ia_pendientes on borradores_ia(tenant_id, estado, created_at);
alter table borradores_ia enable row level security;
drop policy if exists borradores_ia_lectura on borradores_ia;
create policy borradores_ia_lectura on borradores_ia for select to authenticated using (es_miembro_de(tenant_id));

-- Comentario a mensaje privado (respuesta privada de Meta, una por comentario).
alter table cerebros add column if not exists comentarios_activos boolean not null default false;
alter table cerebros add column if not exists comentarios_palabras text;
alter table cerebros add column if not exists comentarios_mensaje text;
alter table cerebros add column if not exists comentarios_respuesta_publica text;
create table if not exists comentarios_respondidos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  comment_id text not null unique,
  platform text not null,
  autor text,
  texto text,
  estado text not null default 'enviado',
  error text,
  created_at timestamptz not null default now()
);
create index if not exists comentarios_respondidos_tenant on comentarios_respondidos(tenant_id, created_at);
alter table comentarios_respondidos enable row level security;
drop policy if exists comentarios_respondidos_lectura on comentarios_respondidos;
create policy comentarios_respondidos_lectura on comentarios_respondidos for select to authenticated using (es_miembro_de(tenant_id));

-- Montaje express (pago unico de 297 €): pagado -> el equipo lo monta -> hecho.
alter table tenants add column if not exists montaje_estado text;
alter table tenants add column if not exists montaje_pagado_at timestamptz;
alter table altas_web add column if not exists montaje boolean not null default false;
