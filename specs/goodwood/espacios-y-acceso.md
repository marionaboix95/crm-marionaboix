# Spec: espacios (varias cuentas de Instagram) y acceso seguro

**Carril**: completo (toca el modelo de datos, la autenticacion y el nucleo)
**Estado**: borrador
**Fecha**: 2026-12-13
**Escrita antes del codigo**: si (salvo F1-a, boton de mostrar contrasena, ya hecho)

## Problema

Hoy el CRM es de una sola cuenta: un Instagram, un pipeline, un cerebro. Mariona quiere
que en la misma app cada persona entre con su usuario y vea solo los espacios a los que
tiene acceso, que cada espacio tenga su Instagram, su pipeline y su cerebro, y que una
persona pueda tener acceso a varios espacios (por ejemplo Marta en "Mariona Boix" y en
"Social Growth"). Es tambien la base para venderlo como SaaS.

## Decisiones de la duena

- D1 Cada cuenta de Instagram es un espacio. Un espacio tiene su Instagram conectado, su
  pipeline, sus contactos, su cerebro (instrucciones, documentos, memoria) y su interruptor
  de IA. Social Growth no tiene la rama de "llamada con Mariona".
- D2 Las personas entran con correo y contrasena, con verificacion en dos pasos y boton de
  mostrar contrasena. Se pueden guardar en el gestor de contrasenas y desbloquear con la cara.
- D3 Mariona es la duena: entra en todos sus espacios y controla todos los cerebros. Nadie
  entra en un espacio si no le han invitado.
- D4 Una persona puede tener acceso a varios espacios y cambia entre ellos desde la app.

- D5 (13 dic) Dos paneles: el de **administradora de la plataforma** (solo Mariona) y el
  de **usuario** (cada cuenta). En el de administradora ve todas las cuentas y usuarios de la
  app, su estado y su plan (por ahora ningun plan; mas adelante cada uno tendra el suyo).
- D6 (13 dic) Alta de usuarios desde el panel de administradora: nombre, correo y una
  contrasena temporal. Se le envia por correo y, al entrar la primera vez, la app le obliga
  a crear una contrasena nueva antes de hacer nada. Al darle de alta se le crea su propio
  panel de usuario (su cuenta), igual al de Mariona y vacio, donde conecta su Instagram,
  tiene su cerebro y puede anadir a su equipo.

- D7 (13 dic) Cada cuenta puede conectar Instagram, Facebook (Messenger) y TikTok. Cada
  contacto muestra su fuente (Instagram, Facebook, TikTok) en el pipeline y en su ficha, y
  hay filtros e informes por fuente: cuantos entran, cuantos contestan y cuantas llamadas
  agendadas de cada red.

## Escenarios

1. **Entrar** — Marta abre la app, escribe correo y contrasena (o la rellena el llavero con
   Face ID), introduce el codigo de 6 cifras de su app de autenticacion y entra.
2. **Cambiar de espacio** — arriba elige "Mariona Boix" o "Social Growth"; inicio, pipeline,
   mensajes, contactos, calendario, informes y cerebro pasan a ser los de ese espacio.
3. **Crear espacio** — la duena pulsa "Nuevo espacio", le pone nombre y pulsa
   "Conectar Instagram": se abre el inicio de sesion de Instagram y vuelve conectado.
4. **Invitar** — la duena invita a Marta por correo a un espacio con un rol. Marta recibe el
   enlace, define su contrasena y activa la verificacion en dos pasos.
5. **Cerebro propio** — en cada espacio, quien tenga permiso edita su cerebro; el setter de
   ese espacio solo lee el suyo.
6. **Alta por la administradora** — Mariona abre Administracion > Usuarios > Nuevo, pone
   nombre, correo y contrasena temporal. Al usuario le llega un correo con el acceso; entra,
   la app le pide una contrasena nueva y despues ve su panel vacio con "Conectar Instagram".
7. **Ver la plataforma** — en Administracion, Mariona ve la lista de cuentas: nombre,
   propietario, correo, fecha de alta, ultimo acceso, Instagram conectado, IA activa, plan.
