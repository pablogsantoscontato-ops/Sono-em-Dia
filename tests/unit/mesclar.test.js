/* Testes da leitura incremental e da exclusão marcada (modelo do Proficiency Study). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mesclarMudancas, inicioLeitura, SOBREPOR_MS, CURSOR_MAX_DIAS } from '../../js/servicos/mesclar.js';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = { addEventListener() {} };
const B = await import('../../js/servicos/banco.js');

const reg = (id, t, extra = {}) => ({ id, dataDormir: '2026-12-1' + id, atualizadoEm: t, ...extra });

test('mudanças novas entram, editadas substituem e apagadas saem', () => {
  const atual = [reg('1', '2026-12-12T10:00:00.000000+00:00'), reg('2', '2026-12-12T10:00:00.000000+00:00')];
  const mud = [
    reg('2', '2026-12-12T11:00:00.000000+00:00', { obs: 'editada' }),
    reg('1', '2026-12-12T11:30:00.000000+00:00', { apagado: true }),
    reg('3', '2026-12-12T12:00:00.000000+00:00'),
  ];
  const r = mesclarMudancas(atual, mud, '2026-12-12T10:00:00.000000+00:00');
  assert.deepEqual(r.lista.map((x) => x.id).sort(), ['2', '3']);
  assert.equal(r.lista.find((x) => x.id === '2').obs, 'editada');
  assert.deepEqual(r.tirar, ['1']);
  assert.deepEqual(r.por.map((x) => x.id), ['2', '3']);
  assert.equal(r.cursor, '2026-12-12T12:00:00.000000+00:00');
  assert.ok(r.lista.every((x) => !('apagado' in x)));
});

test('linha mais velha que a da cópia é ignorada (releitura sobreposta)', () => {
  const atual = [reg('1', '2026-12-12T12:00:00.000000+00:00', { obs: 'nova' })];
  const r = mesclarMudancas(atual, [reg('1', '2026-12-12T11:59:00.000000+00:00', { obs: 'velha' })], '2026-12-12T12:00:00.000000+00:00');
  assert.equal(r.lista[0].obs, 'nova');
  assert.equal(r.por.length, 0);
});

test('apagada que a cópia não tinha não gera exclusão local', () => {
  const r = mesclarMudancas([], [reg('9', '2026-12-12T12:00:00.000000+00:00', { apagado: true })]);
  assert.equal(r.lista.length, 0);
  assert.equal(r.tirar.length, 0);
});

test('início da leitura: relê 2 minutos para trás e lê tudo se a cópia for velha demais', () => {
  const agora = Date.parse('2026-12-12T12:00:00Z');
  assert.equal(inicioLeitura(null, agora), null);
  assert.equal(inicioLeitura('lixo', agora), null);
  const c = '2026-12-12T11:00:00.000Z';
  assert.equal(Date.parse(inicioLeitura(c, agora)), Date.parse(c) - SOBREPOR_MS);
  const velha = new Date(agora - (CURSOR_MAX_DIAS + 1) * 864e5).toISOString();
  assert.equal(inicioLeitura(velha, agora), null);
});

test('30 anos de noites mesclados rapidamente', () => {
  const base = Array.from({ length: 11000 }, (_, i) => reg(String(i), '2026-12-12T10:00:00.000000+00:00'));
  const mud = Array.from({ length: 365 }, (_, i) => reg(String(i * 30), '2026-12-12T11:00:00.000000+00:00', { apagado: i % 2 === 0 }));
  const t0 = performance.now();
  const r = mesclarMudancas(base, mud);
  assert.ok(performance.now() - t0 < 200);
  assert.equal(r.lista.length, 11000 - 183);
});

test('banco: linhas enviadas reativam a noite e linhas apagadas chegam marcadas', () => {
  const linha = B.registroParaLinha({ id: 'a', dataDormir: '2026-12-12', horaDormir: '23:00', dataAcordar: '2026-12-13', horaAcordar: '07:00', obs: '' }, 'u');
  assert.equal(linha.apagado, false);
  const r = B.linhaParaRegistro({ id: 'a', data_dormir: '2026-12-12', hora_dormir: '23:00:00', data_acordar: '2026-12-13', hora_acordar: '07:00:00', apagado: true });
  assert.equal(r.apagado, true);
  assert.equal('apagado' in B.linhaParaRegistro({ id: 'b', apagado: false }), false);
});
