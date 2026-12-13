/* Apagar todos os dados pelo assistente: só com a frase exata "Eu confirmo". */
export const FRASE_CONFIRMACAO = 'Eu confirmo';

export const PERGUNTA_APAGAR_TUDO = 'Tem certeza? Isso apaga TODOS os dados da sua conta: todas as noites registradas, metas, nome, dicas em prática e esta conversa. Não dá para desfazer. Se quiser mesmo apagar, digite exatamente "Eu confirmo". Qualquer outra resposta cancela.';
export const TEXTO_APAGADO = 'Pronto, apaguei todos os seus dados. Sua conta continua ativa e você pode começar a registrar de novo quando quiser.';
export const TEXTO_CANCELADO = 'Não apaguei nada. Para apagar, a resposta precisa ser exatamente "Eu confirmo". Se quiser tentar de novo, me peça "apagar todos os meus dados".';

/** Pedido para apagar tudo (texto já normalizado: minúsculo, sem acentos). */
export function pedeApagarTudo(n) {
  const verbo = '(?:apagar|apaga|apague|excluir|exclui|exclua|deletar|deleta|delete|limpar|limpa|limpe|zerar|zera|zere|resetar|reseta|remover|remove|remova)';
  return new RegExp(`\\b${verbo}\\s+(?:todos\\s+)?(?:os\\s+)?(?:meus\\s+)?(?:todos\\s+os\\s+)?dados\\b`).test(n)
    || new RegExp(`\\b${verbo}\\s+(?:tudo|todos os (?:meus )?registros|todas as (?:minhas )?noites)\\b`).test(n);
}

/**
 * A confirmação vale só se a pessoa digitou exatamente "Eu confirmo".
 * Toleramos apenas espaços nas pontas e as aspas em volta (a frase aparece entre aspas na pergunta).
 */
export function confirmacaoExata(texto) {
  const t = String(texto ?? '').trim().replace(/^["“”'‘’]+|["“”'‘’]+$/g, '').trim();
  return t === FRASE_CONFIRMACAO;
}
