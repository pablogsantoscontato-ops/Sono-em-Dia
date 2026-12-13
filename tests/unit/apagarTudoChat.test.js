/* Fluxo no assistente: pedir para apagar tudo → só "Eu confirmo" apaga. Armazenamento simulado. */
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = { addEventListener() {} };

let apagados = 0;
let conversa = null;
mock.module('../../js/armazenamento.js', {
  namedExports: {
    registros: () => [], metas: () => ({ metaHoras: 8, horaDormir: '23:00', horaAcordar: '07:00', latencia: 15 }), getRevisao: () => 0,
    lerBruto: () => conversa, gravarBruto: (_k, txt) => { conversa = txt; }, removerBruto: () => { conversa = null; },
    apagarTudo: () => { apagados++; },
    salvarMetas: () => ({ ok: true }), registroPorData: () => null, registrosDoDia: () => [], sobreposto: () => null, excluirRegistro() {}, salvarRegistro: () => ({ ok: true }),
    prefs: () => ({}), salvarPrefs: () => ({}),
  },
});
const M = await import('../../js/chatbot/motor.js');
M.LIMITES.INTERVALO_MIN_MS = 0; M.LIMITES.ATRASO_DIGITANDO_MS = 0; M.LIMITES.MAX_POR_MINUTO = 1000;
const esperar = () => new Promise((r) => setTimeout(r, 15));
const ultimaDoBot = () => M.getEstado().mensagens.filter((m) => m.de === 'bot').at(-1);
async function dizer(t) { const r = M.enviar(t); assert.equal(r.ok, true, r.motivo); await esperar(); return ultimaDoBot(); }

beforeEach(() => { apagados = 0; M.limparHistorico(); });

test('pede a frase "Eu confirmo" e só apaga com ela', async () => {
  const p = await dizer('Apagar todos os meus dados');
  assert.match(p.texto, /digite exatamente "Eu confirmo"/);
  assert.equal(M.getEstado().pendente.tipo, 'apagarTudo');
  assert.equal(apagados, 0);
  const r = await dizer('Eu confirmo');
  assert.equal(apagados, 1);
  assert.match(r.texto, /apaguei todos os seus dados/);
  assert.equal(M.getEstado().pendente, null);
});

for (const resposta of ['sim', 'Sim', 'eu confirmo', 'confirmo', 'apagar', 'Eu confirmo!', 'pode apagar']) {
  test(`"${resposta}" não apaga e cancela`, async () => {
    await dizer('apagar todos os dados');
    const r = await dizer(resposta);
    assert.equal(apagados, 0);
    assert.match(r.texto, /Não apaguei nada/);
    assert.equal(M.getEstado().pendente, null);
    // depois de cancelar, "Eu confirmo" sozinho também não apaga
    await dizer('Eu confirmo');
    assert.equal(apagados, 0);
  });
}

test('botão Cancelar não apaga', async () => {
  const p = await dizer('zerar tudo');
  const i = p.botoes.findIndex((b) => b.rotulo === 'Cancelar');
  M.clicarBotao(p.id, i); await esperar();
  assert.equal(apagados, 0);
  assert.match(ultimaDoBot().texto, /não apaguei nada/);
  assert.equal(M.getEstado().pendente, null);
});

test('"Eu confirmo" sem pedido antes não apaga nada', async () => {
  await dizer('Eu confirmo');
  assert.equal(apagados, 0);
});
