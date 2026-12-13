# Conectar calendario con un clic (13 dic 2026, Mariona)

Cada cuenta conecta el calendario donde sus leads reservan la llamada, con un solo clic:
Google Calendar, GoHighLevel o Calendly. Las citas entran solas al Calendario del CRM, se
enlazan con su contacto (o lo crean), el lead pasa a «Agendado» y el equipo recibe el
aviso de nueva agenda. Disponible en todos los planes.

## Como conecta cada uno

| Proveedor | Conexion | Como llegan las citas |
|---|---|---|
| Calendly | OAuth (app de Settervia en developer.calendly.com) | Al conectar, el CRM crea una suscripcion de webhook `invitee.created` + `invitee.canceled` con scope `user` y una clave de firma propia. Llega a `/api/webhooks/calendly/<conexionId>` y se comprueba la firma `Calendly-Webhook-Signature`. Funciona en el plan gratis de Calendly (lo confirma su FAQ de desarrolladores). |
| GoHighLevel | OAuth de una app del Marketplace de GHL (subcuenta) | El webhook de la app (AppointmentCreate/Update/Delete) llega a `/api/webhooks/ghl-app`. No se fia del cuerpo: con el `locationId` busca la conexion y vuelve a leer la cita y el contacto con la API de GHL usando el token de esa subcuenta. El metodo antiguo (URL secreta pegada en un workflow) se mantiene como alternativa. |
| Google Calendar | OAuth de Google (scope `calendar.events.readonly`) | Lectura periodica del calendario principal con `syncToken`. Cuenta como cita un evento con al menos un invitado que no es el dueno del calendario. Se sincroniza al abrir el Calendario y en el barrido. |

Una conexion por proveedor y cuenta. Se puede desconectar: se borra la suscripcion de
Calendly, se revoca el token de Google y se borran los tokens.

## Seguridad

- Tokens de acceso y refresco cifrados (AES-256-GCM) con `CIFRADO_CLAVE` o, si falta, una
  clave derivada de `AGENT_WORKER_SECRET`. Si se cambia esa clave hay que volver a conectar.
- La tabla `conexiones_calendario` tiene RLS sin politicas: solo el servidor la lee.
- El `state` del OAuth va firmado (HMAC) con la cuenta, la persona, el proveedor y la
  caducidad (10 min), y ademas atado al navegador con una cookie httpOnly.
- Solo administradoras de la cuenta conectan y desconectan.

## Variables (Vercel)

`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `CALENDLY_CLIENT_ID`, `CALENDLY_CLIENT_SECRET`,
`GHL_CLIENT_ID`, `GHL_CLIENT_SECRET`. Sin ellas el boton sale como «Muy pronto».
Direcciones de vuelta: `<APP>/api/calendarios/<proveedor>/vuelta` (GoHighLevel: `subcuenta` en vez de `ghl`, y webhook `<APP>/api/webhooks/subcuenta-citas`, porque GHL no admite «ghl» en sus URLs).

## Limites conocidos

- Google: mientras Google no verifique la app, los usuarios ven un aviso de «app no
  verificada» y hay un maximo de 100 usuarios. La verificacion pide dominio propio.
- GoHighLevel: la app del Marketplace hay que crearla y, para que la instalen otras
  agencias, publicarla (o dejarla privada y compartir el enlace).
