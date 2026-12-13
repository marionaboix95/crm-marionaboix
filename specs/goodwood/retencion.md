# Ofertas para quedarse en la baja (13 dic 2026, Mariona)

## Qué pidió
Descuentos o downsells al cancelar, y una opción barata para «no perder todo lo que tienes dentro» durante X meses.

## Qué hace el sector (investigado el 13 dic 2026)
- Pausa antes que descuento: los que pausan vuelven mucho más que los que aceptan un descuento (Churnkey).
- Oferta según el motivo: precio → bajar de plan o descuento; no lo usa → pausa (Churnkey, Lago).
- Descuento típico: 20-40 % durante 3 meses (Lago).
- Pausa de pago: HighLevel (plan «Pause Account» a 27 $/mes), Membership.io (10 $/mes), Instrumentl
  (5 $/mes, 3 meses y vuelve sola), DataFeedWatch (5 €), Zendesk (hasta 3 meses y vuelve al plan de pago).

## Decisión
Una sola oferta por suscripción, según el motivo:

| Motivo | Oferta |
|---|---|
| No lo estoy usando / Es algo temporal (plan ya cobrándose) | Modo pausa: 1,99 €/mes, 1-3 meses, vuelve sola al plan |
| Me resulta caro | 30 % durante 3 meses + enlace a bajar de plan |
| Me cuesta configurarlo | 30 % durante 3 meses + enlace a «Mi plan» (acompañamiento) |
| Resultados, otra herramienta, otro, o en la prueba | 30 % durante 3 meses |

No se ofrece nada si: los pagos no están activos, ya usó su oferta (`retencion_usada` en los metadatos de la
suscripción de Stripe), tiene una en marcha o paga al año.

Cifras en `config/planes.ts › RETENCION`.

## Cómo funciona
- Flujo de baja: consecuencias → motivo → oferta → «No, cancelar igualmente» (discreto) o aceptar.
- Descuento: cupón de Stripe `settervia_quedate_30_3m` (se crea solo), `duration: repeating`, 3 meses.
- Pausa: calendario de Stripe (subscription schedule): periodo pagado igual → N meses con el precio «pausa»
  (plan oculto `pausa`, 0 respuestas, la IA no contesta) → su plan de antes. Lo ejecuta Stripe aunque nadie entre.
  «Volver ya a mi plan» libera el calendario y cambia la línea con prorrateo.
- Sin cambios en la base: todo vive en Stripe y llega por el webhook (`aplicarSuscripcion` acepta `pausa`).
- Precio de la pausa: se crea con «Sincronizar precios» del panel de administración.

## Cuentas canceladas: 90 días y se borran (13 dic 2026, Mariona: «sí, hagámoslo así»)
- Al terminar un plan cancelado, los datos se guardan 90 días (`DIAS_CONSERVAR_CANCELADAS`). Si vuelve antes
  (contrata otra vez), el estado deja de ser «cancelada» y todo sigue tal cual.
- Pasado el plazo, el barrido diario (`/api/seguimientos/process` → `src/lib/borrado-canceladas.ts`) borra la
  cuenta principal y sus adicionales (todo en cascada) y las personas del equipo que no estén en otra cuenta,
  con su usuario de acceso. Los cobros y eventos de facturación se conservan (obligación contable).
- Nunca: cuentas regaladas, la interna, ni cancelaciones sin suscripción de Stripe (las que pone la administradora a mano).
- Avisos: en la baja, en la oferta de pausa, en Plan y facturación y una franja arriba en toda la app con la fecha.
- Así la pausa tiene sentido de verdad: 1,99 € para no perder nada.

## Pendiente
- Probar en modo test de Stripe cuando haya claves (descuento, pausa, vuelta antes y vuelta sola).
- Correo de aviso 7 días antes del borrado: cuando estén activos los correos.
- La conexión de Instagram/Facebook en Zernio de una cuenta borrada se queda en Zernio: desconectarla allí.

## Cambio del 14 dic 2026 (plan de precios, ver specs/goodwood/plan-precios.md)
- «Me resulta caro» ya no recibe el descuento de entrada: se ofrece bajar al plan inferior
  (precio nuevo desde la renovación, límites del plan nuevo ya). Si ya está en Inicio, descuento.
- El trimestral, como el anual, ya lleva su descuento: no recibe ofertas al darse de baja.
