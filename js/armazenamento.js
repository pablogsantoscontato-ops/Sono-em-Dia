/* ==========================================================
   Camada de dados do Sono em Dia.
   Fonte principal: Supabase (PostgreSQL com RLS, um conjunto de dados por conta).
   Estrutura de dados no modelo do Proficiency Study:
   - cópia da conta no IndexedDB (servicos/cacheLocal.js) + leitura só do que mudou (cursor);
   - exclusão marcada (apagado = true), para os outros aparelhos também removerem;
   - preferências em chave → valor (tabela ajustes).
   Os dados ficam numa cópia em memória para as telas responderem na hora;
   cada alteração é enviada ao servidor pela fila de sincronização (servicos/sincronizacao.js).
   As funções públicas são as mesmas da versão anterior, então páginas e assistente não mudaram.
   ========================================================== */
import { lerData, lerHora, dataValida, horaValida, duracaoMin, minutosAbs, somarDias, INAUGURACAO, INAUGURACAO_BR } from './datas.js';
import * as B from './servicos/banco.js';
import * as S from './servicos/sincronizacao.js';
import * as Cache from './servicos/cacheLocal.js';
import { mesclarMudancas, inicioLeitura } from './servicos/mesclar.js';
import { normalizarOcultas, CHAVE_AJUSTE_METRICAS } from './metricas.js';

export const PREFIXO = 'sonoemdia:';
export const VERSAO_DADOS = 3;
const CHAVE_PREFS_LOCAIS = PREFIXO + 'prefs'; // lida também pelo script do index.html (evita piscar o tema)

export const METAS_PADRAO = { metaHoras: 8, horaDormir: '23:00', horaAcordar: '07:00', latencia: 15 };
export const PREFS_PADRAO = { nome: '', tema: 'escuro', animacoes: 'normais', mascote: true, boasVindas: false };
const LOCAIS = ['tema', 'animacoes']; // também vão para a tabela ajustes (seguem a conta)
const TEMAS = ['escuro', 'claro', 'sistema'], ANIMACOES = ['normais', 'reduzidas', 'desligadas'];

const ouvintes = new Set();
let revisao = 0;
let usuario = null;          // { id, email }
let cacheRegistros = [];
let indicePorData = new Map(), indicePorId = new Map();
let metasAtual = { ...METAS_PADRAO };
let prefsConta = { nome: '', mascote: true, boasVindas: false };
let dicasAtual = [];
let conversa = { mensagens: [], pendente: null };
let metricasOcultasAtual = []; // cartões de Estatísticas ocultos (tabela ajustes, segue a conta)
let carregado = false;

export const getRevisao = () => revisao;
export function aoMudar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
function notificar(tipo) { revisao++; ouvintes.forEach((fn) => { try { fn(tipo); } catch (e) { console.error(e); } }); }
export const usuarioAtual = () => usuario;
export const dadosCarregados = () => carregado;

/* Um dia pode ter uma noite e vários cochilos. indicePorData guarda só as noites;
   indiceDia guarda tudo o que começou naquele dia. Ordem: data, depois horário de deitar. */
let indiceDia = new Map();
export const ehCochilo = (r) => !!r && r.tipo === 'cochilo';
/** Chave que identifica um registro sem o id: noite = data; cochilo = data + horário. */
export const chaveRegistro = (r) => (ehCochilo(r) ? `c:${r.dataDormir}:${r.horaDormir}` : `n:${r.dataDormir}`);
const ordem = (a, b) => a.dataDormir.localeCompare(b.dataDormir) || a.horaDormir.localeCompare(b.horaDormir) || (ehCochilo(a) ? 1 : 0) - (ehCochilo(b) ? 1 : 0);
function reindexar() {
  cacheRegistros.sort(ordem);
  indicePorData = new Map(); indiceDia = new Map(); indicePorId = new Map();
  for (const r of cacheRegistros) {
    if (!ehCochilo(r)) indicePorData.set(r.dataDormir, r);
    const l = indiceDia.get(r.dataDormir); if (l) l.push(r); else indiceDia.set(r.dataDormir, [r]);
    indicePorId.set(r.id, r);
  }
}
/** Início e fim absolutos (minutos) de um registro. */
const faixa = (r) => { const i = minutosAbs(r.dataDormir, r.horaDormir); return [i, i + duracaoMin(r.dataDormir, r.horaDormir, r.dataAcordar, r.horaAcordar)]; };
/** Outro registro cujo horário se cruza com o de r (o próprio r e `ignorar` não contam). */
export function sobreposto(r, ignorar = null) {
  const [i, f] = faixa(r);
  for (let k = -1; k <= 1; k++) {
    for (const o of indiceDia.get(somarDias(r.dataDormir, k)) || []) {
      if (o.id === r.id || o.id === ignorar) continue;
      const [oi, of] = faixa(o);
      if (oi < f && i < of) return o;
    }
  }
  return null;
}

