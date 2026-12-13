/* Cochilo pelo Assistente: o bot entende "cochilei…", decide noite × cochilo e deixa trocar antes de salvar. */
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = { addEventListener() {} };

const { interpretarNoite, tipoProvavel } = await import('../../js/chatbot/interpretarNoite.js');

test('"Cochilei das 14:00 às 14:40" → cochilo', () => {
  const r = interpretarNoite('Cochilei das 14:00 às 14:40', { agora: '16:00' });
  assert.equal(r.tipo, 'registrar');
  assert.equal(r.cochilo, true);
  assert.deepEqual([r.horaDormir, r.horaAcordar], ['14:00', '14:40']);
});

test('"tirei um cochilo das 2 às 3" → 14:00 às 15:00 (cochilo é de dia)', () => {
  const r = interpretarNoite('tirei um cochilo das 2 às 3', { agora: '18:00' });
  assert.equal(r.cochilo, true);
  assert.deepEqual([r.horaDormir, r.horaAcordar], ['14:00', '15:00']);
});

test('"soneca de 1 até 2" → 13:00 às 14:00', () => {
  const r = interpretarNoite('soneca de 1 até 2', { agora: '18:00' });
  assert.equal(r.cochilo, true);
  assert.deepEqual([r.horaDormir, r.horaAcordar], ['13:00', '14:00']);
});

test('noites continuam noites', () => {
  for (const [t, hd, ha] of [['Dormi às 23:00 e acordei às 07:00', '23:00', '07:00'], ['ontem 12 até 19', '12:00', '19:00'], ['das 22 às 03', '22:00', '03:00'], ['05 às 09 hoje', '05:00', '09:00']]) {
    const r = interpretarNoite(t, { agora: '20:00' });
    assert.equal(r.tipo, 'registrar', t);
    assert.equal(r.cochilo, false, t);
    assert.deepEqual([r.horaDormir, r.horaAcordar], [hd, ha], t);
  }
});

test('sem palavra: sono curto de dia vira cochilo; "noite" na frase força noite', () => {
  assert.equal(interpretarNoite('dormi das 14:00 às 15:30', { agora: '16:00' }).cochilo, true);
  assert.equal(interpretarNoite('dormi a noite das 14:00 às 15:30', { agora: '16:00' }).cochilo, false);
  assert.equal(tipoProvavel({ horaDormir: '13:00', horaAcordar: '17:00' }), 'noite', 'mais de 3 horas');
  assert.equal(tipoProvavel({ horaDormir: '02:00', horaAcordar: '03:00' }), 'noite', 'de madrugada');
  assert.equal(tipoProvavel({ horaDormir: '19:59', horaAcordar: '20:30' }), 'cochilo');
});

test('"cochilei às 15" pergunta a hora de acordar e guarda que é cochilo', () => {
  const r = interpretarNoite('cochilei às 15', { agora: '17:00' });
  assert.equal(r.tipo, 'faltaAcordar');
  assert.equal(r.cochilo, true);
  assert.equal(r.horaDormir, '15:00');
  const c = interpretarNoite('16', { agora: '17:00', faltando: { horaDormir: '15:00', cochilo: true } });
  assert.equal(c.cochilo, true);
  assert.deepEqual([c.horaDormir, c.horaAcordar], ['15:00', '16:00']);
});