8. **Sin acceso** — alguien sin invitacion a un espacio no lo ve en la lista y cualquier
   peticion a sus datos responde 404.

## Requisitos

Acceso
- FR-001 Inicio de sesion con correo y contrasena; contrasenas nuevas de 12 caracteres o mas.
- FR-002 Boton de mostrar/ocultar contrasena en todos los campos de contrasena. HECHO.
- FR-003 Campos con autocomplete correcto (email, current-password, new-password) para que
  el llavero de iCloud (Face ID), Google o 1Password los ofrezcan y guarden. HECHO.
- FR-004 Verificacion en dos pasos con codigo (TOTP, Supabase MFA). Obligatoria para
  propietarias y administradores; la app exige nivel AAL2 antes de mostrar datos.
- FR-005 Llaves de acceso (passkeys / Face ID sin contrasena) cuando Supabase las saque de
  fase experimental; hasta entonces, Face ID via el gestor de contrasenas.
- FR-006 Registro publico cerrado: solo se entra por invitacion. HECHO en el proveedor.
- FR-007 Limite de intentos de inicio de sesion (el del proveedor) y cierre de sesion en
  todos los dispositivos desde Ajustes.

Espacios
- FR-010 Tabla de espacios (la actual `tenants`) y tabla de miembros por espacio
  (usuario, espacio, rol: propietaria | administrador | equipo | solo lectura).
- FR-011 Todas las tablas de negocio con `tenant_id` obligatorio; toda consulta del servidor
  filtra por el espacio activo y comprueba que el usuario es miembro.
- FR-012 RLS por pertenencia al espacio en todas las tablas (red de seguridad de la API publica).
- FR-013 Espacio activo en una cookie firmada; el servidor la valida en cada peticion.
- FR-014 Pipeline, agente, cerebro, plantillas y automatizaciones por espacio.
- FR-015 Cerebro guardado en la base por espacio, con historial de versiones y boton de
  restaurar (sustituye a `config/cerebro.ts`).
- FR-016 Conexion de Instagram por espacio con un perfil de Zernio por espacio; el webhook
  identifica el espacio por la cuenta conectada.
- FR-017 Registro de actividad (quien entro, quien cambio el cerebro, quien activo la IA).

Canales y fuente
- FR-050 Pantalla "Canales" por cuenta con botones Conectar Instagram, Conectar Facebook y
  Conectar TikTok (via Zernio, un perfil por cuenta).
- FR-051 Instagram y Facebook: mensajes directos completos (el setter conversa).
- FR-052 TikTok: Zernio solo permite responder comentarios en publico, no mensajes directos.
  El setter no conversa por TikTok; los comentarios con palabra clave crean el contacto con
  fuente TikTok y se le invita a seguir la conversacion por Instagram o la agenda.
- FR-053 Cada contacto guarda su fuente (canal por el que entro) y se muestra como icono en
  el pipeline, la lista y la ficha.
- FR-054 Filtros por fuente en pipeline, contactos e informes; informe de llamadas agendadas
  por fuente y por miembro del equipo.

- FR-055 YouTube: ver FR-074 (solo fuente, sin automatizacion).

Palabras clave (tipo ManyChat)
- FR-060 Seccion "Palabras clave" por cuenta: palabra, red (Instagram, Facebook, TikTok,
  YouTube), donde aplica (todas las publicaciones o una concreta, comentarios o mensajes),
  respuesta publica opcional y primer mensaje privado (solo Instagram y Facebook).
- FR-061 Tras el primer mensaje, la conversacion la lleva el setter con el cerebro de la
  cuenta; el destino siempre es la llamada.
- FR-062 Cada disparo crea o actualiza el contacto con su fuente y la palabra clave que uso,
  y suma en el informe por palabra clave (cuantos entran, contestan y agendan).

Aperturas a nuevos seguidores (desde el Chrome de cada usuario)
- FR-070 Disponible para todas las cuentas, desactivado por defecto. Para activarlo, el
  usuario conecta su Instagram en su navegador y acepta una advertencia clara: es una
  automatizacion no oficial y puede provocar avisos o bloqueos de Instagram.
