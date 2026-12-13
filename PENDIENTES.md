# Pendientes del CRM GoodWood (actualizado 13 dic 2026)

Lista viva. Claude la sigue y guia a Mariona paso a paso (movil u ordenador).
Solo lo marcado con (Mariona) lo tiene que hacer ella; el resto lo monta Claude.

## Para que la IA conteste de verdad
- [ ] (Mariona) Pegar en Vercel las dos claves de Zernio, marcadas como Sensitive:
      ZERNIO_API_KEY (Zernio > Connections > API > Create API key) y
      ZERNIO_WEBHOOK_SECRET (Zernio > Webhooks > CRM GoodWood (setter) > Secret).
- [ ] (Mariona) Poner ~10 € de saldo en OpenRouter. Despues Claude pone el tope de gasto.
- [ ] Claude: redesplegar, comprobar que el webhook de Zernio entrega (reactivarlo si se apago).
- [ ] Probar en el simulador con sus 11 chats pendientes antes de encender el agente de Instagram.
- [ ] (Mariona) Decidir el aviso de IA (A: una linea en el primer mensaje / B: en la bio / C: como esta).
      El setter ya reconoce que se ayuda de un asistente si se lo preguntan.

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

## Cobros (Stripe)
- [ ] (Mariona) Decidir precios finales y si hay prueba gratis (ver analisis de mercado en la spec).
- [ ] (Mariona) Cuenta de Stripe (o usar la que ya tiene) y decidir con que sociedad factura.
- [ ] Claude: Stripe Billing con Checkout y portal de cliente; webhooks que actualizan el plan;
      reintentos automaticos; aviso en la app si falla el cobro; a los 3 dias se para la IA;
      al pagar se reactiva sola. Columna "estado de pago" en el panel de administradora.
- [ ] Plan de Vercel Pro (~20 $/mes) antes de cobrar a nadie (Hobby no permite uso comercial).
- [ ] Supabase Pro (~25 $/mes) cuando haya clientes (copias de seguridad diarias).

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
