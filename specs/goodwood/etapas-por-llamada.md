# Etapas por llamada y metodo de closing (14 dic 2026, Mariona)

- Cada etapa del pipeline tiene `llamada`: `ambas` (por defecto), `setting` o `closing`.
  Se elige al crear la etapa («¿Para que llamada es?») y en el editor del pipeline.
- En el tablero, las de solo closing llevan borde superior violeta y la etiqueta «Closing";
  las de solo setting, la etiqueta «Setting» en azul. «Las dos» no lleva marca.
- La IA ve la marca en el contexto del PIPELINE («[solo camino de closing]»), asi que con el
  objetivo «las dos» mueve a cada persona por las etapas de su camino.
- La etapa «Agendado a venta» que crea el objetivo «las dos» nace como closing.
- Estrategia base de closing (src/lib/estrategia.ts) reescrita desde el documento
  «Appointment setter · Objetivo closing» de Social Leader: conectar, que le llamo la atencion,
  situacion, y obligatorios objetivo con cifra y plazo, obstaculo (una pregunta), compromiso y
  dispuesta a invertir (nunca cuanto); quien decide solo si sale; propuesta con hype; objeciones
  en el chat solo «cuanto cuesta» y «lo hablo con mi pareja». Sin datos de Mariona ni de su marca.
