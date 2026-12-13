-- Idioma de la IA por cuenta (el panel sigue en espanol). Nulo = la cuenta aun no lo ha
-- elegido (paso de la guia de inicio). Las cuentas que ya existen quedan en espanol y con
-- permiso para cambiar al idioma de la persona.
alter table cerebros add column if not exists idioma text;
alter table cerebros add column if not exists adaptar_idioma boolean not null default true;
update cerebros set idioma = 'es' where idioma is null;
