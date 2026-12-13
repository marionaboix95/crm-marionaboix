-- Dispositivos de confianza y codigo por correo en un dispositivo nuevo (13 dic 2026,
-- Mariona: «como lo hacen todas las apps»). Tras verificar en un navegador, no se vuelve a
-- pedir el codigo en 30 dias. Sin app de verificacion, un dispositivo nuevo recibe un
-- codigo por correo (solo si el correo de la plataforma esta configurado). Idempotente.

create table if not exists dispositivos_confianza (
  id uuid primary key,
  user_id uuid not null references team_members(id) on delete cascade,
  nombre text,
  creado_en timestamptz not null default now(),
  ultimo_uso timestamptz not null default now(),
  caduca_en timestamptz not null
);
create index if not exists dispositivos_confianza_usuario on dispositivos_confianza(user_id);
alter table dispositivos_confianza enable row level security;

create table if not exists codigos_acceso (
  user_id uuid primary key references team_members(id) on delete cascade,
  codigo_hash text not null,
  caduca_en timestamptz not null,
  intentos integer not null default 0,
  creado_en timestamptz not null default now()
);
alter table codigos_acceso enable row level security;
