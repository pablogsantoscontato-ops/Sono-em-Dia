-- Sono em Dia: perfil (metas + preferências da conta), registros de sono e conversa do assistente.

create or replace function public.definir_atualizado_em()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null default '' check (char_length(nome) <= 40),
  meta_horas numeric(4,2) not null default 8 check (meta_horas between 3 and 14),
  hora_dormir time not null default '23:00',
  hora_acordar time not null default '07:00',
  latencia smallint not null default 15 check (latencia between 0 and 180),
  mascote boolean not null default true,
  boas_vindas boolean not null default false,
  dicas_praticando text[] not null default '{}' check (cardinality(dicas_praticando) <= 200),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
comment on table public.perfis is 'Um por usuário: nome, metas de sono e preferências da conta.';

create table public.registros_sono (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data_dormir date not null,
  hora_dormir time not null,
  data_acordar date not null,
  hora_acordar time not null,
  latencia smallint check (latencia between 0 and 600),
  despertares smallint check (despertares between 0 and 50),
  tempo_acordado smallint check (tempo_acordado between 0 and 900),
  sensacao smallint check (sensacao between 1 and 5),
  obs text not null default '' check (char_length(obs) <= 500),
  demo boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint registros_sono_uma_noite_por_data unique (user_id, data_dormir),
  constraint registros_sono_datas_coerentes check (data_acordar between data_dormir and data_dormir + 2)
);
comment on table public.registros_sono is 'Uma linha por noite registrada. Agregações dos gráficos são feitas na leitura; os registros não são alterados.';

create table public.conversas_assistente (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  mensagens jsonb not null default '[]'::jsonb check (jsonb_typeof(mensagens) = 'array'),
  atualizado_em timestamptz not null default now()
);
comment on table public.conversas_assistente is 'Histórico do Assistente do Sono (últimas mensagens).';

create trigger perfis_atualizado_em before update on public.perfis
  for each row execute function public.definir_atualizado_em();
create trigger registros_sono_atualizado_em before update on public.registros_sono
  for each row execute function public.definir_atualizado_em();
create trigger conversas_atualizado_em before update on public.conversas_assistente
  for each row execute function public.definir_atualizado_em();

-- Perfil criado automaticamente no cadastro.
create or replace function public.criar_perfil_novo_usuario()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (id, nome)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'nome', ''), 40))
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.criar_perfil_novo_usuario() from public, anon, authenticated;

create trigger ao_criar_usuario_criar_perfil after insert on auth.users
  for each row execute function public.criar_perfil_novo_usuario();

-- RLS: cada pessoa vê e altera somente o que é seu.
alter table public.perfis enable row level security;
alter table public.registros_sono enable row level security;
alter table public.conversas_assistente enable row level security;

revoke all on public.perfis, public.registros_sono, public.conversas_assistente from anon;
grant select, insert, update, delete on public.perfis, public.registros_sono, public.conversas_assistente to authenticated;

create policy "perfis: ler o próprio" on public.perfis for select to authenticated using ((select auth.uid()) = id);
create policy "perfis: criar o próprio" on public.perfis for insert to authenticated with check ((select auth.uid()) = id);
create policy "perfis: alterar o próprio" on public.perfis for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "registros: ler os próprios" on public.registros_sono for select to authenticated using ((select auth.uid()) = user_id);
create policy "registros: criar os próprios" on public.registros_sono for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "registros: alterar os próprios" on public.registros_sono for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "registros: excluir os próprios" on public.registros_sono for delete to authenticated using ((select auth.uid()) = user_id);

create policy "conversa: ler a própria" on public.conversas_assistente for select to authenticated using ((select auth.uid()) = user_id);
create policy "conversa: criar a própria" on public.conversas_assistente for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "conversa: alterar a própria" on public.conversas_assistente for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "conversa: excluir a própria" on public.conversas_assistente for delete to authenticated using ((select auth.uid()) = user_id);
