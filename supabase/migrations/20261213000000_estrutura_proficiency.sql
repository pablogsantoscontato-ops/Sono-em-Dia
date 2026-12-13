-- Estrutura de dados inspirada no Proficiency Study:
-- 1) Exclusão marcada (apagado = true) em vez de apagar a linha, para os outros aparelhos
--    também removerem a noite na próxima sincronização.
-- 2) Leitura incremental: o app pede só o que mudou desde a última vez (atualizado_em, id).
-- 3) Tabela "ajustes" (chave → valor JSON) para preferências que seguem a conta.
-- 4) excluir_minha_conta(): a própria pessoa encerra a conta e tudo o que está nela.
-- 5) Limpeza diária (pg_cron): noites apagadas há mais de 30 dias saem de vez.

-- ---------- 1 e 2: registros_sono ----------
alter table public.registros_sono add column apagado boolean not null default false;

-- Uma noite por data, contando só as que não foram apagadas.
-- (exclusion constraint aceita WHERE e continua checando só no fim da transação)
alter table public.registros_sono drop constraint registros_sono_uma_noite_por_data;
alter table public.registros_sono add constraint registros_sono_uma_noite_por_data
  exclude using btree (user_id with =, data_dormir with =) where (not apagado)
  deferrable initially deferred;

-- Leitura incremental em páginas: ordem (atualizado_em, id) por pessoa.
create index registros_sono_mudancas on public.registros_sono (user_id, atualizado_em, id);

-- Noite apagada não guarda mais a observação.
alter table public.registros_sono add constraint registros_sono_apagado_sem_obs check (not apagado or obs = '');

comment on column public.registros_sono.apagado is 'true = noite excluída. A linha fica até 30 dias para os outros aparelhos receberem a exclusão.';

-- ---------- 3: ajustes ----------
create table public.ajustes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chave text not null check (chave ~ '^[a-z][a-z0-9_]{0,39}$'),
  valor jsonb not null,
  atualizado_em timestamptz not null default now(),
  primary key (user_id, chave),
  constraint ajustes_tamanho check (pg_column_size(valor) <= 16384)
);
comment on table public.ajustes is 'Preferências da conta em chave → valor (tema, animações…). Mesmo modelo do Proficiency Study.';

create trigger ajustes_atualizado_em before update on public.ajustes
  for each row execute function public.definir_atualizado_em();

alter table public.ajustes enable row level security;
revoke all on public.ajustes from anon;
grant select, insert, update, delete on public.ajustes to authenticated;

create policy "ajustes: ler os próprios" on public.ajustes for select to authenticated using ((select auth.uid()) = user_id);
create policy "ajustes: criar os próprios" on public.ajustes for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "ajustes: alterar os próprios" on public.ajustes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "ajustes: excluir os próprios" on public.ajustes for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------- 4: excluir a própria conta ----------
create or replace function public.excluir_minha_conta()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'não autenticado' using errcode = '28000';
  end if;
  -- perfis, registros, ajustes e conversa saem junto (on delete cascade).
  delete from auth.users where id = uid;
end $$;
revoke all on function public.excluir_minha_conta() from public, anon;
grant execute on function public.excluir_minha_conta() to authenticated;

-- ---------- 5: limpeza diária ----------
create extension if not exists pg_cron;

create or replace function public.limpar_registros_apagados(dias integer default 30)
returns integer
language sql
security definer
set search_path = ''
as $$
  with apagados as (
    delete from public.registros_sono
    where apagado = true
      and atualizado_em < now() - make_interval(days => dias)
    returning 1
  )
  select count(*)::integer from apagados;
$$;
revoke all on function public.limpar_registros_apagados(integer) from public, anon, authenticated;

select cron.unschedule('limpar-registros-apagados')
where exists (select 1 from cron.job where jobname = 'limpar-registros-apagados');

select cron.schedule('limpar-registros-apagados', '30 3 * * *', $$select public.limpar_registros_apagados(30);$$);
