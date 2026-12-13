/* Apagar todos os dados pelo assistente: só com "Eu confirmo" exato. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirmacaoExata, pedeApagarTudo, FRASE_CONFIRMACAO, PERGUNTA_APAGAR_TUDO } from '../../js/chatbot/apagarTudo.js';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = { addEventListener() {} };
const { normalizarMensagem } = await import('../../js/chatbot/normalizar.js');

test('a pergunta mostra a frase entre aspas', () => {
  assert.equal(FRASE_CONFIRMACAO, 'Eu confirmo');
  assert.ok(PERGUNTA_APAGAR_TUDO.includes('"Eu confirmo"'));
});

test('"Eu confirmo" exato confirma (com espaços nas pontas ou entre aspas)', () => {
  for (const t of ['Eu confirmo', '  Eu confirmo  ', '"Eu confirmo"', '“Eu confirmo”']) assert.equal(confirmacaoExata(t), true, t);
});

test('qualquer outra resposta não confirma', () => {
  for (const t of ['eu confirmo', 'EU CONFIRMO', 'Eu Confirmo', 'Eu confirmo!', 'Eu confirmo.', 'Eu  confirmo', 'Euconfirmo', 'confirmo', 'sim', 'Sim', 'apagar', 'Apagar', 'ok', 'pode apagar', 'Eu confirmo sim', 'Não', '', null, undefined]) {
    assert.equal(confirmacaoExata(t), false, String(t));
  }
});

test('entende pedidos para apagar tudo', () => {
  for (const t of ['Apagar todos os dados', 'apagar todos os meus dados', 'Quero apagar meus dados', 'Excluir todos os dados do site', 'limpar meus dados', 'zerar tudo', 'apaga tudo', 'Deletar todos os registros', 'apagar todas as noites']) {
    assert.equal(pedeApagarTudo(normalizarMensagem(t)), true, t);
  }
});

test('não confunde com apagar só o último registro nem com excluir a conta', () => {
  for (const t of ['Apagar o último registro', 'apagar a noite de ontem', 'excluir minha conta', 'Quantas horas dormi?', 'Dormi às 23:00 e acordei às 07:00']) {
    assert.equal(pedeApagarTudo(normalizarMensagem(t)), false, t);
  }
});
