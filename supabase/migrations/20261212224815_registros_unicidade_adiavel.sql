-- Permite trocar datas entre noites num mesmo lote (checagem no fim da transação).
alter table public.registros_sono drop constraint registros_sono_uma_noite_por_data;
alter table public.registros_sono add constraint registros_sono_uma_noite_por_data unique (user_id, data_dormir) deferrable initially deferred;
