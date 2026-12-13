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

/** Lê e valida um arquivo de backup (.json) ou a planilha (.csv) do próprio site.
    Retorna {ok, analise} ou {ok:false, erro}. */
export async function lerArquivo(arq) {
  if (!arq) return { ok: false, erro: 'Nenhum arquivo selecionado.' };
  if (arq.size > TAMANHO_MAX) return { ok: false, erro: 'Arquivo muito grande (máximo de 5 MB).' };
  if (!arq.size) return { ok: false, erro: 'O arquivo está vazio.' };
  const ehCSV = /\.csv$/i.test(arq.name) || /csv/.test(arq.type || '');
  const ehJSON = /\.json$/i.test(arq.name) || /json/.test(arq.type || '');
  if (!ehCSV && !ehJSON) return { ok: false, erro: 'Formato não reconhecido. Use o arquivo .json ("Baixar cópia dos meus dados") ou a planilha .csv baixada aqui no site.' };
  let texto;
  try { texto = (await arq.text()).replace(/^\ufeff/, ''); } catch { return { ok: false, erro: 'Não foi possível abrir o arquivo. Tente escolher de novo.' }; }
  if (ehCSV) return lerCSV(texto);
  let obj;
  try { obj = JSON.parse(texto); } catch { return { ok: false, erro: 'O arquivo está corrompido ou incompleto: não foi possível ler o conteúdo. Baixe a cópia de novo no aparelho de origem.' }; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, erro: 'Arquivo não reconhecido. Use uma cópia exportada pelo Sono em Dia.' };
  if (obj.app && obj.app !== 'Sono em Dia') return { ok: false, erro: `Este arquivo é de outro aplicativo (${String(obj.app).slice(0, 30)}), não do Sono em Dia.` };
  if (!Array.isArray(obj.registros) && !obj.app) return { ok: false, erro: 'Este arquivo não é uma cópia do Sono em Dia (parece ser de outro aplicativo).' };
  if (Array.isArray(obj.registros) && obj.registros.length && obj.registros.every((r) => r && r.materia && !r.dataDormir)) return { ok: false, erro: 'Este arquivo parece ser de um app de estudos, não do Sono em Dia.' };
  const an = A.analisarBackup(obj);
  if (!an.ok) return { ok: false, erro: an.erro };
  an.formato = 'json';
  an.exportadoEm = typeof obj.exportadoEm === 'string' ? obj.exportadoEm : null;
  an.versao = obj.versao ?? null;
  return { ok: true, analise: an };
}

/* ---------- Planilha CSV ---------- */
function dividirCSV(texto, sep) {
  const linhas = []; let campo = '', linha = [], aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') aspas = false; else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && texto[i + 1] === '\n') i++; linha.push(campo); linhas.push(linha); linha = []; campo = ''; }
    else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas.filter((l) => l.some((x) => x.trim()));
}
const dataBR = (t) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((t || '').trim()); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : (t || '').trim(); };
const horaCSV = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec((t || '').trim()); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : (t || '').trim(); };

export function lerCSV(texto) {
  const primeira = texto.split(/\r?\n/)[0] || '';
  const sep = (primeira.match(/;/g) || []).length >= (primeira.match(/,/g) || []).length ? ';' : ',';
  const linhas = dividirCSV(texto, sep);
  const cab = (linhas[0] || []).map((x) => x.trim().toLowerCase());
  if (!cab[0] || !cab[0].startsWith('noite') || !cab.some((c) => c.startsWith('acordou'))) {
    return { ok: false, erro: 'Esta planilha não está no formato do Sono em Dia. Use a planilha baixada no botão "Baixar planilha" sem mudar as colunas.' };
  }
  const regs = linhas.slice(1).map((l) => ({
    dataDormir: dataBR(l[0]), horaDormir: horaCSV(l[1]), dataAcordar: dataBR(l[2]), horaAcordar: horaCSV(l[3]),
    latencia: l[4], despertares: l[5], tempoAcordado: l[6], sensacao: l[7], obs: l[10] || '',
    tipo: /^cochilo/i.test((l[11] || '').trim()) ? 'cochilo' : 'noite', // planilhas antigas não têm a coluna: viram noite
  }));
  const an = A.analisarBackup({ registros: regs });
  if (!an.ok) return an;
  an.formato = 'csv'; an.exportadoEm = null; an.versao = null;
  an.metas = undefined; an.prefs = undefined; an.dicas = undefined; an.chat = undefined;
  // A planilha não traz IDs: reaproveita o ID do registro existente para não duplicar.
  const porChave = new Map(A.registros().map((r) => [A.chaveRegistro(r), r]));
  an.validos.forEach((r) => { const ex = porChave.get(A.chaveRegistro(r)); if (ex) r.id = ex.id; });
  return { ok: true, analise: an };
}

