/* Fluxo: Salvar a noite → bot pergunta o tempo para pegar no sono → confirma → "Correto" salva. */
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = { addEventListener() {} };

let salvos = [];
let conversa = null;
mock.module('../../js/armazenamento.js', {
  namedExports: {
    registros: () => [], metas: () => ({ metaHoras: 8, horaDormir: '23:00', horaAcordar: '07:00', latencia: 15 }), getRevisao: () => 0,
    lerBruto: () => conversa, gravarBruto: (_k, txt) => { conversa = txt; }, removerBruto: () => { conversa = null; },
    apagarTudo() {}, salvarMetas: () => ({ ok: true }), registroPorData: () => null, registrosDoDia: () => [], sobreposto: () => null, excluirRegistro() {},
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

beforeEach(() => { salvos = []; M.limparHistorico(); });

test('Salvar não grava na hora: pergunta o tempo para pegar no sono', async () => {
  await dizer('Dormi às 23:00 e acordei às 07:00');
  const p = await clicar('Salvar');
  assert.match(p.texto, /quanto tempo você levou/i);
  assert.equal(salvos.length, 0);
  assert.equal(M.getEstado().pendente.tipo, 'latencia');
});

test('resposta em texto → confirma o valor → "Correto" salva com esse tempo', async () => {
  await dizer('23 às 7');
  await clicar('Salvar');
  await dizer('demorei uns 20 minutos');
  const c = await clicar('Normal');
  assert.match(c.texto, /20 min/);
  assert.equal(salvos.length, 0);
  const r = await clicar('Salvar');
  assert.equal(salvos.length, 1);
  assert.equal(salvos[0].latencia, 20);
  assert.equal(salvos[0].horaDormir, '23:00');
  assert.match(r.texto, /Noite salva/);
});

test('resposta em número e "meia hora"', async () => {
  await dizer('23 às 7'); await clicar('Salvar');
  await dizer('10'); await clicar('Pular'); await clicar('Salvar');
  assert.equal(salvos[0].latencia, 10);
  await dizer('dormi 1 acordei 9'); await clicar('Salvar');
  await dizer('meia hora'); await clicar('Pular'); await clicar('Salvar');
  assert.equal(salvos[1].latencia, 30);
});

test('"Corrigir" volta a perguntar e não salva', async () => {
  await dizer('23 às 7'); await clicar('Salvar');
  await dizer('15'); await clicar('Cansado');
  const p = await clicar('Corrigir');
  assert.match(p.texto, /quanto tempo/i);
  assert.equal(salvos.length, 0);
  await dizer('5 min'); await clicar('Pular'); await clicar('Salvar');
  assert.equal(salvos[0].latencia, 5);
});

test('texto que não é tempo: explica e continua esperando', async () => {
  await dizer('23 às 7'); await clicar('Salvar');
  const r = await dizer('banana');
  assert.match(r.texto, /não entendi o tempo/i);
  assert.equal(M.getEstado().pendente.tipo, 'latencia');
  assert.equal(salvos.length, 0);
});

test('"Salvar" digitado também salva', async () => {
  await dizer('23 às 7'); await clicar('Salvar');
  await dizer('uma hora');
  await dizer('pular');
  await dizer('salvar');
  assert.equal(salvos.length, 1);
  assert.equal(salvos[0].latencia, 60);
});
