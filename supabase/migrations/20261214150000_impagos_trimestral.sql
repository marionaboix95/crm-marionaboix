-- Plan de precios del 14 dic 2026 (specs/goodwood/plan-precios.md).
-- aviso_impago: ultimo aviso de cobro fallido mandado (dia 0, 3, 7, 12 o 14 = cancelada).
--   Se vacia al cobrar. Asi cada aviso sale una sola vez aunque el barrido pase varias veces.
-- oferta_trimestral_en: cuando se le ofrecio pasar a pago trimestral (tras el primer cobro).
--   Una sola vez por cuenta.
alter table tenants add column if not exists aviso_impago text;
alter table tenants add column if not exists oferta_trimestral_en timestamptz;
