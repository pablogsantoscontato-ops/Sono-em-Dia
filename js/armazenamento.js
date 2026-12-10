/* ==========================================================
   Armazenamento local (localStorage com prefixo próprio).
   Camada isolada: no futuro pode ser trocada por um banco de dados
   mantendo as mesmas funções públicas.
   ========================================================== */
import { lerData, lerHora, dataValida, horaValida, duracaoMin, INAUGURACAO, INAUGURACAO_BR } from './datas.js';

export const PREFIXO = 'sonoemdia:';
export const VERSAO_DADOS = 2;
const CH = { registros: 'registros', metas: 'metas', prefs: 'prefs', chat: 'chat', dicas: 'dicas' };

export const METAS_PADRAO = { metaHoras: 8, horaDormir: '23:00', horaAcordar: '07:00', latencia: 15 };
export const PREFS_PADRAO = { nome: '', tema: 'escuro', animacoes: 'normais', mascote: true, boasVindas: false };

const ouvintes = new Set();
let revisao = 0;
let cacheRegistros = null;

function ler(chave, padrao) {
  try {
    const v = localStorage.getItem(PREFIXO + chave);
    return v ? JSON.parse(v) : padrao;
  } catch { return padrao; }
}
function gravar(chave, valor) {
  try { localStorage.setItem(PREFIXO + chave, JSON.stringify(valor)); return true; }
  catch (e) { console.warn('Falha ao salvar', chave, e); return false; }
}
export function lerBruto(chave) { try { return localStorage.getItem(PREFIXO + chave); } catch { return null; } }
export function gravarBruto(chave, txt) { localStorage.setItem(PREFIXO + chave, txt); }
export function removerBruto(chave) { try { localStorage.removeItem(PREFIXO + chave); } catch { /* ignora */ } }

export const getRevisao = () => revisao;
export function aoMudar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
function notificar(tipo) { revisao++; ouvintes.forEach((fn) => { try { fn(tipo); } catch (e) { console.error(e); } }); }

/* ---------- Registros ---------- */
export function registros() {
  if (!cacheRegistros) {
    const lista = ler(CH.registros, []);
    cacheRegistros = Array.isArray(lista) ? lista.filter((r) => validarRegistro(r).ok) : [];
    // id repetido (ex.: cópia antiga): ganha um novo para editar/excluir não afetar outra noite
    const vistos = new Set();
    cacheRegistros.forEach((r) => { if (vistos.has(r.id)) r.id = novoId(); vistos.add(r.id); });
    cacheRegistros.sort((a, b) => a.dataDormir.localeCompare(b.dataDormir));
  }
  return cacheRegistros;
}
function salvarRegistros(lista) {
  lista.sort((a, b) => a.dataDormir.localeCompare(b.dataDormir));
  cacheRegistros = lista;
  const ok = gravar(CH.registros, lista);
  notificar('registros');
  return ok;
}
export const registroPorData = (iso) => registros().find((r) => r.dataDormir === iso) || null;
export const registroPorId = (id) => registros().find((r) => r.id === id) || null;

// Id único: horário + contador crescente + sorteio (o contador evita colisões ao criar muitos no mesmo milissegundo).
let contadorId = 0;
function novoId() { return 'r' + Date.now().toString(36) + (contadorId++ % 1679616).toString(36).padStart(4, '0') + Math.random().toString(36).slice(2, 6); }

const numOuNull = (v, max) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n) : NaN;
};

/** Valida e normaliza um registro. Retorna {ok, erros, registro}. */
export function validarRegistro(r) {
  const erros = [];
  if (!r || typeof r !== 'object') return { ok: false, erros: ['Registro inválido.'] };
  if (!dataValida(r.dataDormir)) erros.push('Data em que foi dormir inválida.');
  else if (r.dataDormir < INAUGURACAO) erros.push(`O Sono em Dia começou em ${INAUGURACAO_BR}. Registre noites a partir dessa data.`);
  if (!horaValida(r.horaDormir)) erros.push('Horário em que foi dormir inválido.');
  if (!dataValida(r.dataAcordar)) erros.push('Data em que acordou inválida.');
  if (!horaValida(r.horaAcordar)) erros.push('Horário em que acordou inválido.');
  const latencia = numOuNull(r.latencia, 600);
  const despertares = numOuNull(r.despertares, 50);
  const tempoAcordado = numOuNull(r.tempoAcordado, 900);
  if (Number.isNaN(latencia)) erros.push('Tempo para pegar no sono inválido.');
  if (Number.isNaN(despertares)) erros.push('Número de despertares inválido.');
  if (Number.isNaN(tempoAcordado)) erros.push('Tempo acordado durante a noite inválido.');
  const sensacao = r.sensacao === null || r.sensacao === undefined || r.sensacao === '' ? null : Number(r.sensacao);
  if (sensacao !== null && !(sensacao >= 1 && sensacao <= 5)) erros.push('Sensação ao acordar inválida.');
  if (!erros.length) {
    const naCama = duracaoMin(r.dataDormir, r.horaDormir, r.dataAcordar, r.horaAcordar);
    if (naCama <= 0) erros.push('O horário de acordar precisa ser depois do horário de dormir.');
    else if (naCama > 24 * 60) erros.push('O intervalo entre dormir e acordar passa de 24 horas.');
    else if ((latencia || 0) + (tempoAcordado || 0) >= naCama) erros.push('Os tempos descontados são maiores que o tempo na cama.');
  }
  if (erros.length) return { ok: false, erros };
  return {
    ok: true, erros,
    registro: {
      id: typeof r.id === 'string' && r.id ? r.id : novoId(),
      dataDormir: r.dataDormir, horaDormir: r.horaDormir, dataAcordar: r.dataAcordar, horaAcordar: r.horaAcordar,
      latencia, despertares, tempoAcordado, sensacao,
      obs: typeof r.obs === 'string' ? r.obs.slice(0, 500) : '',
      demo: !!r.demo,
      criadoEm: r.criadoEm || new Date().toISOString(),
      atualizadoEm: new Date().toISOString(),
    },
  };
}

