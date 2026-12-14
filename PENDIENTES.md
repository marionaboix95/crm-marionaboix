# Pendientes del CRM GoodWood (actualizado 13 dic 2026)

Lista viva. Claude la sigue y guia a Mariona paso a paso (movil u ordenador).
Solo lo marcado con (Mariona) lo tiene que hacer ella; el resto lo monta Claude.

## Hecho el 15 dic 2026 (specs/goodwood/resultados-ventas-ab.md)
- Panel de resultados en el Dashboard (embudo todos/outbound/inbound, tasa de la IA, bienvenidas, «Explicar»).
- Ventas: enlace de agenda con código, cruce con Hotmart/Stripe/GHL, «sin asignar» y «Marcar como pagado».
- Test A/B en Cerebro. Resultados de los clientes en el panel de administradora. Idiomas: + portugués e italiano.
- [ ] Aplicar la migración 20261215090000_ventas_resultados_ab.sql en Supabase ANTES de publicar en main.
- [ ] (Mariona) Pegar la URL de ventas en Hotmart / Stripe / GHL (Ventas → Conecta dónde cobras).
- [ ] (Mariona) Capturas de su cuenta de prueba de ZeroChats para seguir comparando.
- [ ] Más adelante (Mariona, 15 dic 2026): pagos completos que no pasan por Hotmart ni Stripe. Hoy: «Marcar como pagado» en la ficha.
      Idea: cruzarlos con el panel de ventas de Franquiciados Online (repo FranquiciadosOnline/panel-franquiciados-online),
      que mande cada venta a la URL de ventas de la cuenta (fuente webhook: email, telefono, importe, id) y se unan solas.
- [ ] Bienvenidas «1 a 1» legales: que entren en el CRM los primeros mensajes escritos a mano en Instagram (eventos de mensaje enviado de Zernio) para medir el outbound real.

## Hecho la noche del 14 dic 2026
- Documento de closing metido como estrategia base de closing para todas las cuentas (y en «las dos» la IA tiene los dos métodos).
- Etapas del pipeline marcadas por llamada (las dos / solo setting / solo closing); las de closing salen en violeta.
- Mariona: revisar en el simulador una conversación que vaya a closing y otra a setting.

## Para mañana (estado del 13 dic 2026 por la noche)

Hecho hoy:
- Instagram → CRM funciona (webhook de Zernio «Settervia CRM» activo, con comentarios). IA de IG/FB y seguimientos APAGADOS hasta las pruebas (decision de Mariona). Barrido de GitHub cada 30 min apagado.
- Variables en Vercel: Zernio, avisos al movil, Calendly y Google. OpenRouter con 10 $ (tope de 50 $ en la clave «CRM»). Secrets de GitHub: APP_BASE_URL y AGENT_WORKER_SECRET.
- Calendarios con un clic (specs/goodwood/calendarios.md): Calendly (app «Settervia» en la cuenta de empresa) y Google (proyecto «Settervia», astral-reef-517618-g6, publicado en produccion, sin verificar) YA DISPONIBLES.
- Vista usuaria/administradora con un clic, panel de administradora con menu desplegable, Dashboard de setting, selector de cuenta, dispositivos de confianza 30 dias, guia de inicio reabierta para Mariona y su socio (los dos superadmins, plan interno).

Pendiente con Mariona:
1. GoHighLevel: la app «Settervia» del Marketplace (cuenta de desarrollador de mariona@socialseogrowth.com) ya tiene direccion de vuelta (…/api/calendarios/subcuenta/vuelta), permisos (calendars.readonly, calendars/events.readonly, contacts.readonly, locations.readonly) y webhook (…/api/webhooks/subcuenta-citas con AppointmentCreate/Update/Delete). Falta: generar las claves (Advanced Settings → Auth → Client Keys; el secreto se ve una vez) y pegarlas en Vercel como GHL_CLIENT_ID y GHL_CLIENT_SECRET; despues volver a publicar. Para que la instalen otras agencias hay que completar la ficha (logo, categoria, soporte, precio gratis) y enviarla a revision.
2. Probar la conexion de Google y Calendly desde el Calendario con su cuenta.
3. Pruebas del setter en el simulador → 5 conversaciones con seguidores nuevos en modo supervisado → seguimientos.
4. Repaso de textos del panel a español de España (tildes y ñ).

