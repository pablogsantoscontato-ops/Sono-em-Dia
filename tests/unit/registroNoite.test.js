/* Montagem do registro: data de deitar (dia 00h–00h) e de acordar (vira o dia quando cruza a meia-noite). */
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = { addEventListener() {} };
const { montarNoite } = await import('../../js/registroRapido.js');

test('"das 22 às 03" de ontem: deita dia 12, acorda dia 13', () => {
  const r = montarNoite('22:00', '03:00', { dataDormir: '2026-12-12' });
  assert.equal(r.ok, true);
  assert.equal(r.registro.dataDormir, '2026-12-12');
  assert.equal(r.registro.dataAcordar, '2026-12-13');
  assert.equal(r.naCama, 5 * 60);
});

test('"ontem 12 até 19": tudo no mesmo dia', () => {
  const r = montarNoite('12:00', '19:00', { dataDormir: '2026-12-12' });
  assert.equal(r.registro.dataAcordar, '2026-12-12');
  assert.equal(r.naCama, 7 * 60);
});

test('virada de ano: 31/12 às 23h até 01/01 às 7h', () => {
  const r = montarNoite('23:00', '07:00', { dataDormir: '2026-12-31' });
  assert.equal(r.registro.dataAcordar, '2027-01-01');
  assert.equal(r.naCama, 8 * 60);
});

test('"dormi 19 acordei 03": acorda no dia seguinte, 8h na cama', () => {
  const r = montarNoite('19:00', '03:00', { dataDormir: '2026-12-12' });
  assert.equal(r.registro.dataAcordar, '2026-12-13');
  assert.equal(r.naCama, 8 * 60);
});