/** Salva (cria ou edita). Impede duas noites na mesma data. */
export function salvarRegistro(dados) {
  const v = validarRegistro(dados);
  if (!v.ok) return v;
  const lista = registros().slice();
  const dup = lista.find((x) => x.dataDormir === v.registro.dataDormir && x.id !== dados.id);
  if (dup) return { ok: false, duplicado: dup, erros: ['Já existe um registro para a noite de ' + v.registro.dataDormir.split('-').reverse().join('/') + '.'] };
  const i = lista.findIndex((x) => x.id === dados.id);
  if (i >= 0) { v.registro.criadoEm = lista[i].criadoEm; lista[i] = v.registro; }
  else lista.push(v.registro);
  const ok = salvarRegistros(lista);
  if (!ok) return { ok: false, erros: ['Não foi possível salvar: o armazenamento do navegador está cheio.'] };
  return { ok: true, registro: v.registro, editado: i >= 0 };
}

export function excluirRegistro(id) {
  const lista = registros().filter((r) => r.id !== id);
  salvarRegistros(lista);
}
export function removerDemonstracao() {
  const lista = registros().filter((r) => !r.demo);
  const n = registros().length - lista.length;
  salvarRegistros(lista);
  return n;
}
export const temDemonstracao = () => registros().some((r) => r.demo);

export function adicionarVarios(lista) {
  const atuais = registros().slice();
  const datas = new Set(atuais.map((r) => r.dataDormir));
  const ids = new Set(atuais.map((r) => r.id));
  let n = 0;
  for (const r of lista) {
    if (datas.has(r.dataDormir)) continue;
    const v = validarRegistro(r);
    if (!v.ok) continue;
    while (ids.has(v.registro.id)) v.registro.id = novoId();
    ids.add(v.registro.id); atuais.push(v.registro); datas.add(r.dataDormir); n++;
  }
  // -1 = o navegador não conseguiu gravar (armazenamento cheio)
  return salvarRegistros(atuais) ? n : -1;
}

/* ---------- Metas e preferências ---------- */
export function metas() { return { ...METAS_PADRAO, ...ler(CH.metas, {}) }; }
export function salvarMetas(m) {
  const meta = Number(m.metaHoras);
  if (!(meta >= 3 && meta <= 14)) return { ok: false, erro: 'A meta deve ficar entre 3 e 14 horas.' };
  if (!horaValida(m.horaDormir) || !horaValida(m.horaAcordar)) return { ok: false, erro: 'Horários inválidos.' };
  const lat = Number(m.latencia);
  if (!(lat >= 0 && lat <= 180)) return { ok: false, erro: 'O tempo para pegar no sono deve ficar entre 0 e 180 minutos.' };
  gravar(CH.metas, { metaHoras: Math.round(meta * 4) / 4, horaDormir: m.horaDormir, horaAcordar: m.horaAcordar, latencia: Math.round(lat) });
  notificar('metas');
  return { ok: true };
}
export function prefs() { return { ...PREFS_PADRAO, ...ler(CH.prefs, {}) }; }
export function salvarPrefs(parcial) {
  const p = { ...prefs(), ...parcial };
  p.nome = String(p.nome || '').slice(0, 40);
  gravar(CH.prefs, p);
  notificar('prefs');
  return p;
}

/* ---------- Backup ---------- */
/* ---------- Dicas marcadas como "Vou praticar" ---------- */
export function dicasPraticando() { const l = ler(CH.dicas, []); return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []; }
export function alternarDicaPraticando(id) {
  const l = dicasPraticando(); const i = l.indexOf(id);
  if (i >= 0) l.splice(i, 1); else l.push(id);
  gravar(CH.dicas, l); notificar('dicas');
  return i < 0;
}

/* ---------- Backup ---------- */
export function exportarBackup() {
  let chat = null;
  try { chat = JSON.parse(lerBruto(CH.chat) || 'null'); } catch { chat = null; }
  return {
    app: 'Sono em Dia', versao: VERSAO_DADOS, exportadoEm: new Date().toISOString(),
    registros: registros(), metas: metas(), prefs: prefs(), dicas: dicasPraticando(),
    chat: chat && Array.isArray(chat.mensagens) ? { mensagens: chat.mensagens } : null,
  };
}

