# Configuracion, Mi cuenta y Plan y facturacion (13 dic 2026)

Pedido por Mariona: que el panel de usuaria tenga, como la mayoria de aplicaciones, un apartado
de configuracion con la cuenta, el plan y la facturacion, todo enlazado, y una baja discreta.

## Que hay
- `/settings` con pestanas: General (lo que ya habia), Mi cuenta, Plan y facturacion, Seguridad.
  Tambien en el menu de la persona (arriba a la derecha) y desde /plan.
- **Mi cuenta** (`/settings/cuenta`): nombre (PATCH /api/team/me), correo (solo lectura),
  cambiar contrasena (comprueba la actual antes) y apariencia (claro, oscuro o la del sistema).
- **Plan y facturacion** (`/settings/facturacion`, GET /api/billing/resumen):
  plan y estado; en prueba, dias que quedan, fecha e importe del primer cobro; activa, proximo
  cobro; impago, aviso para cambiar la tarjeta; tarjeta (marca, ultimos 4, caducidad); facturas
  con PDF; botones Cambiar de plan (/plan) y Gestionar pago (portal de Stripe).
- **Baja** (POST /api/billing/baja): enlace pequeno al final. Dos pasos: que pasa (y ofrecer un
  plan mas pequeno) y motivo. No corta en el momento: `cancel_at_period_end`, sigue hasta el final
  de la prueba o del periodo pagado y no se vuelve a cobrar. Se puede deshacer
  (DELETE /api/billing/baja, boton «Seguir con mi plan»). La baja y el motivo se guardan en Stripe
  (`cancel_at_period_end` y `cancellation_details`), sin columnas nuevas en la base.
- **Prueba de 7 dias**: Checkout pide siempre la tarjeta (`payment_method_collection: always`) y
  Stripe hace el primer cobro solo al acabar la prueba; sin tarjeta, la suscripcion se cancela.
- La pantalla lee la baja de Stripe en cada visita, asi que tambien sale si se hizo desde el portal.

## Sin Stripe configurado
Todo se ve y funciona en lectura: aviso de que los pagos se activan pronto, estado desde la base,
sin tarjeta ni facturas y sin enlace de baja (no hay suscripcion que cancelar).

## Permisos
Solo la propietaria (rol admin, sin solo lectura) gestiona pagos y baja; el resto del equipo lo ve.
