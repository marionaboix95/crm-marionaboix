-- Instruccion por etapa (para la IA) y estado de la guia de inicio. Idempotente.
alter table pipeline_stages add column if not exists instruccion text;
alter table tenants add column if not exists onboarding jsonb not null default '{}'::jsonb;
-- Las cuentas que ya existen no tienen que pasar por la guia.
update tenants set onboarding = onboarding || '{"completada": true}'::jsonb
  where not (onboarding ? 'completada') and created_at < now();
