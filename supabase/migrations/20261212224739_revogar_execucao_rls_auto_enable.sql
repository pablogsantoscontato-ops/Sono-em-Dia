-- Funções de gatilho não precisam ser chamáveis pela API.
-- (rls_auto_enable já existia no projeto; o "if exists" permite aplicar em projeto novo.)
do $$ begin
  if exists (select 1 from pg_proc where proname = 'rls_auto_enable' and pronamespace = 'public'::regnamespace) then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
revoke execute on function public.definir_atualizado_em() from public, anon, authenticated;
