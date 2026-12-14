# Seguridad: registro diario

Una linea por dia de la revision automatica (dependencias, codigo de las ultimas 48 h,
secretos, webhooks, aislamiento entre cuentas, RLS).

| Fecha | Vulnerabilidades npm (prod) | Hallazgos | Corregidos | Notas |
|---|---|---|---|---|
| 2026-12-14 | 0 | 1 | 0 | Sin secretos en codigo ni historial; tablas nuevas con RLS; rutas de API con guardas o secreto/firma; admin exige 2 pasos. Pendiente: quitar un dispositivo de confianza no lo bloquea en el middleware (ver seguridad-pendiente.md). Tests, typecheck, lint y build en verde. |
