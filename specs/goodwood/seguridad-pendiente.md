# Seguridad: pendiente

Fallos encontrados en la revision diaria cuyo arreglo es grande o arriesgado para
aplicarlo solo. Cada entrada: fecha, que, riesgo y propuesta. Se borra al arreglarlo.

## 2026-12-14 · Quitar un dispositivo de confianza no lo bloquea en el middleware

- **Que**: el middleware (`src/lib/supabase/middleware.ts`) solo comprueba la firma y la
  caducidad de la cookie `sv_dispositivo` (`leerCookieDispositivo`), no que el dispositivo
  siga en `dispositivos_confianza`. Al pulsar «Quitar» o «Quitar todos» en Seguridad se borra
  la fila, pero ese navegador sigue entrando sin codigo hasta 30 dias. Solo el panel de
  administradora (`estadoDosPasos` -> `dispositivoDeConfianza`) mira la base.
- **Riesgo**: medio. Quien tenga la contrasena y un navegador que ya fue de confianza (un
  ordenador prestado, un movil perdido) se salta el segundo paso aunque la persona lo haya
  quitado. Los datos de otras cuentas y el panel de administradora siguen protegidos.
- **Propuesta**: el middleware corre en edge y no puede usar Drizzle. Opciones: (a) pasar a
  `proxy.ts` (runtime Node en Next 16) y llamar a `dispositivoDeConfianza`; (b) comprobar la
  fila en `getCurrentMember()` (servidor) cuando la sesion no es aal2 y la cookie es la que
  deja pasar, devolviendo 401 si ya no existe; (c) al quitar un dispositivo, cerrar tambien
  las sesiones de Supabase de ese usuario (`auth.admin.signOut` con scope `others`). La (c)
  es la mas pequena y cubre «Quitar todos»; para quitar uno solo hace falta (a) o (b).
