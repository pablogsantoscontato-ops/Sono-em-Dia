/* RLS: cada conta só enxerga e altera os próprios dados, mesmo usando a API diretamente. */
import { test, expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { EMAIL, clienteComo } from './apoio.js';

test('conta B não lê, não altera e não apaga dados da conta A', async () => {
  const a = await clienteComo(EMAIL.A);
  const b = await clienteComo(EMAIL.B);
  const { data: daA } = await a.c.from('registros_sono').select('id').limit(1);
  expect(daA.length).toBe(1);
  const idA = daA[0].id;

  const { data: vistosPorB } = await b.c.from('registros_sono').select('id, user_id');
  expect(vistosPorB.every((r) => r.user_id === b.user.id)).toBe(true);
  expect((await b.c.from('registros_sono').select('id').eq('id', idA)).data).toEqual([]);
  expect((await b.c.from('perfis').select('id').eq('id', a.user.id)).data).toEqual([]);

  const upd = await b.c.from('registros_sono').update({ obs: 'invasão' }).eq('id', idA).select();
  expect(upd.data ?? []).toEqual([]);
  const del = await b.c.from('registros_sono').delete().eq('id', idA).select();
  expect(del.data ?? []).toEqual([]);
  const ins = await b.c.from('registros_sono').insert({ user_id: a.user.id, data_dormir: '2030-01-01', hora_dormir: '23:00', data_acordar: '2030-01-02', hora_acordar: '07:00' });
  expect(ins.error?.code).toBe('42501');
  const perf = await b.c.from('perfis').update({ nome: 'x' }).eq('id', a.user.id).select();
  expect(perf.data ?? []).toEqual([]);

  // o registro de A continua intacto
  const { data: depois } = await a.c.from('registros_sono').select('id, obs').eq('id', idA).single();
  expect(depois.obs).not.toBe('invasão');
});

test('sem login, a API não devolve nenhum dado', async () => {
  const anon = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  for (const t of ['registros_sono', 'perfis', 'conversas_assistente', 'ajustes']) {
    const r = await anon.from(t).select('*').limit(5);
    expect(r.data ?? []).toEqual([]);
  }
  const ins = await anon.from('registros_sono').insert({ data_dormir: '2030-01-01', hora_dormir: '23:00', data_acordar: '2030-01-02', hora_acordar: '07:00' });
  expect(ins.error).toBeTruthy();
  const rpc = await anon.rpc('excluir_minha_conta');
  expect(rpc.error).toBeTruthy();
});

test('ajustes: cada conta só vê e altera os próprios', async () => {
  const a = await clienteComo(EMAIL.A), b = await clienteComo(EMAIL.B);
  expect((await a.c.from('ajustes').upsert({ user_id: a.user.id, chave: 'tema', valor: 'claro' }, { onConflict: 'user_id,chave' })).error).toBeNull();
  expect((await b.c.from('ajustes').select('*').eq('user_id', a.user.id)).data).toEqual([]);
  expect((await b.c.from('ajustes').insert({ user_id: a.user.id, chave: 'tema', valor: 'escuro' })).error).toBeTruthy();
  const upd = await b.c.from('ajustes').update({ valor: 'escuro' }).eq('user_id', a.user.id).select();
  expect(upd.data ?? []).toEqual([]);
  expect((await a.c.from('ajustes').select('valor').eq('chave', 'tema').single()).data.valor).toBe('claro');
  await a.c.from('ajustes').delete().eq('user_id', a.user.id);
});

test('banco recusa dados inválidos mesmo vindos direto da API', async () => {
  const b = await clienteComo(EMAIL.B);
  const r1 = await b.c.from('registros_sono').insert({ data_dormir: '2030-01-01', hora_dormir: '23:00', data_acordar: '2030-01-09', hora_acordar: '07:00' });
  expect(r1.error?.code).toBe('23514');
  const r2 = await b.c.from('registros_sono').insert({ data_dormir: '2030-01-01', hora_dormir: '23:00', data_acordar: '2030-01-02', hora_acordar: '07:00', sensacao: 9 });
  expect(r2.error?.code).toBe('23514');
});