/* ---------- Carregamento da conta ---------- */
/**
 * Lê a cópia local (IndexedDB) e pede à conta só o que mudou depois dela.
 * Sem cópia (primeira vez, outro aparelho, navegador sem IndexedDB) lê a conta inteira.
 * Depois aplica os envios que ficaram pendentes neste aparelho.
 */
async function lerDaConta(aoProgresso, { tudo = false } = {}) {
  const temCache = await Cache.abrir(usuario.id);
  let local = { registros: [], cursor: null };
  if (temCache && !tudo) local = await Cache.ler().catch(() => ({ registros: [], cursor: null }));
  const desde = inicioLeitura(local.cursor);
  const base = desde ? local.registros : [];
  const mudancas = await B.lerMudancas(desde, aoProgresso);
  const r = mesclarMudancas(base, mudancas, desde ? local.cursor : null);
  if (temCache) {
    const gravacao = desde ? { por: r.por, tirar: r.tirar, cursor: r.cursor } : { por: r.lista, cursor: r.cursor, limpar: true };
    await Cache.gravar(gravacao).catch((e) => console.warn('[cópia local]', e));
  }
  return r.lista;
}

function aplicarAjustes(aj) {
  const loc = lerPrefsLocais();
  if (TEMAS.includes(aj.tema)) loc.tema = aj.tema;
  if (ANIMACOES.includes(aj.animacoes)) loc.animacoes = aj.animacoes;
  if (CHAVE_AJUSTE_METRICAS in aj) metricasOcultasAtual = normalizarOcultas(aj[CHAVE_AJUSTE_METRICAS]);
  gravarPrefsLocais(loc);
}

export async function carregarDados(user, aoProgresso) {
  usuario = { id: user.id, email: user.email };
  const [regs, perfil, msgs, aj] = await Promise.all([lerDaConta(aoProgresso), B.lerPerfil(user.id), B.lerConversa(), B.lerAjustes()]);
  cacheRegistros = regs.filter((r) => validarRegistro(r).ok);
  metasAtual = { ...METAS_PADRAO, ...perfil.metas };
  prefsConta = { ...prefsConta, ...perfil.prefs };
  dicasAtual = perfil.dicas;
  metricasOcultasAtual = [];
  aplicarAjustes(aj);
  conversa = { mensagens: msgs, pendente: null };
  const pendentes = S.iniciarSync(user.id, { rejeitado: aoRejeitar });
  for (const op of pendentes) aplicarOperacaoLocal(op);
  reindexar();
  carregado = true;
  notificar('tudo');
}

/** Recarrega a conta inteira do servidor (ex.: depois que o servidor recusou uma alteração). */
export async function recarregarDoServidor() {
  if (!usuario) return;
  const [regs, perfil] = await Promise.all([lerDaConta(null, { tudo: true }), B.lerPerfil(usuario.id)]);
  cacheRegistros = regs;
  metasAtual = { ...METAS_PADRAO, ...perfil.metas };
  prefsConta = { ...prefsConta, ...perfil.prefs };
  dicasAtual = perfil.dicas;
  reindexar();
  notificar('tudo');
}

/** Apaga a cópia local desta conta (ao sair do aparelho). */
export async function limparCopiaLocal() {
  if (usuario) await Cache.apagar(usuario.id);
}

/** Exclui a conta e tudo o que está nela. A sessão é encerrada depois. */
export async function excluirConta() {
  if (!usuario) return;
  await B.excluirConta();
  S.descartarFila();
  await Cache.apagar(usuario.id);
}

