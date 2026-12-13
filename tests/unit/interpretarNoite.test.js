/* Testes do leitor de noites do Assistente: horas sem "h" ou ":", ordem livre,
   palavras-chave (dormi, acordei, hoje, ontem, agora) e frases que NÃO são registro. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarNoite } from '../../js/chatbot/interpretarNoite.js';

const AGORA = '08:47';
const ler = (t) => interpretarNoite(t, { agora: AGORA });
function noite(texto, dormir, acordar, extra = {}) {
  const r = ler(texto);
  assert.ok(r, `"${texto}" deveria ser entendido como registro`);
  assert.equal(r.tipo, 'registrar', `"${texto}" → tipo ${r.tipo}`);
  assert.equal(r.horaDormir, dormir, `"${texto}" → dormiu ${r.horaDormir}`);
  assert.equal(r.horaAcordar, acordar, `"${texto}" → acordou ${r.horaAcordar}`);
  for (const [k, v] of Object.entries(extra)) assert.equal(r[k], v, `"${texto}" → ${k}=${r[k]}`);
}

test('horas sem "h" nem ":"', () => {
  noite('05 às 09 hoje', '05:00', '09:00', { dia: 'hoje' });
  noite('Hoje das 05 as 10', '05:00', '10:00', { dia: 'hoje' });
  noite('dormi 23 acordei 7', '23:00', '07:00');
  noite('dormi 2330 e acordei 715', '23:30', '07:15');
  noite('de 23 a 7', '23:00', '07:00');
  noite('23 - 7', '23:00', '07:00');
  noite('das 11 às 7', '23:00', '07:00');
  noite('dormi 1 acordei 9', '01:00', '09:00');
  noite('das 9 as 5', '21:00', '05:00');
});

test('formatos clássicos continuam funcionando', () => {
  noite('Dormi às 23h e acordei às 7h', '23:00', '07:00');
  noite('dormi as 22:30 e acordei as 06:45', '22:30', '06:45');
  noite('fui dormir 23h30 e levantei 7h15', '23:30', '07:15');
  noite('deitei às 10 e acordei às 6', '22:00', '06:00');
  noite('dormi às 23 horas e acordei às 7 horas', '23:00', '07:00');
});

test('ordem livre: acordar antes de dormir na frase', () => {
  noite('acordei às 7 e dormi às 23', '23:00', '07:00');
  noite('acordei 9 dormi 1', '01:00', '09:00');
  noite('hoje acordei 10, fui dormir 2', '02:00', '10:00', { dia: 'hoje' });
  noite('levantei 6:30 tinha deitado 22', '22:00', '06:30');
});

test('"agora", "meia-noite", "e meia" e período do dia', () => {
  noite('Fui dormir hoje das 05 até agora', '05:00', AGORA);
  noite('dormi às 3 e acordei agora', '03:00', AGORA);
  noite('dormi meia noite e acordei 8', '00:00', '08:00');
  noite('dormi à meia-noite e acordei às 8', '00:00', '08:00');
  noite('dormi 11 e meia e acordei 7', '23:30', '07:00');
  noite('dormi às 10 da noite e acordei às 6 da manhã', '22:00', '06:00');
  noite('dormi às 2 da tarde e acordei às 4 da tarde', '14:00', '16:00');
  noite('dormi às 12 da noite acordei 8', '00:00', '08:00');
});

test('dia da noite: hoje, ontem e anteontem', () => {
  assert.equal(ler('ontem dormi 23 acordei 7').dia, 'ontem');
  assert.equal(ler('anteontem das 23 às 7').dia, 'anteontem');
  assert.equal(ler('dormi 23 acordei 7').dia, null);
});

test('duração junto com um horário', () => {
  noite('dormi 8 horas e acordei às 7', '23:00', '07:00');
  noite('dormi às 23 por 7 horas', '23:00', '06:00');
});

test('sensação ao acordar', () => {
  assert.equal(ler('dormi 23 acordei 7 cansado').sensacao, 2);
  assert.equal(ler('dormi 23 acordei 7 bem disposto').sensacao, 4);
});

test('só um horário: pede o que falta', () => {
  const a = ler('dormi às 23');
  assert.equal(a.tipo, 'faltaAcordar'); assert.equal(a.horaDormir, '23:00');
  const b = ler('acordei 7');
  assert.equal(b.tipo, 'faltaDormir'); assert.equal(b.horaAcordar, '07:00');
});

test('completa o que falta com o próximo número', () => {
  const r = interpretarNoite('7', { agora: AGORA, faltando: { horaDormir: '23:00' } });
  assert.equal(r.tipo, 'registrar'); assert.equal(r.horaDormir, '23:00'); assert.equal(r.horaAcordar, '07:00');
  const s = interpretarNoite('as 1', { agora: AGORA, faltando: { horaAcordar: '09:00' } });
  assert.equal(s.horaDormir, '01:00'); assert.equal(s.horaAcordar, '09:00');
  const t = interpretarNoite('agora', { agora: AGORA, faltando: { horaDormir: '02:00' } });
  assert.equal(t.horaAcordar, AGORA);
});

test('não confunde perguntas e outros comandos com registro', () => {
  for (const t of [
    'Quantas horas dormi esta semana?',
    'Se eu dormir agora e precisar acordar em 6 horas?',
    'que horas devo dormir para acordar às 7?',
    'se eu dormir às 23 e acordar às 7 quanto durmo?',
    'mudar minha meta para 8 horas',
    'Qual o total do mês?',
    'quanto dormi ontem',
    'oi',
    'dormi 8 horas',
  ]) {
    const r = ler(t);
    assert.ok(!r || r.tipo !== 'registrar', `"${t}" não deveria virar registro (veio ${JSON.stringify(r)})`);
  }
});

test('horário inválido não vira registro', () => {
  const r = ler('dormi 25 acordei 7');
  assert.ok(!r || r.tipo !== 'registrar' || r.horaDormir !== '25:00');
});

test('pedido do Pablo: "ontem 12 até 19" e ordem livre com "ontem" antes', () => {
  noite('ontem 12 até 19', '12:00', '19:00', { dia: 'ontem' });
  noite('ontem das 12 às 19', '12:00', '19:00', { dia: 'ontem' });
  noite('ontem acordei 19 dormi 12', '12:00', '19:00', { dia: 'ontem' });
  noite('19 acordei, dormi 12 ontem', '12:00', '19:00', { dia: 'ontem' });
});

/* Dia de 00:00 a 00:00 no horário de Brasília: a noite é do dia em que a pessoa deitou. */
const { dataDaNoite } = await import('../../js/chatbot/interpretarNoite.js');
const HOJE = '2026-12-13';
test('data da noite segue o dia 00h–00h em que a pessoa deitou', () => {
  const d = (dia, horaDormir, agora = '08:47') => dataDaNoite({ dia, horaDormir, hoje: HOJE, agora });
  assert.equal(d('ontem', '12:00'), '2026-12-12');
  assert.equal(d('ontem', '02:00'), '2026-12-12');
  assert.equal(d('ontem', '23:00'), '2026-12-12');
  assert.equal(d('anteontem', '23:00'), '2026-12-11');
  assert.equal(d('hoje', '05:00'), '2026-12-13');
  assert.equal(d(null, '05:00'), '2026-12-13');
  assert.equal(d(null, '00:00'), '2026-12-13');
  // deitar às 23h ainda não aconteceu hoje às 08:47 → foi ontem
  assert.equal(d(null, '23:00'), '2026-12-12');
  assert.equal(d('hoje', '23:00'), '2026-12-12');
  // cochilo de tarde registrado no mesmo dia
  assert.equal(d(null, '13:00', '16:00'), '2026-12-13');
  // virada do ano
  assert.equal(dataDaNoite({ dia: 'ontem', horaDormir: '23:00', hoje: '2027-01-01', agora: '09:00' }), '2026-12-31');
});

