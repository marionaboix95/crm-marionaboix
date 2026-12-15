# Seguridad: registro diario

Una linea por dia de la revision automatica (dependencias, codigo de las ultimas 48 h,
secretos, webhooks, aislamiento entre cuentas, RLS).

| Fecha | Vulnerabilidades npm (prod) | Hallazgos | Corregidos | Notas |
|---|---|---|---|---|
| 2026-12-14 | 0 | 1 | 0 | Sin secretos en codigo ni historial; tablas nuevas con RLS; rutas de API con guardas o secreto/firma; admin exige 2 pasos. Pendiente: quitar un dispositivo de confianza no lo bloquea en el middleware (ver seguridad-pendiente.md). Tests, typecheck, lint y build en verde. |
| 2026-12-14 (tarde) | 0 | 2 | 2 | Corregido: el servidor comprueba en la base que el dispositivo de confianza sigue guardado (getCurrentMember/getUsuarioSesion); si se quito, /sin-acceso manda a poner el codigo. Corregido: «Quitar» ya no borra la fila sino que la caduca, para que tras «Quitar todos» el siguiente navegador no entre sin codigo como «primer dispositivo». Tests nuevos en tests/dispositivo.test.ts. |
| 2026-12-15 | 0 | 1 | 1 | Revisados los cambios desde la revision anterior (ventas, resultados, test A/B, Chrome, pendientes, simulador). Corregido: un asesor veia en /ventas y GET /api/ventas las ventas de toda la cuenta (nombre, correo y telefono del comprador de contactos ajenos); ahora solo las de sus contactos. Webhook de ventas con secreto por cuenta (24 bytes aleatorios); rutas de Chrome solo cuenta original; tablas nuevas (ventas, variantes_ia, calendarios_tipo, envios_chrome, chrome_ajustes) con RLS; sin secretos en codigo ni historial. Tests, typecheck, lint y build en verde. |
