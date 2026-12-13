/* Os exemplos mostrados no app usam o formato correto (HH:MM) e o bot entende cada um deles. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = { addEventListener() {} };
const { TOPICOS_SUGESTOES } = await import('../../js/chatbot/motor.js');
const { interpretarNoite } = await import('../../js/chatbot/interpretarNoite.js');

const registrar = TOPICOS_SUGESTOES.find((t) => t.id === 'registrar').itens.filter((t) => !/apagar/i.test(t));

test('sugestões de registro escrevem as horas no formato HH:MM', () => {
  for (const t of registrar) {
    const numeros = t.match(/\d+(?::\d+)?/g) || [];
    for (const n of numeros) assert.match(n, /^\d{2}:\d{2}$/, `"${t}" tem horário fora do formato: ${n}`);
  }
});

test('o bot entende cada sugestão de registro', () => {
  const esperado = {
    'Dormi às 23:00 e acordei às 07:00': ['23:00', '07:00'],
    'Hoje, das 05:00 até agora': ['05:00', '08:47'],
    'Ontem, das 22:00 às 03:00': ['22:00', '03:00'],
    'Acordei às 09:00 e dormi à 01:00': ['01:00', '09:00'],
    'Cochilei das 14:00 às 14:40': ['14:00', '14:40'],
  };
  for (const t of registrar) {
    const r = interpretarNoite(t, { agora: '08:47' });
    assert.equal(r?.tipo, 'registrar', t);
    assert.deepEqual([r.horaDormir, r.horaAcordar], esperado[t], t);
  }
});

test('textos de exemplo do chat não usam o formato abreviado', () => {
  for (const arq of ['js/chatbot/chat-ui.js', 'js/chatbot/motor.js', 'js/chatbot/acoes.js']) {
    const s = readFileSync(arq, 'utf8');
    assert.ok(!/"23 às 7"|"acordei 9 dormi 1"|"ontem das 22 às 03"/.test(s), `${arq} ainda tem exemplo abreviado`);
  }
});
