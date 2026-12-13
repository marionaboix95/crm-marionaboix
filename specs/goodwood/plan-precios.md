# Plan de precios de Settervia (confirmado por Mariona el 14 dic 2026)

Este plan se mantiene **3 meses sin tocar** desde que se empiece a cobrar. Solo se cambia con
datos y siguiendo las reglas de revisión del final. Lo que dice aquí manda sobre cualquier
idea suelta: si algo choca con este documento, se pregunta a Mariona antes de cambiarlo.

Código: `config/planes.ts` (precios y límites), `src/lib/trimestral.ts`, `src/lib/impagos.ts`,
`src/lib/impagos-reglas.ts`, `src/lib/retencion.ts`, `src/lib/facturacion.ts`.
Web: repo `marionaboix95/goodwood-web` (página /precios, condiciones legales y comparativa).

## Por qué este plan (resumen de los datos de diciembre de 2026)

- Competencia en España (setters de IA que funcionan solos): Nod AI desde 97 €, Setea 199 €
  (349 € después), Helix desde 297 €. En EE. UU. hay entradas baratas: SetSmart 25 $ (tope fijo,
  IA más barata, cobrado el primer día), FlowGent 49 $, CloseBot gratis con 100 respuestas.
- Un plan gratis no compensa aquí: convierte en torno a un 3-4 % y cada cuenta conectada nos
  cuesta en Zernio (6 $ por cuenta de la 3 a la 10). La prueba de 7 días con tarjeta convierte
  mucho más (en torno a un 30 % según ChartMogul/Poyar).
- Costes por respuesta: Claude Haiku 5.5 (unos 0,003-0,005 €, el código estima 0,01 € a propósito
  por lo alto), Zernio por cuenta y Stripe con la LLC de EE. UU. (2,9 % + 0,30 $, +1,5 % tarjeta
  internacional, +1 % si hay cambio de moneda).

## Planes

| Plan | €/mes | Respuestas | Recarga de 1.000 | Cuentas extra | Margen aprox. (peor caso) |
|---|---|---|---|---|---|
| Inicio | 47 | 400 | No: tope fijo | No | ~74 % |
| Básico | 97 | 1.000 | 99 € | Sí, 97 €/mes | ~78 % |
| Pro (destacado) | 247 | 4.000 | 69 € | Sí | ~76 % |
| Premium | 597 | 12.000 y 3 cuentas | 55 € | Sí | ~72 % |

- Inicio entra por debajo de toda la competencia española. Límites: 2 personas, 1 pipeline,
  6 etapas, 5 documentos, sin análisis incluidos (se compran a 10 €), un objetivo de llamada.
- Escalera con lógica: cada respuesta sale más barata cuanto mayor es el plan.
- Recargas: cada respuesta de recarga sale algo más cara que la del propio plan y la del
  siguiente, así que si se repite cada mes siempre sale mejor subir (lo vigila
  `tests/recargas.test.ts`). Recarga = pico puntual, no sustituto del plan.
- Prueba de 7 días con tarjeta en todos los planes. Precios sin IVA (solo profesionales).

## Formas de pago

- En la web y al contratar: **mensual** y **anual** («2 meses gratis», se pagan 10).
- **Trimestral** (10 % menos, redondeado a euros: 127 / 262 / 667 / 1.612 €): NO sale en la
  web. Se ofrece una sola vez justo después del primer cobro mensual (aviso en la campana, el
  móvil y correo) y queda como botón en Plan y facturación. Al aceptar se cobra el trimestre y
  se descuenta lo no usado del mes pagado.

## Upsells (en el momento en que se necesitan)

1. Al 80 % y al 100 % de las respuestas: aviso con recarga y sugerencia de subir de plan.
2. Cuenta extra a 97 €/mes desde el Básico (+1.000 respuestas).
3. Análisis de conversaciones extra a 10 €.
4. Acompañamiento (servicio caro, precio a medida): se ofrece a quien no termina la guía de
   inicio en los 7 días de prueba.
5. Pago trimestral tras el primer cobro; anual siempre disponible.

## Ofertas al darse de baja (una sola por suscripción, solo en mensual)

| Motivo | Oferta |
|---|---|
| Le resulta caro | Bajar al plan inferior (precio nuevo desde la renovación, límites ya) |
| Caro y ya está en Inicio | 30 % durante 3 meses |
| No lo usa / es temporal | Pausa a 1,99 €/mes hasta 3 meses |
| Resultados, configurar, otra herramienta, otro | 30 % durante 3 meses |

El descuento va siempre el último: los descuentos fuertes bajan lo que deja cada cliente y la
pausa recupera más que el descuento.

## Cobros fallidos

- Stripe reintenta el cobro 2 semanas (Smart Retries, 8 intentos, recomendado por Stripe).
- Avisos por correo, campana y móvil los días **0, 3, 7 y 12** (los días 0, 3 y 7 concentran
  casi 9 de cada 10 cobros recuperados tras un correo, según Baremetrics).
- Día 3: la IA se pausa (los datos no se tocan). Día 14: se cancela la suscripción y los datos
  se guardan 90 días. Al cobrar, todo vuelve solo.

## Qué medir y cuándo revisar

Revisión a los 3 meses de empezar a cobrar, con datos de Stripe y del panel de administradora:

- % de altas por plan, % que sube de Inicio a Básico en 3 meses, bajas por plan.
- Pruebas que acaban pagando (de cada 10).
- % que elige anual y % que acepta el trimestral.
- Cobros fallidos recuperados y cuántos se cancelan el día 14.
- Ofertas de baja aceptadas por tipo.

Reglas fijadas de antemano (criterio de Claude, no salen de un estudio):

- Si más del 40 % de las altas entra por Inicio y menos del 15 % sube en 3 meses: Inicio pasa
  a 67 €.
- Si menos de 2 de cada 10 pruebas acaban pagando: el problema es la puesta en marcha del
  producto, no el precio; no se tocan los precios.
- Si menos del 10 % elige anual: se destaca más el anual en la página de precios.
