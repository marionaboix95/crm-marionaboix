# Resultados, ventas atribuidas y test A/B (15 dic 2026, Mariona)

Inspirado en los paneles de ZeroChats (capturas de sus historias del 14 dic 2026) y mejorado.

## 1. Ventas: quién ha pagado y de qué conversación venía

Problema: el lead no deja correo ni teléfono en el chat; los deja al reservar en el calendario.

1. **Enlace de agenda con código.** Cada contacto tiene un código de 8 letras (`contacts.ref`).
   Todo mensaje que sale (IA, equipo o plantilla) pasa por `deliverMessage`, que añade
   `utm_content=sv_<ref>` a los enlaces de agenda: los de Cerebro → Objetivo y los calendarios
   conocidos (Calendly, cal.com, GoHighLevel/LeadConnector, TidyCal, zcal). Se apunta
   `conversations.enlace_enviado_at` (métrica «Enlaces enviados»).
2. **La reserva trae el código y los datos.** Calendly lo devuelve en `tracking.utm_content`;
   GoHighLevel en la atribución del contacto; Google en la descripción si va. El código manda
   sobre el correo y el teléfono. El correo y el teléfono de la reserva se guardan en la ficha
   (si ya tenía otros, en `email_reserva` / `telefono_reserva`).
3. **La venta se cruza sola.** URL por cuenta `/api/webhooks/ventas/<secreto>?fuente=hotmart|stripe|ghl|webhook`
   (Ventas → «Conecta dónde cobras»). Se busca al comprador por código, correo o teléfono (también
   los de la reserva). Si aparece: venta unida, etapa «ganada» del pipeline si existe, actividad
   y aviso «Nueva venta». Si no: «Ventas sin asignar», que el equipo une con un toque.
4. **A mano:** «Marcar como pagado» en la ficha (transferencia, Sequra, plazos).

Hotmart: Webhook 2.0 (compra aprobada/completa; reembolso, chargeback). Stripe (del cliente):
`checkout.session.completed` (solo pagos únicos), `invoice.paid`, `charge.refunded`. GoHighLevel:
acción Webhook de un workflow (pago recibido / oportunidad ganada), importe en Custom Data si no
viene solo. Genérico: `email`, `telefono`, `importe` (euros), `producto`, `id`.

Límite conocido: si paga con un correo y un teléfono distintos de los del chat y la reserva, no
hay forma automática de saberlo → «sin asignar».

## 2. Panel de resultados (Dashboard)

Embudo por conversaciones del periodo (7/30/90 días), con pestañas Todos / Outbound / Inbound:
Entraron → Respondieron (escribió tras nuestro primer mensaje) → Llegaron a propuesta (enlace) →
Agendaron → Pagaron. Tarjetas: tasa de tu IA (agendan ÷ responden), tasa total, conversaciones
nuevas, contestó tu IA, enlaces enviados, agendados («X ya pagaron») y ventas generadas, todas
contra el periodo anterior. Embudo de bienvenidas (outbound) con «se quedan en 1 o 2 mensajes».
Gráfica diaria, tabla por red y resultados del test A/B.

**Explicar** (mejor que el suyo): no explica el número, dice en qué paso se pierden y qué cambiar
(reglas en `src/lib/metricas-reglas.ts`, sin coste de IA). Con menos de 20 conversaciones no
saca conclusiones.

La comparación con un setter usa 1.500 €/mes (constante `COSTE_SETTER_MES`): es una estimación
y se puede cambiar.

## 3. Test A/B de la IA (Cerebro → Test A/B)

La base es el cerebro tal cual. Cada variante añade instrucciones encima y se lleva un % de las
conversaciones nuevas (la base ≥ 10 %). Por plan (Mariona, 15 dic 2026: «en planes superiores»):
Inicio y Básico sin test A/B; Pro 1 variante activa; Premium hasta 3 (`testAB` en config/planes.ts).
Si una cuenta baja de plan, sus conversaciones vuelven a la versión base. Cada conversación mantiene su versión.
Sin ganador hasta 50 respuestas por versión.

## 4. Administradora

Uso y costes → «Resultados de los clientes»: conversaciones, respuestas, agendas, tasa y ventas
atribuidas de cada cuenta, con avisos (sin ventas conectadas, ventas sin asignar, revisar
cerebro). Solo cifras, nunca conversaciones.

