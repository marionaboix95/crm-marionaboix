-- Panel segun el objetivo (call setting / closing), paso al closer y cualificacion (15 dic 2026). Idempotente.

-- Identificador del calendario de cada cita (el nombre puede faltar o repetirse).
alter table citas add column if not exists calendario_id text;
-- Resultado de la llamada de call setting marcado por el equipo cuando el calendario no lo dice:
-- pasa_closer | no_cualifica | volver_llamar. Y la nota o motivo.
alter table citas add column if not exists resultado text;
alter table citas add column if not exists resultado_nota text;

-- Que es cada calendario de la cuenta: setting | closing | ignorar. La clave es el id del
-- calendario si llega, o su nombre.
create table if not exists calendarios_tipo (
  tenant_id uuid not null references tenants(id) on delete cascade,
  clave text not null,
  nombre text not null default '',
  llamada text not null default 'setting',
  updated_at timestamptz not null default now(),
  primary key (tenant_id, clave)
);
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'calendarios_tipo_llamada_check') then
    alter table calendarios_tipo add constraint calendarios_tipo_llamada_check check (llamada in ('setting', 'closing', 'ignorar'));
  end if;
end $$;
alter table calendarios_tipo enable row level security;
drop policy if exists calendarios_tipo_lectura on calendarios_tipo;
create policy calendarios_tipo_lectura on calendarios_tipo for select to authenticated using (es_miembro_de(tenant_id));

-- Cualificacion por chat (objetivo closing): la marca la IA con la herramienta
-- marcar_cualificacion. cualificacion = { situacion, objetivo, obstaculo, importancia, invertir }.
alter table contacts add column if not exists cualificacion jsonb;
alter table contacts add column if not exists cualificado_at timestamptz;
alter table contacts add column if not exists descartado_at timestamptz;

-- El objetivo «las dos llamadas» (Pro y Premium) se guarda como 'ambos', pero la regla de la
-- tabla solo admitia call_setting y closing: guardar «las dos» fallaba. Se amplia.
alter table cerebros drop constraint if exists cerebros_objetivo_check;
alter table cerebros add constraint cerebros_objetivo_check check (objetivo in ('call_setting', 'closing', 'ambos'));