test('pedido do Pablo: intervalos que cruzam a meia-noite ("das 22 às 03")', () => {
  noite('das 22 às 03', '22:00', '03:00');
  noite('das 22 as 3', '22:00', '03:00');
  noite('22 até 3 ontem', '22:00', '03:00', { dia: 'ontem' });
  noite('acordei 03 dormi 22', '22:00', '03:00');
  noite('das 23:30 às 00:15', '23:30', '00:15');
  noite('dormi 21 acordei 5', '21:00', '05:00');
});

test('pedido do Pablo: "dormi 19 acordei 03" e "Hoje 19 até 04"', () => {
  noite('dormi 19 acordei 03', '19:00', '03:00');
  noite('Hoje 19 até 04', '19:00', '04:00', { dia: 'hoje' });
  // às 08:47, "hoje 19 até 04" é a noite que acabou: deitou dia 12, acordou dia 13
  assert.equal(dataDaNoite({ dia: 'hoje', horaDormir: '19:00', hoje: HOJE, agora: '08:47' }), '2026-12-12');
});

test('sensação: "descansado" não vira cansado', () => {
  assert.equal(ler('dormi 23 acordei 7 descansada').sensacao, 4);
  assert.equal(ler('dormi 23 acordei 7 bem descansado').sensacao, 5);
  assert.equal(ler('dormi 23 acordei 7 cansada').sensacao, 2);
});
