# Campañas de palabra clave con lead magnet (13-14 dic 2026, Mariona)

## Qué pidió
Infoproductores que regalan un documento: «comenta GUÍA y te la mando». Subir el documento, poder pedir datos
antes (como ManyChat) y guardarlos en el CRM, con un primer mensaje que tenga sentido para cada negocio
(nada de «¿para qué la quieres usar?»). En la web, en el panel de usuario y en el de administradora.

## Competencia (14 dic 2026, páginas públicas)
- ManyChat: el plan gratis da 4 disparadores activos y 25 contactos; Essential (14-17 $/mes) da automatizaciones
  ilimitadas y recogida de datos. Orden de su flujo: mensaje de apertura → email → seguir la cuenta → enlace → recordatorio.
- SetSmart: «todos los planes incluyen todas las funciones, solo pagas por volumen».
- Decisión: **sin límite de campañas en ningún plan** (tope técnico de 50 por cuenta, `config/planes.ts › LEAD_MAGNETS`).
  Lo que se paga son las respuestas de la IA, como hasta ahora.

## Cómo funciona
1. Comentario con la palabra (Instagram o Facebook) → `src/lib/comentarios.ts` mira primero las campañas
   (`src/lib/lead-magnet.ts › prepararEntrega`) y, si no hay ninguna, la regla general de comentario a privado.
2. Respuesta privada de Meta (una por comentario, 7 días) con el primer mensaje de la campaña:
   - sin datos: lleva el enlace `/d/<código>` (cuenta aperturas y redirige al archivo o al enlace);
   - con datos: pide el primero y NO lleva enlace.
   Siempre acaba en pregunta: si no contestan, Meta no abre la conversación.
3. Si contesta, el setter recibe el bloque LEAD MAGNET (campaña, de qué va, qué se le mandó, qué falta), pide los
   datos de uno en uno, los guarda con `actualizar_contacto` y llama a `entregar_lead_magnet`, que comprueba los datos
   y devuelve el enlace. Al unir la persona con la campaña: etiqueta «lead magnet: <nombre>», nota y etapa (si se eligió).
4. Después: «Sigue hablando para agendar» (por defecto, estrategia de setting) o «Solo lo entrega».
5. Primer mensaje: «Proponer con IA» lo escribe con el método (da lo prometido, conecta con el tema del documento y
   pregunta por su situación actual; sin ¿ ni ¡). El cliente lo revisa.

## Pantallas
- Panel de usuario: menú «Palabras clave» (`/campanas`): lista con comentarios, entregados y abiertos (30 días),
  personas de cada campaña (estado, email, teléfono, enlace al contacto), crear/editar/pausar/borrar.
- Panel de administradora: por cuenta, palabras clave activas y documentos entregados en 30 días.
- Web: funciones, precios (incluido en todos los planes), comparativa y términos.

## Datos
Migración `20261214140000_campanas_lead_magnet.sql`: `campanas_lead` y `entregas_lead` (RLS). Archivos en el bucket
(`lead-magnets/<cuenta>/...`); sin bucket configurado, solo enlace.

## Pendiente
- Aplicar la migración en la base de producción.
- Bucket (S3/R2) para subir archivos; mientras tanto, enlace de Drive/Canva/Notion.
- `APP_BASE_URL` con el dominio propio para que el enlace sea settervia.com/d/...
- Probar con una publicación real en Instagram y Facebook.
