-- Cerebro por objetivo (15 dic 2026): instrucciones generales + call setting + closing,
-- correcciones del simulador aparte y documentos marcados por objetivo. Idempotente.
alter table cerebros add column if not exists instrucciones_setting text not null default '';
alter table cerebros add column if not exists instrucciones_closing text not null default '';
alter table cerebros add column if not exists correcciones jsonb not null default '[]'::jsonb;
alter table cerebros_historial add column if not exists instrucciones_setting text;
alter table cerebros_historial add column if not exists instrucciones_closing text;
-- null = para todo; call_setting | closing = solo para ese objetivo.
alter table cerebro_documentos add column if not exists objetivo text;
