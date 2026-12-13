-- Etapas por tipo de llamada (14 dic 2026, Mariona): con el objetivo «las dos» (call
-- setting y closing), cada etapa del pipeline dice a que camino pertenece. Las de solo
-- closing se pintan de otro color en el pipeline y la IA lo sabe. Idempotente.
-- ambas | setting | closing
alter table pipeline_stages add column if not exists llamada text not null default 'ambas';
-- La etapa que crea el objetivo «las dos» para la llamada de venta es de closing.
update pipeline_stages set llamada = 'closing' where key = 'agendado_venta' and llamada = 'ambas';
