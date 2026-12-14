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

## Filtro por llamada (14 dic 2026, Mariona)
- Solo planes con las dos llamadas (Pro y Premium, `objetivos: 2`) y superadministradoras (plan interno):
  `veLasDosLlamadas` en src/lib/limites.ts.
- Pipeline: interruptor «Todas | Call setting | Closing». Con un camino elegido se ven solo sus etapas;
  las de «las dos» solo salen en «Todas».
- Panel: el mismo interruptor (?llamada=setting|closing). El camino de un contacto sale de la etapa de su
  operacion (si alguna esta en closing, closing). Las tarjetas y el grafico se calculan con ese grupo.
  En «Todas», la tarjeta de llamadas del mes dice cuantas son de call setting y cuantas de closing
  (por el camino actual del contacto; las de contactos sin camino solo cuentan en el total).
- Con el objetivo «las dos», la etapa «Agendado» queda como call setting y «Agendado a venta» como closing.