## Estado del 14 dic 2026 (revision completa)
- Vercel tiene: Supabase, DATABASE_URL, APP_BASE_URL, AGENT_WORKER_SECRET, LEADS_WEBHOOK_SECRET, OPENROUTER_API_KEY, AGENT_MODEL.
- Faltan en Vercel: ZERNIO_API_KEY, ZERNIO_WEBHOOK_SECRET, NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
  (las VAPID ya generadas y entregadas a Mariona). Resend y Stripe van con el dominio y la cuenta de Stripe.
- OpenRouter: saldo 0 $ (la IA no puede contestar hasta que haya saldo).
- Zernio: Instagram @marionaboix95 conectado (Facebook no). Webhook «CRM GoodWood (setter)» INACTIVO (26 fallos: sin
  las claves en Vercel respondia 401). Al pegar las claves: reactivarlo, renombrarlo a Settervia y comprobar comment.received.
- Formulario de la web -> CRM: probado el 14 dic 2026, funciona (contacto «Prueba de Claude (borrar)»).
- Botones de contratar sin Stripe: llevan a /contacto?pronto=1 («Avisadme cuando pueda empezar»). Correcto.

## Para que la IA conteste de verdad
- [ ] (Mariona) Pegar en Vercel las dos claves de Zernio, marcadas como Sensitive:
      ZERNIO_API_KEY (Zernio > Connections > API > Create API key) y
      ZERNIO_WEBHOOK_SECRET (Zernio > Webhooks > CRM GoodWood (setter) > Secret).
- [ ] (Mariona) Poner ~10 € de saldo en OpenRouter. Despues Claude pone el tope de gasto.
- [ ] Claude: redesplegar, comprobar que el webhook de Zernio entrega (reactivarlo si se apago).
- [ ] Probar en el simulador con sus 11 chats pendientes antes de encender el agente de Instagram.
- [ ] (Mariona) Decidir el aviso de IA (A: una linea en el primer mensaje / B: en la bio / C: como esta).
      El setter ya reconoce que se ayuda de un asistente si se lo preguntan.

## Palabras clave con lead magnet (14 dic 2026)
- [x] Migraciones 20261214140000 (campanas) y 20261214150000 (impagos y trimestral) aplicadas en Supabase el 14 dic 2026.
- [ ] Bucket de archivos (S3/R2) para subir documentos; mientras, las campanas usan enlace (Drive, Canva...).
- [ ] Con el dominio propio: APP_BASE_URL para que el enlace salga como settervia.com/d/...
- [ ] Probar con un post real de Instagram y de Facebook (comentario, datos, entrega, apertura).

## Cuentas y seguridad
- [ ] Verificacion en dos pasos obligatoria para administradoras (app de autenticacion).
- [ ] Registro de auditoria (quien cambia que).
- [ ] Rol "solo lectura" sin poder escribir.
- [ ] (Mariona) Activar 2FA en sus cuentas (GitHub, Vercel, Supabase, Zernio, OpenRouter, Google).
- [ ] (Mariona) Decidir entidad responsable de los datos, correo de privacidad y plazos de conservacion
      (para la politica de privacidad y el contrato con clientes).

## Correo y dominio
- [ ] (Mariona) Elegir dominio GoodWood (propuesta: goodwoodai.com/.es; proteccion goodwoodmj.com/.es).
      Claude lo deja en el carrito de Hostinger y le confirma el total antes de pagar.
- [ ] Configurar Resend con ese dominio (DNS) y borrar mail.marionaboix.com de Resend.
- [ ] Correos de invitacion y de contrasena temporal enviados desde la app.
- [ ] Poner la app en app.<dominio> en vez de marionaboix.vercel.app.

## Cobros (Stripe) — lo que falta para cobrar (la parte de la app ya esta hecha)
- Hecho (14 dic 2026): plan de precios confirmado por Mariona, fijo 3 meses. Todo en
  specs/goodwood/plan-precios.md: Inicio 47 / Basico 97 / Pro 247 / Premium 597 €/mes, recargas por plan,
  trimestral tras el primer cobro, ofertas de baja, cobros fallidos y reglas de revision.
- [ ] (Mariona) Crear la cuenta de Stripe a nombre de MAKTUB STAR LLC (EIN + cuenta de Mercury) y verificarla.
- [ ] (Mariona) Pegar en Vercel STRIPE_SECRET_KEY (primero la de prueba sk_test_ para ensayar) y volver a desplegar.
- [ ] Panel de administradora > "Sincronizar precios" y "Crear aviso de pagos" (lo hace Claude).
- [ ] (Mariona) Pegar en Vercel STRIPE_WEBHOOK_SECRET (el codigo que sale una sola vez al crear el aviso).
- [ ] (Mariona, en Stripe) Smart Retries: 8 intentos en 2 semanas. Al fallar todos: dejar la suscripcion
      como «vencida» (el CRM la cancela el dia 14 y manda los avisos de los dias 0, 3, 7 y 12).
      Apagar los correos de pago fallido de Stripe si ya estan los de Resend (para no duplicar); dejar el de
      tarjeta a punto de caducar. Portal de cliente: cambiar de plan (con los 4 planes, Inicio incluido),
      cancelar y descargar facturas.