/* ---------- Prévia detalhada ---------- */
const CAMPOS = ['tipo', 'horaDormir', 'dataAcordar', 'horaAcordar', 'latencia', 'despertares', 'tempoAcordado', 'sensacao', 'obs'];
const igual = (a, b) => CAMPOS.every((k) => (a[k] ?? null) === (b[k] ?? null) || (String(a[k] ?? '') === String(b[k] ?? '')));

/** Compara o arquivo com o que já está no navegador. */
export function detalharImportacao(an) {
  const atuais = new Map(A.registros().map((r) => [A.chaveRegistro(r), r]));
  const novas = [], iguais = [], diferentes = [];
  an.validos.forEach((r) => {
    const ex = atuais.get(A.chaveRegistro(r));
    if (!ex) novas.push(r); else if (igual(r, ex)) iguais.push(r); else diferentes.push({ arquivo: r, atual: ex });
  });
  const datas = an.validos.map((r) => r.dataDormir).sort();
  const efs = C.agruparDias([...an.validos].sort((x, y) => (x.dataDormir + x.horaDormir).localeCompare(y.dataDormir + y.horaDormir))).map(C.efetivo);
  const media = efs.length ? Math.round(efs.reduce((s, x) => s + x, 0) / efs.length) : 0;
  const metaArq = an.metas && Number(an.metas.metaHoras) >= 3 ? Math.round(Number(an.metas.metaHoras) * 60) : C.metaMin();
  const naMeta = efs.filter((x) => x >= metaArq).length;
  const sens = an.validos.map((r) => r.sensacao).filter((x) => x);
  const doArquivo = new Set(an.validos.map(A.chaveRegistro));
  const soEmAtual = [...atuais.keys()].filter((k) => !doArquivo.has(k)).length;
  const demo = an.validos.filter((r) => r.demo).length;
  return {
    total: an.validos.length, novas, iguais, diferentes, soEmAtual, demo,
    inicio: datas[0] || null, fim: datas[datas.length - 1] || null,
    media, naMeta, metaArq, sensMedia: sens.length ? sens.reduce((s, x) => s + x, 0) / sens.length : null,
    atuais: atuais.size,
  };
}

/** Resumo do que existe no backup, para mostrar antes de restaurar. */
export function resumoBackup(an) {
  const nc = an.validos.filter((r) => r.tipo === 'cochilo').length, nn = an.validos.length - nc;
  const itens = [`${nn} ${nn === 1 ? 'noite registrada' : 'noites registradas'}`];
  if (nc) itens.push(`${nc} ${nc === 1 ? 'cochilo' : 'cochilos'}`);
  if (an.metas) itens.push('metas');
  if (an.prefs) itens.push('preferências');
  if (Array.isArray(an.dicas) && an.dicas.length) itens.push(`${an.dicas.length} ${an.dicas.length === 1 ? "dica" : "dicas"} em prática`);
  if (an.chat && Array.isArray(an.chat.mensagens) && an.chat.mensagens.length) itens.push('conversa com o assistente');
  return itens;
}
