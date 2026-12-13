-- Objetivo del cerebro de cada cuenta: agendar call setting o agendar closing.
alter table cerebros add column if not exists objetivo text not null default 'call_setting';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cerebros_objetivo_check') then
    alter table cerebros add constraint cerebros_objetivo_check check (objetivo in ('call_setting', 'closing'));
  end if;
end $$;