## 5. Idiomas

La IA admite también portugués e italiano (español, catalán, inglés, francés, alemán, portugués, italiano).

## Base

Migración `20261215090000_ventas_resultados_ab.sql` (idempotente): `contacts.ref`,
`conversations.enlace_enviado_at`, `conversations.variante_id`, `tenants.ventas_webhook_secreto`,
tablas `ventas` y `variantes_ia` con RLS.

## 14 dic 2026 · Flechas y «Tu negocio» (capturas de ZeroChats de Paula Sanchiz)

- Comparaciones con flecha (verde = mejora, rojo = empeora; en minutos, dias y no presentados bajar es bueno).
- «Tu periodo» como ZeroChats: dos tasas grandes (tasa de tu IA, tasa de conversaciones totales) + cuatro cifras, con «Hasta hoy».
- «Tu negocio» (no lo tiene ZeroChats): ingresos, retorno de Settervia (ingresos ÷ precio del plan en el periodo; no sale
  con cortesia o sin plan de pago), ticket medio, valor de cada agenda, asistencia (realizadas ÷ realizadas + no_asistio,
  aviso de llamadas pasadas sin marcar), cierre en llamada (ventas ÷ realizadas), primera respuesta de la IA (mediana) y
  dias hasta agendar (mediana). Se quita «Nx lo que costaria un setter» (era un supuesto de 1.500 €/mes).
- Grafica de bienvenidas enviadas / respondidas por dia.
- Embudo coherente: quien agenda cuenta tambien como «respondio» y «propuesta» (antes podia salir agendaron > propuesta).

## 15 dic 2026 · Panel según el objetivo (call setting / closing)

Decisiones de Mariona: solo se miden las cifras de la IA (no de cada setter humano); «cualificado» en closing = la IA hizo
las cinco preguntas (situación, objetivo con cifra y plazo, qué le frena, importancia, dispuesto a invertir) y dijo que sí;
la asistencia la marca el equipo donde trabaje (panel de Joan → GHL → Settervia, o en el calendario de Settervia);
cada cliente conecta y marca sus propios calendarios.

- Calendario › «¿Qué es cada calendario?» (`calendarios_tipo`, por id o nombre): call setting / closing / no contar.
  Con un solo objetivo, lo no marcado cuenta como ese objetivo; con «las dos», lo no marcado no cuenta y se avisa.
- Cada cita guarda `calendario_id` (GHL `calendarId`, Calendly `event_type`).
- Pasó al closer = tras una cita de setting, otra en un calendario de closing (o el equipo marca «pasa al closer»).
- Herramienta del agente `marcar_cualificacion` (siempre activa): guarda las respuestas en `contacts.cualificacion` y
  marca `cualificado_at` (sí) o `descartado_at` (no). La estrategia de closing le dice cuándo llamarla.
- Panel: pestañas Todo · Call setting · Closing (solo con «las dos»); embudos de 7 y 6 pasos con flechas; asistencia
  al setting y al cierre, % que pasan al closer, descartados por la IA, cierre en llamada.
- «¿Cómo han ido estos settings?»: settings pasados sin marcar y sin cita de closing después (30 días), con botones
  pasa al closer / no cualifica / no vino / volver a llamar (`POST /api/citas/:id/resultado`).
- Arreglo: la regla de `cerebros.objetivo` no admitía 'ambos' (guardar «las dos» fallaba).

## 15 dic 2026 · Forma de los mensajes y calendarios con condición

- `src/lib/agent/forma.ts`: sin ¿ ¡ siempre; cada bloque separado por línea en blanco (o «|||») sale como mensaje
  distinto (máx. 3, con una pausa corta entre ellos); si la respuesta es larga (>280) o tiene varias preguntas, una
  pasada al modelo para acortarla y, como último recurso, se deja solo la última pregunta. Seguimientos: sin ¿ ¡.
- Cerebro › Objetivo › «Otros calendarios para casos concretos» (`cerebros.enlaces_extra`, máx. 5, `/api/cerebro/enlaces`):
  nombre, enlace y cuándo usarlo. Van al bloque ENLACES DE AGENDA del prompt.
