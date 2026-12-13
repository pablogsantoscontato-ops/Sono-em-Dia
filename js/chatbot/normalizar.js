/* Normalização das mensagens do assistente: minúsculas, sem acentos e sem pontuação. */
export function normalizarMensagem(txt) {
  return String(txt || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9:\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
