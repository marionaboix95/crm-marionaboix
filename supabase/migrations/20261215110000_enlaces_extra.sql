-- Otros calendarios con condicion (15 dic 2026): ademas del enlace principal, la cuenta
-- puede dar a la IA otros enlaces para casos concretos («si quiere crear su propio
-- negocio y ganar 4.000 € o mas, llamada con Mariona»). [{ nombre, enlace, cuando }]. Idempotente.
alter table cerebros add column if not exists enlaces_extra jsonb not null default '[]'::jsonb;
