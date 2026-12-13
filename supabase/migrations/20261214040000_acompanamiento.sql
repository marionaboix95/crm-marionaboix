-- Acompanamiento como servicio aparte de los planes. Idempotente.
-- tenants.modalidad pasa a significar: 'acompanado' = tiene el servicio contratado.
alter table tenants add column if not exists stripe_acompanamiento_id text;
alter table tenants add column if not exists acompanamiento_solicitado_en timestamptz;
