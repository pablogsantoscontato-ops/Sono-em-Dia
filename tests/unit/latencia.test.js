/* Tempo para pegar no sono: a pessoa responde em número ou texto livre. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarLatencia } from '../../js/chatbot/interpretarNoite.js';

const casos = {
  '10': 10, '15': 15, '0': 0, '10 minutos': 10, '10min': 10, '10 min': 10, 'uns 15 min': 15, 'umas 15 minutos': 15,
  'demorei meia hora': 30, 'meia hora': 30, '30 minutos': 30, 'uma hora': 60, '1 hora': 60, '1h': 60,
  '1h30': 90, 'uma hora e meia': 90, '1 hora e 15': 75, '2 horas': 120, 'dez minutos': 10, 'quinze': 15,
  'vinte minutos': 20, 'quarenta e cinco minutos': 45, 'cinco min': 5, 'entre 10 e 20 minutos': 15, '10 a 20': 15,
  'dormi na hora': 0, 'na hora': 0, 'nada': 0, 'peguei no sono rapidinho': 5, 'demorei uns 20': 20,
};
test('entende número ou texto', () => {
  for (const [t, v] of Object.entries(casos)) assert.equal(interpretarLatencia(t), v, `"${t}"`);
});
test('recusa o que não é tempo ou é absurdo', () => {
  for (const t of ['', 'não sei', 'banana', '500', '9 horas', 'oi']) assert.equal(interpretarLatencia(t), null, `"${t}"`);
});
