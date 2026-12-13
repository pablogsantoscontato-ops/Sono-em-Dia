/* O "hoje" do site é o dia de 00:00 a 00:00 em Brasília, qualquer que seja o fuso do aparelho. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../../js/datas.js';

test('agora() usa o horário de Brasília', () => {
  // 02:30 UTC de 13/12 = 23:30 de 12/12 em Brasília (UTC-3)
  assert.deepEqual(D.agora(new Date('2026-12-13T02:30:00Z')), { data: '2026-12-12', hora: '23:30', h: 23 });
  // 03:00 UTC = meia-noite em Brasília: já é o dia 13
  assert.deepEqual(D.agora(new Date('2026-12-13T03:00:00Z')), { data: '2026-12-13', hora: '00:00', h: 0 });
  assert.equal(D.agora(new Date('2026-12-13T02:59:00Z')).data, '2026-12-12');
});
