-- Noite e cochilo no mesmo dia.
-- Cada registro de sono ganha um tipo: 'noite' (o sono principal) ou 'cochilo'.
-- Registros já salvos viram 'noite' (valor padrão), então nada muda para eles.
-- Regra: no máximo UMA noite por data (contando só as não apagadas); cochilos à vontade.
-- O app também impede que dois registros tenham horários que se cruzam.

alter table public.registros_sono
  add column if not exists tipo text not null default 'noite'
  constraint registros_sono_tipo_valido check (tipo in ('noite', 'cochilo'));

comment on column public.registros_sono.tipo is 'noite = sono principal do dia (uma por data); cochilo = sono extra (vários por data).';

alter table public.registros_sono drop constraint if exists registros_sono_uma_noite_por_data;
alter table public.registros_sono add constraint registros_sono_uma_noite_por_data
  exclude using btree (user_id with =, data_dormir with =) where (not apagado and tipo = 'noite')
  deferrable initially deferred;

-- Cochilo dura no máximo 8 horas (mais que isso é noite).
alter table public.registros_sono add constraint registros_sono_cochilo_curto check (
  tipo <> 'cochilo' or ((data_acordar + hora_acordar) - (data_dormir + hora_dormir)) <= interval '8 hours'
);