- FR-071 Modo conservador por defecto y obligatorio las 2 primeras semanas: 10 aperturas al
  dia la 1.a semana, 20 la 2.a; maximo 30/dia, 8 por tanda, 2-5 min entre aperturas, solo de
  9:00 a 22:00 de su zona horaria. El usuario puede bajar los limites, nunca superar el maximo.
- FR-072 Parada automatica 48 h ante cualquier aviso de Instagram, con notificacion al usuario.
- FR-073 Textos variados, sin enlaces en el primer mensaje, y aviso de IA segun el art. 50.

Aperturas a nuevos seguidores (por cuenta)
- FR-070 Cada cuenta puede activar "Escribir a nuevos seguidores". Funciona desde la
  pestana de Chrome de esa persona (Claude en Chrome) con su Instagram abierto.
- FR-071 Antes de activarlo, advertencia clara: es una automatizacion fuera de la API
  oficial, Instagram puede limitar o bloquear la cuenta, y es responsabilidad del usuario.
  Hay que aceptarla para activarlo.
- FR-072 Modo conservador por defecto y obligatorio las 2 primeras semanas: 10 aperturas/dia
  la semana 1, 20 la semana 2; despues como maximo 30/dia; tandas de 8 como maximo; 2-5
  minutos entre aperturas; solo de 9:00 a 22:00. El usuario puede bajar los limites pero no
  superar los maximos.
- FR-073 Si Instagram muestra cualquier aviso, se para todo 48 h y se avisa al usuario.
- FR-074 YouTube: solo como fuente (enlace con ?fuente=youtube en descripcion y comentario
  fijado), sin automatizacion de comentarios.

Paneles
- FR-080 Mariona (superadmin) tiene panel de administradora y panel de usuario, con un
  boton para cambiar entre los dos. El resto de usuarios solo ve el panel de usuario.

Administracion de la plataforma
- FR-040 Rol de plataforma "superadmin" (solo Mariona), distinto de los roles dentro de una cuenta.
- FR-041 Pantalla Administracion > Usuarios y cuentas: listado, alta, desactivar, plan.
- FR-042 Alta con contrasena temporal enviada por correo; marca "debe cambiar contrasena";
  hasta cambiarla, la app solo muestra la pantalla de nueva contrasena. La temporal caduca a
  los 7 dias si no se usa.
- FR-043 Envio de correos con un proveedor (p. ej. Resend) desde el dominio de la marca.
- FR-045 La superadmin tiene un interruptor "Vista administradora / Vista usuario": en vista
  usuario ve su propio panel como cualquier usuario. Un usuario normal solo tiene vista usuario.
- FR-044 El superadmin no lee conversaciones de cuentas ajenas por defecto; ve datos de
  gestion (estado, plan, uso). Acceso al contenido solo si el cliente lo autoriza (soporte).

Panel
- FR-020 El panel GoodWood (inicio, pipeline, mensajes, contactos, calendario, informes,
  cerebro, integraciones) vive dentro de la app y respeta el espacio activo.

Venta (mas adelante)
- FR-030 Alta de clientes, prueba y suscripcion (Stripe). Vercel en plan de pago.
- FR-031 Condiciones de uso, politica de privacidad de la app y acuerdo de encargo del
  tratamiento con cada cliente. Aviso de IA activado por defecto.

## Fases

1. F1 Acceso: mostrar contrasena (hecho), contrasenas de 12+, verificacion en dos pasos
   obligatoria para admins, cerrar sesion en todos los dispositivos.
2. F2 Espacios: miembros por espacio, tenant_id obligatorio, RLS por espacio, selector.
3. F3 Por espacio: cerebro en base con historial, Instagram por espacio, agente por espacio.
4. F4 Panel dentro de la app.
5. F5 Venta: cobros, legal, pruebas de seguridad externas.

## Riesgos

- F2 toca casi todas las consultas: hay que cubrirla con tests de aislamiento (un usuario
  de un espacio nunca ve datos de otro) antes de usarla con datos reales.