function aplicarOperacaoLocal(op) {
  if (op.tipo === 'upsert') { const ch = chaveRegistro(op.registro); cacheRegistros = cacheRegistros.filter((r) => r.id !== op.registro.id && chaveRegistro(r) !== ch); cacheRegistros.push(op.registro); }
  else if (op.tipo === 'delete') cacheRegistros = cacheRegistros.filter((r) => r.id !== op.id);
  else if (op.tipo === 'limpar') cacheRegistros = [];
  else if (op.tipo === 'perfil') {
    const d = op.dados;
    for (const k of Object.keys(METAS_PADRAO)) if (k in d) metasAtual[k] = d[k];
    for (const k of ['nome', 'mascote', 'boasVindas']) if (k in d) prefsConta[k] = d[k];
    if (Array.isArray(d.dicas)) dicasAtual = d.dicas;
  } else if (op.tipo === 'conversa') conversa.mensagens = op.mensagens;
  else if (op.tipo === 'ajuste') aplicarAjustes({ [op.nome]: op.valor });
}

let ouvinteRejeicao = null;
export function aoRecusarServidor(fn) { ouvinteRejeicao = fn; }
function aoRejeitar(lote, erro) {
  if (ouvinteRejeicao) ouvinteRejeicao(lote, erro);
  recarregarDoServidor().catch((e) => console.error(e));
}

/* ---------- Registros ---------- */
export function registros() { return cacheRegistros; }
/** A noite (não o cochilo) do dia em que a pessoa deitou. */
export const registroPorData = (iso) => indicePorData.get(iso) || null;
/** Tudo o que foi registrado no dia (noite e cochilos), em ordem de horário. */
export const registrosDoDia = (iso) => (indiceDia.get(iso) || []).slice();
export const registroPorId = (id) => indicePorId.get(id) || null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function novoId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
const numOuNull = (v, max) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n) : NaN;
};

/** Valida e normaliza um registro. Retorna {ok, erros, registro}. */
export function validarRegistro(r) {
  const erros = [];
  if (!r || typeof r !== 'object') return { ok: false, erros: ['Registro inválido.'] };
  const tipo = r.tipo === 'cochilo' ? 'cochilo' : 'noite';
  if (r.tipo !== undefined && r.tipo !== null && r.tipo !== 'noite' && r.tipo !== 'cochilo') erros.push('Tipo de sono inválido (use noite ou cochilo).');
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
    else if (tipo === 'cochilo' && naCama > 8 * 60) erros.push('Um cochilo pode ter no máximo 8 horas. Se foi mais, registre como noite.');
    else if ((latencia || 0) + (tempoAcordado || 0) >= naCama) erros.push('Os tempos descontados são maiores que o tempo na cama.');
  }
  if (erros.length) return { ok: false, erros };
  return {
    ok: true, erros,
    registro: {
      id: typeof r.id === 'string' && UUID.test(r.id) ? r.id : novoId(),
      tipo, dataDormir: r.dataDormir, horaDormir: r.horaDormir, dataAcordar: r.dataAcordar, horaAcordar: r.horaAcordar,
      latencia, despertares, tempoAcordado, sensacao,
      obs: typeof r.obs === 'string' ? r.obs.slice(0, 500) : '',
      demo: !!r.demo,
      criadoEm: r.criadoEm || new Date().toISOString(),
      atualizadoEm: new Date().toISOString(),
    },
  };
}

const br = (iso) => iso.split('-').reverse().join('/');
/** Salva (cria ou edita). Uma noite por data; cochilos à vontade, mas sem cruzar horários
 *  com outro registro. A tela atualiza na hora; o envio segue em segundo plano. */