/* ---------- Conversa completa (dados simulados) ---------- */
let salvos = [], noiteExistente = null, conversa = null;
mock.module('../../js/armazenamento.js', {
  namedExports: {
    registros: () => [], metas: () => ({ metaHoras: 8, horaDormir: '23:00', horaAcordar: '07:00', latencia: 15 }), getRevisao: () => 0,
    lerBruto: () => conversa, gravarBruto: (_k, txt) => { conversa = txt; }, removerBruto: () => { conversa = null; },
    apagarTudo() {}, salvarMetas: () => ({ ok: true }), excluirRegistro() {},
    registroPorData: () => noiteExistente, registrosDoDia: () => (noiteExistente ? [noiteExistente] : []), sobreposto: () => null,
    salvarRegistro: (r) => { salvos.push(r); return { ok: true, registro: { id: 'x', ...r } }; },
    prefs: () => ({}), salvarPrefs: () => ({}),
  },
});
const M = await import('../../js/chatbot/motor.js');
M.LIMITES.INTERVALO_MIN_MS = 0; M.LIMITES.ATRASO_DIGITANDO_MS = 0; M.LIMITES.MAX_POR_MINUTO = 1000;
const esperar = () => new Promise((r) => setTimeout(r, 15));
const ultimaDoBot = () => M.getEstado().mensagens.filter((m) => m.de === 'bot').at(-1);
async function dizer(t) { const r = M.enviar(t); assert.equal(r.ok, true, r.motivo); await esperar(); return ultimaDoBot(); }
async function clicar(rotulo) {
  const m = ultimaDoBot();
  const i = m.botoes.findIndex((b) => b.rotulo === rotulo);
  assert.ok(i >= 0, `botão "${rotulo}" não existe em: ${m.botoes.map((b) => b.rotulo)}`);
  M.clicarBotao(m.id, i); await esperar(); return ultimaDoBot();
}
beforeEach(() => { salvos = []; noiteExistente = null; M.limparHistorico(); });

test('cochilo pelo chat: confirma, pergunta o tempo para pegar no sono e salva como cochilo', async () => {
  const c = await dizer('Cochilei das 14:00 às 14:40');
  assert.match(c.texto, /^Entendi assim: cochilo de/);
  assert.ok(c.botoes.some((b) => b.rotulo === 'É uma noite'));
  await clicar('Salvar');
  const l = await dizer('5');
  assert.match(l.texto, /como você se sentiu ao acordar do cochilo/i);
  const c2 = await clicar('Disposto');
  assert.match(c2.texto, /^Confira: cochilo de .*acordou disposto/);
  await clicar('Salvar');
  assert.equal(salvos.length, 1);
  assert.equal(salvos[0].tipo, 'cochilo');
  assert.equal(salvos[0].latencia, 5);
  assert.match(ultimaDoBot().texto, /^Cochilo salvo!/);
});

test('cochilo no dia que já tem noite: não pede para substituir', async () => {
  noiteExistente = { id: 'n1', tipo: 'noite', dataDormir: '2027-01-01', horaDormir: '00:30', dataAcordar: '2027-01-01', horaAcordar: '07:30', latencia: 0 };
  const c = await dizer('Cochilei das 14:00 às 14:40');
  assert.doesNotMatch(c.texto, /Já existe/);
  assert.ok(c.botoes.some((b) => b.rotulo === 'Salvar'));
});

test('noite repetida: oferece "É um cochilo" e a troca salva como cochilo', async () => {
  noiteExistente = { id: 'n1', tipo: 'noite', dataDormir: '2027-01-01', horaDormir: '23:00', dataAcordar: '2027-01-02', horaAcordar: '07:00', latencia: 0 };
  const c = await dizer('dormi a noite das 13:00 às 17:00');
  assert.match(c.texto, /Já existe a noite/);
  const t = await clicar('É um cochilo');
  assert.match(t.texto, /^Entendi assim: cochilo de/);
  await clicar('Salvar');
  await dizer('0');
  await clicar('Pular');
  await clicar('Salvar');
  assert.equal(salvos.length, 1);
  assert.equal(salvos[0].tipo, 'cochilo');
  assert.equal(salvos[0].id, undefined, 'não substitui a noite');
});

test('"registrar cochilo" sem horário pede os horários do cochilo', async () => {
  const r = await dizer('quero registrar um cochilo');
  assert.match(r.texto, /cochilo/i);
  assert.ok(r.botoes.some((b) => b.valor === 'registrar?novo=1&tipo=cochilo'));
});