- Mientras no exista F2, cada cuenta va en su propia instalacion (aislamiento total).

## Estado (13 dic 2026, rama `espacios`)

Hecho y probado (typecheck, lint, 57 tests, build, y prueba de aislamiento en modo local
con dos cuentas: listados, fichas, conversaciones, envio, operaciones, actividades,
exportacion, prompt y cookie manipulada; todo lo ajeno responde 404):

- FR-010/011/012/013: cuentas, `tenant_members`, `tenant_id NOT NULL` en todas las tablas
  de negocio, RLS de lectura por membresia, cuenta activa en cookie validada en cada peticion.
- FR-014 (parcial): pipeline, agente, ajustes, automatizaciones y plantillas por cuenta. Las
  cuentas nuevas reciben el pipeline de config, agente apagado y prompt generico; el cerebro
  de config/cliente.ts solo vale para la cuenta original.
- FR-040/041/042/043/044: superadmin, panel de administradora (usuarios, cuentas, plan,
  estado, ultimo acceso, Instagram, IA, numero de contactos sin ver datos), nuevo usuario
  con su cuenta, clave temporal de 7 dias con cambio obligatorio, nueva clave temporal,
  activar/desactivar (desactivar cierra sus sesiones).
- FR-080: enlace al panel de administradora y selector de cuenta en el menu.
- FR-004: contrasenas de 12+ caracteres comprobadas en el servidor.
- Huecos previos cerrados: `POST /api/deals`, `POST /api/activities` y `PUT /api/pipeline`
  no exigian sesion; pipelines, etapas, ajustes del agente, canales y plantillas pasan a
  ser solo de admin de la cuenta; el webhook de leads ya no queda abierto sin secreto.

Pendiente:

- FR-015: perfil de Zernio por cuenta. Hoy una cuenta de Instagram se registra a nombre de
  la cuenta que la conecta (callback); si el evento `account.connected` llega antes que el
  callback, la adopta la cuenta original. Hasta tener perfil por cuenta, conectar canales en
  cuentas de clientes no se habilita.
- FR-016: registro de auditoria. FR-005/006: 2FA obligatorio para admins (AAL2).
- FR-017: cerebro por cuenta editable con historial en la app.
- FR-050..074: canales TikTok/Facebook por cuenta, fuente con filtros, palabras clave,
  aperturas con modo conservador.
- Modulos (visitas, propiedades): sus tablas no tienen `tenant_id`; estan inactivos y no se
  activan en una cuenta de cliente hasta migrarlos.
- Rol `lectura`: hoy ve como `equipo`; falta bloquear escrituras.

## Cambios de Mariona (13 dic 2026, tarde)

- **Canales: solo Instagram y Facebook.** YouTube fuera (tambien como fuente). TikTok fuera:
  por la API (Zernio) TikTok no permite mensajes directos, solo responder comentarios
  publicos, asi que no sirve para el setter. Sustituye FR-050..055 y FR-074.
- **Zernio por cuenta (FR-015, hecho):** una sola cuenta de Zernio (la de Mariona, que paga
  todo) y un perfil por cuenta del CRM, creado al conectar la primera red. Cada usuario
  conecta su Instagram/Facebook dentro de su perfil; los webhooks se reparten por perfil.
- **Cerebro por cuenta (FR-017, hecho):** pagina Cerebro con 3 pasos (como habla, tu negocio,
  documentos PDF/Word/txt/md/csv; se guarda solo el texto), historial con "volver a esta" y
  boton Probar mi IA. Los documentos entran al prompt marcados como datos, no ordenes.
- **Planes (FR-030, hecho):** Basico 500 €/2.000 respuestas, Pro 1.000 €/5.000, Premium
  2.000 €/12.000 al mes; gratis durante el lanzamiento y cada cuenta elige. Sin plan la IA
  no responde; la cuenta original es "interno" sin limite. Al llegar al limite la IA para y
  la conversacion queda marcada para una persona. El panel de administradora muestra uso y
  coste estimado (~0,01 €/respuesta).