export function salvarRegistro(dados) {
  const v = validarRegistro(dados);
  if (!v.ok) return v;
  if (!ehCochilo(v.registro)) {
    const dup = indicePorData.get(v.registro.dataDormir);
    if (dup && dup.id !== dados.id) return { ok: false, duplicado: dup, erros: ['Já existe uma noite registrada em ' + br(v.registro.dataDormir) + '. Se foi um cochilo, escolha "Cochilo".'] };
  }
  const cruza = sobreposto({ ...v.registro, id: dados.id || v.registro.id });
  if (cruza) return { ok: false, sobreposto: cruza, erros: [`Esse horário cruza com ${ehCochilo(cruza) ? 'o cochilo' : 'a noite'} de ${br(cruza.dataDormir)} (${cruza.horaDormir} → ${cruza.horaAcordar}).`] };
  const anterior = dados.id ? indicePorId.get(dados.id) : null;
  if (anterior) { v.registro.id = anterior.id; v.registro.criadoEm = anterior.criadoEm; }
  cacheRegistros = cacheRegistros.filter((r) => r.id !== v.registro.id);
  cacheRegistros.push(v.registro);
  reindexar();
  S.salvarRegistroRemoto(v.registro);
  notificar('registros');
  return { ok: true, registro: v.registro, editado: !!anterior };
}

export function excluirRegistro(id) {
  if (!indicePorId.has(id)) return;
  cacheRegistros = cacheRegistros.filter((r) => r.id !== id);
  reindexar();
  S.excluirRegistroRemoto(id);
  notificar('registros');
}
export function removerDemonstracao() {
  const demo = cacheRegistros.filter((r) => r.demo);
  cacheRegistros = cacheRegistros.filter((r) => !r.demo);
  reindexar();
  demo.forEach((r) => S.excluirRegistroRemoto(r.id));
  notificar('registros');
  return demo.length;
}
export const temDemonstracao = () => cacheRegistros.some((r) => r.demo);

/** Acrescenta várias noites de uma vez (ignora datas que já existem). Devolve quantas entraram. */
export function adicionarVarios(lista) {
  let n = 0;
  for (const r of lista) {
    const v = validarRegistro({ ...r, id: undefined });
    if (!v.ok) continue;
    if ((!ehCochilo(v.registro) && indicePorData.has(v.registro.dataDormir)) || sobreposto(v.registro)) continue;
    cacheRegistros.push(v.registro); indicePorId.set(v.registro.id, v.registro);
    if (!ehCochilo(v.registro)) indicePorData.set(v.registro.dataDormir, v.registro);
    const l = indiceDia.get(v.registro.dataDormir); if (l) l.push(v.registro); else indiceDia.set(v.registro.dataDormir, [v.registro]);
    S.salvarRegistroRemoto(v.registro); n++;
  }
  reindexar();
  notificar('registros');
  return n;
}

/* ---------- Metas e preferências ---------- */
export function metas() { return { ...metasAtual }; }
export function salvarMetas(m) {
  const meta = Number(m.metaHoras);
  if (!(meta >= 3 && meta <= 14)) return { ok: false, erro: 'A meta deve ficar entre 3 e 14 horas.' };
  if (!horaValida(m.horaDormir) || !horaValida(m.horaAcordar)) return { ok: false, erro: 'Horários inválidos.' };
  const lat = Number(m.latencia);
  if (!(lat >= 0 && lat <= 180)) return { ok: false, erro: 'O tempo para pegar no sono deve ficar entre 0 e 180 minutos.' };
  metasAtual = { metaHoras: Math.round(meta * 4) / 4, horaDormir: m.horaDormir, horaAcordar: m.horaAcordar, latencia: Math.round(lat) };
  S.salvarPerfilRemoto({ ...metasAtual });
  notificar('metas');
  return { ok: true };
}

