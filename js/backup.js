/* Backup: baixar cópia (JSON ou planilha CSV) e ler arquivo para restaurar.
   Usado pela página Configurações e pelo Assistente do Sono. */
import * as A from './armazenamento.js';
import * as C from './calculos.js';
import { hojeISO } from './datas.js';

export const TAMANHO_MAX = 5 * 1024 * 1024;

export function baixar(nome, texto, tipo = 'application/json') {
  const blob = new Blob([texto], { type: tipo + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function baixarBackup() {
  const nome = `sono-em-dia-backup-${hojeISO()}.json`;
  baixar(nome, JSON.stringify(A.exportarBackup(), null, 2));
  return nome;
}

export function baixarCSV() {
  const nome = `sono-em-dia-registros-${hojeISO()}.csv`;
  baixar(nome, A.exportarCSV((r) => ({ naCama: C.naCama(r), efetivo: C.efetivo(r) })), 'text/csv');
  return nome;
}

/** Lê e valida um arquivo de backup. Retorna {ok, analise} ou {ok:false, erro}. */
export async function lerArquivo(arq) {
  if (!arq) return { ok: false, erro: 'Nenhum arquivo selecionado.' };
  if (arq.size > TAMANHO_MAX) return { ok: false, erro: 'Arquivo muito grande (máximo de 5 MB).' };
  if (!/\.json$/i.test(arq.name) && arq.type && !/json/.test(arq.type)) return { ok: false, erro: 'Escolha o arquivo .json gerado pelo botão "Baixar cópia dos meus dados".' };
  let obj;
  try { obj = JSON.parse(await arq.text()); } catch { return { ok: false, erro: 'Não foi possível ler o arquivo. Ele precisa ser o .json gerado pelo Sono em Dia.' }; }
  const an = A.analisarBackup(obj);
  if (!an.ok) return { ok: false, erro: an.erro };
  return { ok: true, analise: an };
}

/** Resumo do que existe no backup, para mostrar antes de restaurar. */
export function resumoBackup(an) {
  const itens = [`${an.validos.length} ${an.validos.length === 1 ? 'noite registrada' : 'noites registradas'}`];
  if (an.metas) itens.push('metas');
  if (an.prefs) itens.push('preferências');
  if (Array.isArray(an.dicas) && an.dicas.length) itens.push(`${an.dicas.length} ${an.dicas.length === 1 ? "dica" : "dicas"} em prática`);
  if (an.chat && Array.isArray(an.chat.mensagens) && an.chat.mensagens.length) itens.push('conversa com o assistente');
  return itens;
}
