/* Fluxo: Salvar → tempo para pegar no sono → como acordou (mesmas opções do site) → "É isso mesmo?" → Salvar. */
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
const C = await import('../../js/calculos.js');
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
async function ateSensacao() { await dizer('23 às 7'); await clicar('Salvar'); return dizer('15'); }

beforeEach(() => { salvos = []; M.limparHistorico(); });

test('depois do tempo, pergunta como acordou com as mesmas opções do site', async () => {
  const p = await ateSensacao();
  assert.match(p.texto, /como você se sentiu ao acordar\?/i);
  const rotulos = p.botoes.map((b) => b.rotulo);
  assert.deepEqual(rotulos.slice(0, 5), C.SENSACOES.map((s) => s.rotulo));
  assert.ok(rotulos.includes('Pular') && rotulos.includes('Cancelar'));
  assert.equal(M.getEstado().pendente.tipo, 'sensacao');
  assert.equal(salvos.length, 0);
});

test('tocar numa opção → confirma o registro completo → Salvar grava a sensação', async () => {
  await ateSensacao();
  const c = await clicar('Muito cansado');
  assert.match(c.texto, /^Confira: noite de .*23:00 → 07:00, 15 minutos para pegar no sono, acordou muito cansado\. .*É isso mesmo\?$/);
  assert.equal(salvos.length, 0);
  await clicar('Salvar');
  assert.equal(salvos.length, 1);
  assert.equal(salvos[0].sensacao, 1);
  assert.equal(salvos[0].latencia, 15);
});

test('digitar do seu jeito também vale', async () => {
  const casos = [['estou cansada', 2], ['acordei descansada', 4], ['normal', 3], ['muito disposto', 5], ['exausta', 1], ['3', 3], ['bem', 4]];
  for (const [txt, v] of casos) {
    salvos = []; M.limparHistorico();
    await ateSensacao();
    const c = await dizer(txt);
    assert.match(c.texto, /^Confira:/, txt);
    await clicar('Salvar');
    assert.equal(salvos[0].sensacao, v, txt);
  }
});

test('Pular salva sem sensação', async () => {
  await ateSensacao();
  const c = await clicar('Pular');
  assert.match(c.texto, /sem informar como acordou/);
  await clicar('Salvar');
  assert.equal(salvos[0].sensacao, null);
});

test('resposta que não é sensação: explica e mostra as opções de novo', async () => {
  await ateSensacao();
  const r = await dizer('banana');
  assert.match(r.texto, /não entendi/i);
  assert.ok(r.botoes.some((b) => b.rotulo === 'Disposto'));
  assert.equal(M.getEstado().pendente.tipo, 'sensacao');
  assert.equal(salvos.length, 0);
});

test('Cancelar na pergunta não salva nada', async () => {
  await ateSensacao();
  const r = await clicar('Cancelar');
  assert.match(r.texto, /não registrei/i);
  assert.equal(M.getEstado().pendente, null);
  assert.equal(salvos.length, 0);
});

test('se já disse como acordou na mensagem, não pergunta de novo', async () => {
  await dizer('dormi 23 acordei 7 cansado'); await clicar('Salvar');
  const c = await dizer('10');
  assert.match(c.texto, /^Confira: .*acordou cansado/);
  await clicar('Salvar');
  assert.equal(salvos[0].sensacao, 2);
});

test('Corrigir pergunta o tempo e a sensação de novo', async () => {
  await ateSensacao(); await clicar('Cansado');
  await clicar('Corrigir');
  await dizer('20');
  const p = await clicar('Normal');
  assert.match(p.texto, /20 minutos.*acordou normal/);
  await clicar('Salvar');
  assert.equal(salvos[0].sensacao, 3);
  assert.equal(salvos[0].latencia, 20);
});