- [ ] (Mariona) Cuenta en Resend con el dominio de Settervia verificado y pegar en Vercel RESEND_API_KEY y
      CORREO_REMITENTE (p. ej. «Settervia <avisos@settervia.com>»). Sin esto los avisos de cobro fallido y la
      oferta trimestral solo llegan a la campana y al movil.
- [ ] Prueba completa en modo prueba con tarjeta 4242 4242 4242 4242 (alta, fallo, reactivacion) y luego claves reales.
- IVA resuelto (13 dic 2026): solo pueden contratar profesionales y empresas. Al pagar es obligatorio el
  NIF/numero de IVA y la factura sale sin IVA (inversion del sujeto pasivo). Sin alta en el registro europeo.
- [ ] En Stripe: revisar de vez en cuando los numeros de IVA que salgan "no verificados" (Stripe los comprueba solo).
- [ ] Plan de Vercel Pro (~20 $/mes) antes de cobrar a nadie (Hobby no permite uso comercial).
- [ ] Supabase Pro (~25 $/mes) cuando haya clientes (copias de seguridad diarias).
- Accesos gratis: Mariona dice "fulano entra con plan X (gratis o no)" y se pone en Panel de administradora >
  Cambiar plan (opcion "Gratis (regalado)"). Una cuenta regalada nunca se bloquea por pagos.

## Web de venta (hecha 13 dic 2026: https://goodwood-setter.pages.dev, repo marionaboix95/goodwood-web)
- Hecho: web con planes, acompanamiento, FAQ, legales y formulario (los mensajes entran como contactos en el CRM
  de la cuenta principal, fuente "web"). Ya esta en el Panel SEO. Pagar en la web -> Stripe -> /bienvenida (crea su
  contrasena) -> entra al CRM con su plan. Si no termina el alta, sale en el panel de administradora.
- [ ] (Mariona) Dominio de GoodWood. Con el dominio: Cloudflare Pages + cambiar APP en js/web.js, canonical,
  sitemap y robots, y WEB_URL en Vercel. Despues, Search Console.
- [ ] (Mariona) Correo de contacto con el dominio para la web y la politica de privacidad.
- [ ] Revisar los textos legales con un abogado antes de vender (terminos, privacidad, aviso legal).
- [ ] Cuando haya clientes reales y permiso: testimonios y casos (nunca inventados).

## Modelo agencia (idea de Mariona, 13 dic 2026: «rollo GHL»)
- Hoy: página /agencias con formulario (plan a medida). Ya funciona: una cuenta por cliente, un usuario en varias cuentas.
- [ ] Panel de agencia: la agencia crea sus propias cuentas de cliente (hoy solo las crea la administradora).
- [ ] Precio por cuenta de cliente o paquete de cuentas + respuestas, y que la agencia ponga su precio a sus clientes
      (reventa): cobro a la agencia por Stripe, la agencia cobra a sus clientes por su cuenta (lo más simple) o
      refacturación automática más adelante.
- [ ] Marca blanca (logo y dominio de la agencia) cuando haya demanda.
- [ ] Decidir precios del plan agencia con datos de las primeras agencias interesadas.

## Calendario y GoHighLevel (hecho 13 dic 2026)
- [x] Calendario de citas dentro del CRM (/calendario): semana, citas a mano, estados (se hizo, no se presentó, cancelada).
- [x] Webhook de GoHighLevel por cuenta (/api/webhooks/ghl/<secreto>): crea la cita, reconoce al contacto (email, teléfono, Instagram o id de GHL) y lo pasa a «Agendado». Reprogramar y cancelar actualizan la misma cita.
- [ ] Mariona: entrar al CRM → Calendario → «Generar la URL» → Copiar, y en Cliento crear un workflow «Cita de cliente (reservada)» con la acción «Webhook» (POST) pegando esa URL. La URL lleva una clave: la pega ella.
- [ ] Más adelante: que el setter de IA ofrezca huecos libres del calendario sin salir del chat.

