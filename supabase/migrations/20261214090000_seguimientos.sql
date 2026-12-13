-- Seguimientos automaticos: cuando el lead deja de contestar, la IA le escribe hasta 2 veces
-- dentro de la ventana de 24 h de Meta. Apagados por defecto en todas las cuentas.
alter table cerebros add column if not exists seguimientos_activos boolean not null default false;
alter table cerebros add column if not exists seguimiento_horas integer[] not null default '{4,22}';
-- Por conversacion: cuantos seguimientos se mandaron desde el ultimo mensaje del lead.
alter table conversations add column if not exists seguimientos_enviados integer not null default 0;
alter table conversations add column if not exists seguimiento_ref timestamptz;
alter table conversations add column if not exists seguimiento_ultimo_at timestamptz;
