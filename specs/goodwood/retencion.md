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

## Pendiente
- Probar en modo test de Stripe cuando haya claves (descuento, pausa, vuelta antes y vuelta sola).
- Datos: hoy no se borra nada al cancelar (se guarda; borrado solo a petición, máx. 30 días). Si Mariona decide
  borrar las cuentas canceladas tras X días, el argumento «no pierdes nada» de la pausa gana fuerza.