function lerPrefsLocais() {
  try { const o = JSON.parse(localStorage.getItem(CHAVE_PREFS_LOCAIS) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
}
function gravarPrefsLocais(loc) {
  try { localStorage.setItem(CHAVE_PREFS_LOCAIS, JSON.stringify({ tema: loc.tema, animacoes: loc.animacoes })); } catch { /* ignora */ }
}
export function prefs() {
  const loc = lerPrefsLocais();
  const out = { ...PREFS_PADRAO, ...prefsConta };
  LOCAIS.forEach((k) => { if (loc[k]) out[k] = loc[k]; });
  return out;
}
/** Tema e animações: cópia neste aparelho (evita piscar ao abrir) + tabela ajustes.
 *  Nome, mascote e boas-vindas vão para o perfil. */
export function salvarPrefs(parcial) {
  const loc = lerPrefsLocais(), remoto = {};
  for (const [k, v] of Object.entries(parcial)) {
    if (LOCAIS.includes(k)) {
      if (loc[k] !== v && usuario && (TEMAS.includes(v) || ANIMACOES.includes(v))) S.salvarAjusteRemoto(k, v);
      loc[k] = v;
    }
    else if (k === 'nome') remoto.nome = prefsConta.nome = String(v || '').slice(0, 40);
    else if (k === 'mascote' || k === 'boasVindas') remoto[k] = prefsConta[k] = !!v;
  }
  gravarPrefsLocais(loc);
  if (Object.keys(remoto).length && usuario) S.salvarPerfilRemoto(remoto);
  notificar('prefs');
  return prefs();
}

/* ---------- Métricas ocultas na página Estatísticas ---------- */
export const metricasOcultas = () => [...metricasOcultasAtual];
export function salvarMetricasOcultas(lista) {
  metricasOcultasAtual = normalizarOcultas(lista);
  if (usuario) S.salvarAjusteRemoto(CHAVE_AJUSTE_METRICAS, metricasOcultasAtual);
  notificar('prefs');
  return metricasOcultas();
}

/* ---------- Dicas marcadas como "Vou praticar" ---------- */
export function dicasPraticando() { return dicasAtual.filter((x) => typeof x === 'string'); }
export function alternarDicaPraticando(id) {
  const l = dicasPraticando(); const i = l.indexOf(id);
  if (i >= 0) l.splice(i, 1); else l.push(id);
  dicasAtual = l;
  S.salvarPerfilRemoto({ dicas: l });
  notificar('dicas');
  return i < 0;
}

/* ---------- Conversa do assistente ----------
   O motor do chat usa lerBruto/gravarBruto('chat'); aqui isso vira a conversa da conta. */
export function lerBruto(chave) {
  if (chave !== 'chat') return null;
  return JSON.stringify({ mensagens: conversa.mensagens, pendente: conversa.pendente });
}
export function gravarBruto(chave, txt) {
  if (chave !== 'chat') return;
  const o = JSON.parse(txt);
  const msgs = Array.isArray(o.mensagens) ? o.mensagens : [];
  const mudou = JSON.stringify(msgs) !== JSON.stringify(conversa.mensagens);
  conversa = { mensagens: msgs, pendente: o.pendente || null };
  if (mudou && usuario) S.salvarConversaRemota(msgs);
}
export function removerBruto(chave) {
  if (chave !== 'chat') return;
  conversa = { mensagens: [], pendente: null };
  if (usuario) S.salvarConversaRemota([]);
}

/* ---------- Backup ---------- */
export function exportarBackup() {
  return {
    app: 'Sono em Dia', versao: VERSAO_DADOS, exportadoEm: new Date().toISOString(),
    registros: registros(), metas: metas(), prefs: prefs(), dicas: dicasPraticando(),
    chat: conversa.mensagens.length ? { mensagens: conversa.mensagens } : null,
  };
}
/** Planilha CSV (abre no Excel / Google Planilhas). Separador ";" e BOM para acentos. */
export function exportarCSV(calcular) {
  const cab = ['Noite (data)', 'Dormiu às', 'Data ao acordar', 'Acordou às', 'Min. para pegar no sono', 'Despertares', 'Min. acordado à noite', 'Sensação (1-5)', 'Horas na cama', 'Horas de sono', 'Observação', 'Tipo'];
  const q = (v) => { const t = v === null || v === undefined ? '' : String(v); return /[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const br = (iso) => iso.split('-').reverse().join('/');
  const hh = (min) => (min / 60).toFixed(2).replace('.', ',');
  const linhas = registros().map((r) => {
    const c = calcular(r);
    return [br(r.dataDormir), r.horaDormir, br(r.dataAcordar), r.horaAcordar, r.latencia, r.despertares, r.tempoAcordado, r.sensacao, hh(c.naCama), hh(c.efetivo), r.obs, ehCochilo(r) ? 'Cochilo' : 'Noite'].map(q).join(';');
  });
  return '\ufeff' + [cab.join(';'), ...linhas].join('\r\n');
}

/** Valida um backup e retorna um relatório. Datas impossíveis (29/02 em ano comum, 31/04) são rejeitadas. */
export function analisarBackup(obj) {
  if (!obj || typeof obj !== 'object' || !Array.isArray(obj.registros)) {
    return { ok: false, erro: 'Arquivo não reconhecido. Use um backup exportado pelo Sono em Dia.' };
  }
  const validos = [], rejeitados = [];
  const chaves = new Set();
  obj.registros.forEach((r, i) => {
    const v = validarRegistro(r);
    if (!v.ok) rejeitados.push({ linha: i + 1, data: r && r.dataDormir, motivo: v.erros[0] });
    else if (chaves.has(chaveRegistro(v.registro))) rejeitados.push({ linha: i + 1, data: r.dataDormir, motivo: ehCochilo(v.registro) ? 'Cochilo duplicado no arquivo.' : 'Noite duplicada no arquivo.' });
    else { chaves.add(chaveRegistro(v.registro)); validos.push(v.registro); }
  });
  return { ok: true, validos, rejeitados, metas: obj.metas, prefs: obj.prefs, dicas: obj.dicas, chat: obj.chat };
}

export function aplicarBackup(analise, modo = 'mesclar') {
  if (modo === 'substituir') {
    cacheRegistros = [];
    S.limparRegistrosRemoto();
  }
  const porChave = new Map(cacheRegistros.map((r) => [chaveRegistro(r), r]));
  for (const r of analise.validos) {
    const ex = porChave.get(chaveRegistro(r));
    const novo = { ...r, id: ex ? ex.id : (UUID.test(r.id) && !indicePorId.has(r.id) ? r.id : novoId()) };
    porChave.set(chaveRegistro(r), novo);
    S.salvarRegistroRemoto(novo);
  }
  cacheRegistros = [...porChave.values()];
  reindexar();
  if (analise.metas && typeof analise.metas === 'object') {
    const m = { ...METAS_PADRAO, ...analise.metas };
    if (lerHora(m.horaDormir) !== null) salvarMetas(m);
  }
  if (analise.prefs && typeof analise.prefs === 'object') {
    const p = analise.prefs, novo = { boasVindas: true };
    if (typeof p.nome === 'string') novo.nome = p.nome.slice(0, 40);
    if (['escuro', 'claro', 'sistema'].includes(p.tema)) novo.tema = p.tema;
    if (['normais', 'reduzidas', 'desligadas'].includes(p.animacoes)) novo.animacoes = p.animacoes;
    if (typeof p.mascote === 'boolean') novo.mascote = p.mascote;
    salvarPrefs(novo);
  }
  if (Array.isArray(analise.dicas)) {
    const set = new Set(modo === 'substituir' ? [] : dicasPraticando());
    analise.dicas.filter((x) => typeof x === 'string' && x.length < 40).forEach((x) => set.add(x));
    dicasAtual = [...set];
    S.salvarPerfilRemoto({ dicas: dicasAtual });
  }
  if (analise.chat && Array.isArray(analise.chat.mensagens)) {
    const vazio = !conversa.mensagens.length;
    if (modo === 'substituir' || vazio) {
      const msgs = analise.chat.mensagens.filter((m) => m && typeof m.texto === 'string' && (m.de === 'user' || m.de === 'bot'))
        .slice(-100).map((m) => ({ id: String(m.id || '').slice(0, 30) || 'm' + Math.random().toString(36).slice(2), de: m.de, texto: m.texto.slice(0, 800), t: Number(m.t) || Date.now(), ...(Array.isArray(m.botoes) ? { botoes: m.botoes.slice(0, 8), usado: true } : {}) }));
      conversa = { mensagens: msgs, pendente: null };
      S.salvarConversaRemota(msgs);
    }
  }
  notificar('tudo');
  return true;
}

/** Apaga os dados da conta (noites, metas, nome, dicas e conversa). A conta continua existindo. */
export function apagarTudo() {
  cacheRegistros = []; reindexar();
  S.limparRegistrosRemoto();
  metasAtual = { ...METAS_PADRAO };
  prefsConta = { nome: '', mascote: true, boasVindas: true };
  dicasAtual = [];
  S.salvarPerfilRemoto({ ...METAS_PADRAO, nome: '', mascote: true, boasVindas: true, dicas: [] });
  conversa = { mensagens: [], pendente: null };
  S.salvarConversaRemota([]);
  notificar('tudo');
}

export { lerData };