## Producto
- [ ] Aperturas a seguidores nuevos (tarea de Chrome) con aviso y modo conservador por defecto
      (10/dia semana 1, 20/dia semana 2, max 30/dia, tandas de 8, 2-5 min, 9-22 h, parar 48 h si hay aviso).
- [ ] Palabras clave tipo ManyChat por cuenta (comentario -> DM -> flujo hacia la llamada).
- [ ] Fuente del contacto (Instagram/Facebook) visible, filtros e informes de agendas por red y por persona.
- [ ] Notificacion de nueva agenda (equipo / Mariona) con nombre y usuario.
- [ ] Seguimientos automaticos (dia 2, 5, 8; recordatorios del enlace) - hoy la IA solo responde.
- [ ] Panel de calendario de agendas dentro de la app.
- [ ] Formulario y calendario en Cliento ("agenda insta") y enlace bajo marionaboix.com.
- [ ] Modulos (visitas, propiedades) sin tenant_id: no activar en cuentas de clientes.

## Hecho (13 dic 2026)
- Cuentas por usuario con aislamiento total, panel de administradora, cambio de panel, contrasena temporal.
- Perfil de Zernio por cuenta pagado desde la cuenta principal; solo Instagram y Facebook.
- Cerebro por cuenta (objetivo call setting/closing, instrucciones, negocio, documentos, historial).
- Planes Basico/Pro/Premium con limite de respuestas y uso/coste en el panel.
- Revision diaria de seguridad (04:37 Madrid).
- Modo claro/oscuro y colores GoodWood (turquesa del logo + azul noche) en todo el panel.
- Cobros con Stripe listos a falta de las claves: alta con prueba de 7 dias, portal de pago, aviso si falla el
  cobro, IA pausada a los 3 dias, reactivacion sola, estado de pago e ingresos en el panel, planes regalados.

## 13 dic 2026 · Pago anual, seguimientos y dos pasos
- Pago anual: al conectar Stripe, «Sincronizar precios» crea también los precios anuales (10 meses). Para cambiar de
  mensual a anual desde el portal de Stripe hay que permitirlo en la configuración del portal.
- Seguimientos automáticos: apagados en todas las cuentas. En Vercel se lanzan al entrar webhooks (como mucho cada
  10 min por instancia) y con el barrido diario. Para que salgan puntuales aunque no entren mensajes, activar el cron
  de .github/workflows/sweepers.yml (secretos APP_BASE_URL y AGENT_WORKER_SECRET en GitHub, los pega Mariona).
- Verificación en dos pasos: obligatoria para administradoras (Mariona la activa en Seguridad la primera vez que abra /admin).

## 13 dic 2026 · Recargas, montaje, voz/imágenes, agenda, comentarios, supervisado, informe
- Recargas de 1.000 respuestas con precio según el plan: Básico 99 €, Pro 69 €, Premium 55 €; Inicio sin recargas (a mano o automáticas con tope; recargar siempre sale más caro que subir de plan): necesitan Stripe.
- Notas de voz e imágenes: usan MEDIA_MODEL (por defecto google/gemini-2.5-flash) en OpenRouter.
- Aviso de nueva agenda al móvil: faltan NEXT_PUBLIC_VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY en Vercel (las pega Mariona)
  y que cada persona active las notificaciones en Configuración → Notificaciones desde la app instalada.
- Comentario a mensaje privado: al conectar Zernio, volver a correr `npm run zernio:webhook` para suscribir `comment.received`.

## 14 dic 2026 · Idioma de la IA por cuenta (hecho y publicado)
- El panel va siempre en español. Cada cuenta elige el idioma de su IA (es, ca, en, fr, de) en la guía de inicio
  (paso «Elige el idioma de tu setter», obligatorio para activar) y en Cerebro › «Idioma de tu IA».
- Casilla «si la persona me escribe en otro idioma, la IA sigue en el suyo» (activada por defecto).
- Va en todas las cuentas, también la de Mariona: sección IDIOMA que se añade al renderizar el prompt
  (src/lib/idiomas.ts, bloqueIdiomaDeCuenta en src/lib/agent/prompt.ts), en respuestas y en seguimientos.
- Base: columnas cerebros.idioma y cerebros.adaptar_idioma (migración 20261214130000, aplicada en Supabase).
- 14 dic 2026: las 22 migraciones estan apuntadas en _migraciones de Supabase (las que se aplicaron a mano se
  registraron; la 20261213000000 de permisos se volvio a ejecutar, es idempotente). Base comprobada contra el esquema.