/** Planilha CSV (abre no Excel / Google Planilhas). Separador ";" e BOM para acentos. */
export function exportarCSV(calcular) {
  const cab = ['Noite (data)', 'Dormiu às', 'Data ao acordar', 'Acordou às', 'Min. para pegar no sono', 'Despertares', 'Min. acordado à noite', 'Sensação (1-5)', 'Horas na cama', 'Horas de sono', 'Observação'];
  const q = (v) => { const t = v === null || v === undefined ? '' : String(v); return /[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const br = (iso) => iso.split('-').reverse().join('/');
  const hh = (min) => (min / 60).toFixed(2).replace('.', ',');
  const linhas = registros().map((r) => {
    const c = calcular(r);
    return [br(r.dataDormir), r.horaDormir, br(r.dataAcordar), r.horaAcordar, r.latencia, r.despertares, r.tempoAcordado, r.sensacao, hh(c.naCama), hh(c.efetivo), r.obs].map(q).join(';');
  });
  return '\ufeff' + [cab.join(';'), ...linhas].join('\r\n');
}

/** Valida um backup e retorna um relatório. Datas impossíveis (29/02 em ano comum, 31/04) são rejeitadas. */
export function analisarBackup(obj) {
  if (!obj || typeof obj !== 'object' || !Array.isArray(obj.registros)) {
    return { ok: false, erro: 'Arquivo não reconhecido. Use um backup exportado pelo Sono em Dia.' };
  }
  const validos = [], rejeitados = [];
  const datas = new Set();
  obj.registros.forEach((r, i) => {
    const v = validarRegistro(r);
    if (!v.ok) rejeitados.push({ linha: i + 1, data: r && r.dataDormir, motivo: v.erros[0] });
    else if (datas.has(v.registro.dataDormir)) rejeitados.push({ linha: i + 1, data: r.dataDormir, motivo: 'Noite duplicada no arquivo.' });
    else { datas.add(v.registro.dataDormir); validos.push(v.registro); }
  });
  return { ok: true, validos, rejeitados, metas: obj.metas, prefs: obj.prefs, dicas: obj.dicas, chat: obj.chat };
}

export function aplicarBackup(analise, modo = 'mesclar') {
  let lista;
  if (modo === 'substituir') lista = analise.validos.slice();
  else {
    const mapa = new Map(registros().map((r) => [r.dataDormir, r]));
    analise.validos.forEach((r) => mapa.set(r.dataDormir, r));
    lista = [...mapa.values()];
  }
  if (analise.metas && typeof analise.metas === 'object') {
    const m = { ...METAS_PADRAO, ...analise.metas };
    if (lerHora(m.horaDormir) !== null) salvarMetas(m);
  }
  if (analise.prefs && typeof analise.prefs === 'object') {
    const p = analise.prefs, atual = prefs(), novo = {};
    if (typeof p.nome === 'string') novo.nome = p.nome.slice(0, 40);
    if (['escuro', 'claro', 'sistema'].includes(p.tema)) novo.tema = p.tema;
    if (['normais', 'reduzidas', 'desligadas'].includes(p.animacoes)) novo.animacoes = p.animacoes;
    if (typeof p.mascote === 'boolean') novo.mascote = p.mascote;
    gravar(CH.prefs, { ...atual, ...novo, boasVindas: true });
  }
  if (Array.isArray(analise.dicas)) {
    const set = new Set(modo === 'substituir' ? [] : dicasPraticando());
    analise.dicas.filter((x) => typeof x === 'string' && x.length < 40).forEach((x) => set.add(x));
    gravar(CH.dicas, [...set]);
  }
  if (analise.chat && Array.isArray(analise.chat.mensagens)) {
    let atual = null;
    try { atual = JSON.parse(lerBruto(CH.chat) || 'null'); } catch { atual = null; }
    const vazio = !atual || !Array.isArray(atual.mensagens) || !atual.mensagens.length;
    if (modo === 'substituir' || vazio) {
      const msgs = analise.chat.mensagens.filter((m) => m && typeof m.texto === 'string' && (m.de === 'user' || m.de === 'bot'))
        .slice(-100).map((m) => ({ id: String(m.id || '').slice(0, 30) || 'm' + Math.random().toString(36).slice(2), de: m.de, texto: m.texto.slice(0, 800), t: Number(m.t) || Date.now(), ...(Array.isArray(m.botoes) ? { botoes: m.botoes.slice(0, 8), usado: true } : {}) }));
      gravar(CH.chat, { mensagens: msgs, pendente: null });
    }
  }
  const ok = salvarRegistros(lista);
  notificar('tudo');
  return ok;
}

export function apagarTudo() {
  Object.values(CH).forEach((c) => removerBruto(c));
  cacheRegistros = null;
  notificar('tudo');
}

export function usoArmazenamento() {
  let bytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIXO)) bytes += (k.length + (localStorage.getItem(k) || '').length) * 2;
    }
  } catch { /* ignora */ }
  return bytes;
}

export { lerData };
