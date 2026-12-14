-- Lista de «no escribir nunca» (15 dic 2026): amigos, familia y equipo. Idempotente.
alter table cerebros add column if not exists no_setear text[] not null default '{}'::text[];
-- La de Mariona (cuenta original), dicha por ella el 15 dic 2026.
update cerebros set no_setear = array['Kiko Boix','Gemma','Merce Ferrer','Jordi Boix','Oleguer Marcos','Adria Mercadal','Xavi Vidal','Xavier','Noel Batet','Leire','Marta Gonzalez','Joan Toni Matas','Martin Alvarez','@oleguermc','@xaviervila5','@noelbm_1996']
where tenant_id = (select id from tenants where slug = 'default') and coalesce(array_length(no_setear, 1), 0) = 0;
