-- Producto concreto de cada cobro (basico, pro_anual, cuenta_extra...) para la pestaña Productos
-- del panel de ventas. Idempotente.
alter table cobros add column if not exists producto text;
create index if not exists cobros_producto on cobros(producto, cobrado_at);
