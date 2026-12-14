-- Con el objetivo «las dos», la etapa «Agendado» es la de call setting (14 dic 2026).
update pipeline_stages set llamada = 'setting'
where key = 'agendado' and llamada = 'ambas'
  and instruccion = 'Ha reservado la llamada de conocimiento (call setting).';
