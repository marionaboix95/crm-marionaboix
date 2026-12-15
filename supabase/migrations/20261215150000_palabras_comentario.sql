-- Palabras clave de comentario una a una (15 dic 2026): cada una con su mensaje y documento opcional.
alter table cerebros add column if not exists comentarios_reglas jsonb not null default '[]'::jsonb;
