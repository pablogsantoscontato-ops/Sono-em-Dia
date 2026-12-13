/* Mostrar ou ocultar os cartões de métricas da página Estatísticas. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { METRICAS, CHAVE_AJUSTE_METRICAS, normalizarOcultas, alternarMetrica, metricasVisiveis } from '../../js/metricas.js';

test('as 8 métricas da tela, na ordem dos cartões', () => {
  assert.deepEqual(METRICAS.map((m) => m.rotulo), ['Média diária', 'Total no período', 'Melhor noite', 'Noite mais curta', 'Meta atingida', 'Regularidade', 'Cochilos', 'Evolução']);
});

test('chave aceita pela tabela ajustes (^[a-z][a-z0-9_]{0,39}$)', () => {
  assert.match(CHAVE_AJUSTE_METRICAS, /^[a-z][a-z0-9_]{0,39}$/);
});

test('por padrão tudo aparece', () => {
  assert.deepEqual(metricasVisiveis([]).length, 8);
  assert.deepEqual(metricasVisiveis(undefined).length, 8);
});

test('ocultar e exibir de novo', () => {
  let o = alternarMetrica([], 'media');
  assert.deepEqual(o, ['media']);
  assert.ok(!metricasVisiveis(o).some((m) => m.id === 'media'));
  o = alternarMetrica(o, 'evolucao');
  assert.deepEqual(o, ['media', 'evolucao']);
  o = alternarMetrica(o, 'media');
  assert.deepEqual(o, ['evolucao']);
  assert.equal(metricasVisiveis(o).length, 7);
});

test('ocultar todas', () => {
  const o = METRICAS.reduce((a, m) => alternarMetrica(a, m.id), []);
  assert.equal(o.length, 8);
  assert.deepEqual(metricasVisiveis(o), []);
});

test('valor estranho vindo do banco é limpo', () => {
  assert.deepEqual(normalizarOcultas('media'), []);
  assert.deepEqual(normalizarOcultas({ a: 1 }), []);
  assert.deepEqual(normalizarOcultas(['xyz', 'total', 'total', 3, null, 'media']), ['media', 'total']);
  assert.deepEqual(alternarMetrica(['media'], 'inexistente'), ['media']);
});
