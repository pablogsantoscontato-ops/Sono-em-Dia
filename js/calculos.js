/* ==========================================================
   Cálculos e indicadores de sono (com cache por revisão dos dados).
   ========================================================== */
import * as D from './datas.js';
import { registros, metas, getRevisao } from './armazenamento.js';

/* ---------- Cache: recalcula só quando os registros/metas mudam ---------- */
const cache = new Map();
let revCache = -1;
export function memo(chave, fn) {
  const rev = getRevisao();
  if (rev !== revCache) { cache.clear(); revCache = rev; }
  if (!cache.has(chave)) cache.set(chave, fn());
  return cache.get(chave);
}

/* ---------- Por registro ---------- */
const naCamaUm = (r) => D.duracaoMin(r.dataDormir, r.horaDormir, r.dataAcordar, r.horaAcordar);
const efetivoUm = (r) => naCamaUm(r) - (r.latencia || 0) - (r.tempoAcordado || 0);
/** Tempo na cama. Num dia com cochilos (ver dias()), soma noite + cochilos. */
export const naCama = (r) => (r.itens ? r.naCamaTotal : naCamaUm(r));
/** Duração efetiva estimada = na cama − tempo para adormecer − tempo acordado (apenas o que foi informado).
 *  Num dia com cochilos, soma noite + cochilos. */
export const efetivo = (r) => (r.itens ? r.efetivoTotal : efetivoUm(r));
export const semDescontos = (r) => r.latencia === null && r.tempoAcordado === null;
export const ehCochilo = (r) => !!r && r.tipo === 'cochilo';
export const TIPOS = { noite: 'Noite', cochilo: 'Cochilo' };
export const rotuloTipo = (r) => (ehCochilo(r) ? 'Cochilo' : 'Noite');

/* ---------- Dias: noite + cochilos do mesmo dia somados ----------
   O dia é o dia em que a pessoa deitou (00:00–00:00, Brasília).
   Dia com só uma noite e nenhum cochilo usa o próprio registro (nada é copiado).
   Dia com cochilos vira um objeto com os campos da noite (horários, sensação…)
   e o sono do dia inteiro em efetivoTotal/naCamaTotal.
   soCochilo = true quando o dia não tem noite: fica fora das médias de horário. */
export function agruparDias(lista) {
  const out = [];
  let i = 0;
  while (i < lista.length) {
    let j = i + 1;
    while (j < lista.length && lista[j].dataDormir === lista[i].dataDormir) j++;
    if (j - i === 1 && !ehCochilo(lista[i])) out.push(lista[i]);
    else {
      const itens = lista.slice(i, j);
      const noite = itens.find((r) => !ehCochilo(r));
      const cochilos = itens.filter(ehCochilo);
      const base = noite || cochilos[0];
      const minCochilos = cochilos.reduce((a, r) => a + efetivoUm(r), 0);
      out.push({
        ...base, itens, noite: noite || null, cochilos, soCochilo: !noite,
        minCochilos, minNoite: noite ? efetivoUm(noite) : 0,
        efetivoTotal: itens.reduce((a, r) => a + efetivoUm(r), 0),
        naCamaTotal: itens.reduce((a, r) => a + naCamaUm(r), 0),
      });
    }
    i = j;
  }
  return out;
}
/** Todos os dias registrados, em ordem. Recalcula só quando os dados mudam. */
export const dias = () => memo('dias', () => agruparDias(registros()));
/** Minutos de cochilo de um dia (0 se não teve). */
export const minCochilos = (d) => (d && d.itens ? d.minCochilos : ehCochilo(d) ? efetivoUm(d) : 0);
/** Dias que têm noite (para médias de horário de dormir/acordar). */
const comNoite = (lista) => lista.filter((r) => !r.soCochilo && !ehCochilo(r));
export const metaMin = () => Math.round(metas().metaHoras * 60);

export const SENSACOES = [
  { v: 1, rotulo: 'Muito cansado', curto: 'Exausto' },
  { v: 2, rotulo: 'Cansado', curto: 'Cansado' },
  { v: 3, rotulo: 'Normal', curto: 'Normal' },
  { v: 4, rotulo: 'Disposto', curto: 'Disposto' },
  { v: 5, rotulo: 'Muito disposto', curto: 'Ótimo' },
];
export const rotuloSensacao = (v) => (SENSACOES.find((s) => s.v === v) || {}).rotulo || 'Não informado';

/** Classificação em relação à meta. */
export function classificar(min, meta = metaMin()) {
  if (min === null || min === undefined) return 'sem';
  if (min < meta - 90) return 'muito-abaixo';
  if (min < meta) return 'abaixo';
  if (min <= meta + 60) return 'dentro';
  return 'acima';
}
export const ROTULO_CLASSE = { 'muito-abaixo': 'Muito abaixo da meta', abaixo: 'Abaixo da meta', dentro: 'Dentro da meta', acima: 'Acima da meta', sem: 'Sem registro' };

/* ---------- Períodos ---------- */
/** Registros entre duas datas. A lista está ordenada, então usa busca binária (rápido mesmo com 30 anos). */
function primeiroIndice(lista, iso) {
  let lo = 0, hi = lista.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (lista[mid].dataDormir < iso) lo = mid + 1; else hi = mid; }
  return lo;
}
export function noPeriodo(ini, fim) {
  const lista = dias();
  if (!lista.length || ini > fim) return [];
  return lista.slice(primeiroIndice(lista, ini), primeiroIndice(lista, D.somarDias(fim, 1)));
}
export function intervaloUltimos(dias, base = D.hojeISO()) { return { ini: D.naoAntesDaInauguracao(D.somarDias(base, -(dias - 1))), fim: base < D.INAUGURACAO ? D.INAUGURACAO : base }; }

/** Resumo de uma lista de registros. Sem registros → valores nulos (nada inventado). */
export function resumo(lista, meta = metaMin()) {
  const n = lista.length;
  if (!n) return { n: 0, total: null, media: null, mediaCama: null, melhor: null, pior: null, atingidas: 0, pct: null, mediaSensacao: null };
  let total = 0, cama = 0, melhor = lista[0], pior = lista[0], atingidas = 0, somaS = 0, nS = 0;
  for (const r of lista) {
    const e = efetivo(r); total += e; cama += naCama(r);
    if (e > efetivo(melhor)) melhor = r;
    if (e < efetivo(pior)) pior = r;
    if (e >= meta) atingidas++;
    if (r.sensacao) { somaS += r.sensacao; nS++; }
  }
  return {
    n, total, media: total / n, mediaCama: cama / n, melhor, pior, atingidas,
    pct: Math.round((atingidas / n) * 100), mediaSensacao: nS ? somaS / nS : null,
  };
}

/** Normaliza horário de dormir para não "quebrar" na meia-noite (ex.: 00:30 vira 24:30). */
export const normDormir = (hhmm) => { const m = D.lerHora(hhmm); return m < 12 * 60 ? m + 1440 : m; };

function desvio(vals) {
  const media = vals.reduce((a, b) => a + b, 0) / vals.length;
  return Math.sqrt(vals.reduce((a, v) => a + (v - media) ** 2, 0) / vals.length);
}

/** Regularidade 0–100 a partir do desvio-padrão dos horários de dormir e acordar. */
export function regularidade(todos) {
  const lista = comNoite(todos);
  if (lista.length < 3) return { score: null, desvioDormir: null, desvioAcordar: null, rotulo: 'Dados insuficientes' };
  const dd = desvio(lista.map((r) => normDormir(r.horaDormir)));
  const da = desvio(lista.map((r) => D.lerHora(r.horaAcordar)));
  const med = (dd + da) / 2;
  const score = Math.max(0, Math.min(100, Math.round(100 - (med / 90) * 100)));
  const rotulo = score >= 80 ? 'Muito regular' : score >= 60 ? 'Regular' : score >= 40 ? 'Pouco regular' : 'Irregular';
  return { score, desvioDormir: dd, desvioAcordar: da, rotulo };
}

export function mediaHorarios(todos) {
  const lista = comNoite(todos);
  if (!lista.length) return null;
  const d = lista.reduce((a, r) => a + normDormir(r.horaDormir), 0) / lista.length;
  const a = lista.reduce((s, r) => s + D.lerHora(r.horaAcordar), 0) / lista.length;
  return { dormir: D.paraHora(Math.round(d)), acordar: D.paraHora(Math.round(a)) };
}

/* ---------- Indicadores do dashboard ---------- */
export function indicadores() {
  return memo('indicadores', () => {
    const hoje = D.hojeISO();
    const meta = metaMin();
    const s7 = intervaloUltimos(7);
    const ant = { ini: D.somarDias(hoje, -13), fim: D.somarDias(hoje, -7) };
    const lista7 = noPeriodo(s7.ini, s7.fim);
    const listaAnt = noPeriodo(ant.ini, ant.fim);
    const r7 = resumo(lista7, meta), rAnt = resumo(listaAnt, meta);
    const todos = dias();
    const ultimo = todos.length ? todos[todos.length - 1] : null;
    const mes = totalMes(hoje);
    const evolucao = r7.media !== null && rAnt.media !== null ? r7.media - rAnt.media : null;
    const progresso = r7.n ? Math.min(100, Math.round(((r7.media) / meta) * 100)) : null;
    return {
      hoje, meta, ultimo, semana: r7, semanaAnterior: rAnt, lista7, evolucao, progresso,
      regularidade: regularidade(noPeriodo(D.somarDias(hoje, -13), hoje)),
      mes, sequencia: sequencia(meta),
    };
  });
}

/** Total do mês (usa o número real de dias do mês, inclusive fevereiro bissexto). */
export function totalMes(isoQualquer) {
  const x = D.lerData(isoQualquer);
  const ini = D.paraISO(x.a, x.m, 1), fim = D.paraISO(x.a, x.m, D.diasNoMes(x.m, x.a));
  const lista = noPeriodo(ini, fim);
  const r = resumo(lista);
  return { a: x.a, m: x.m, dias: D.diasNoMes(x.m, x.a), n: r.n, total: r.total, media: r.media, lista };
}

/** Sequência atual de noites consecutivas atingindo a meta (termina hoje ou ontem). */
export function sequencia(meta = metaMin()) {
  const mapa = new Map(dias().map((r) => [r.dataDormir, r]));
  let dia = D.hojeISO();
  if (!mapa.has(dia)) dia = D.somarDias(dia, -1);
  let n = 0;
  while (mapa.has(dia) && efetivo(mapa.get(dia)) >= meta) { n++; dia = D.somarDias(dia, -1); }
  let melhor = 0, atual = 0, anterior = null;
  for (const r of dias()) {
    const ok = efetivo(r) >= meta;
    if (ok && anterior && D.diferencaDias(anterior, r.dataDormir) === 1 && atual > 0) atual++;
    else atual = ok ? 1 : 0;
    if (!ok) atual = 0;
    anterior = r.dataDormir;
    melhor = Math.max(melhor, atual);
  }
  return { atual: n, melhor };
}

/* ---------- Agrupamento para gráficos (limita pontos) ---------- */
/* ---------- Agrupamento adaptável (dia → semana → mês → ano) ----------
   Funciona de uma semana até 30+ anos: cada registro é colocado no seu
   "balde" com busca binária (uma passada só), então não trava.
   Usa datas reais do calendário (nada de "todo mês tem 30 dias"). */
export const MODOS_AGRUPAR = ['dia', 'semana', 'mes', 'ano'];
export function escolherModo(ini, fim) {
  const dias = D.diferencaDias(ini, fim) + 1;
  if (dias <= 31) return 'dia';
  if (dias <= 200) return 'semana';
  if (dias <= 366 * 8) return 'mes';
  return 'ano';
}
function montarBaldes(ini, fim, modo) {
  const baldes = [];
  const variosAnos = ini.slice(0, 4) !== fim.slice(0, 4); // rótulos ganham o ano quando o período cruza anos
  let cur = ini, guarda = 0;
  while (cur <= fim && guarda++ < 20000) {
    const x = D.lerData(cur);
    let bFim, rotulo;
    if (modo === 'dia') { bFim = cur; rotulo = D.fmtDataCurta(cur) + (variosAnos ? '/' + String(x.a).slice(2) : ''); }
    else if (modo === 'semana') { bFim = D.somarDias(cur, 6); rotulo = D.fmtDataCurta(cur) + (variosAnos ? '/' + String(x.a).slice(2) : ''); }
    else if (modo === 'mes') { bFim = D.fimMes(cur); rotulo = `${D.MESES_CURTOS[x.m - 1]}/${String(x.a).slice(2)}`; }
    else { bFim = D.paraISO(x.a, 12, 31); rotulo = String(x.a); }
    if (bFim > fim) bFim = fim;
    baldes.push({ ini: cur, fim: bFim, rotulo, itens: [] });
    cur = D.somarDias(bFim, 1);
  }
  const lista = noPeriodo(ini, fim);
  if (baldes.length) {
    lista.forEach((r) => {
      let lo = 0, hi = baldes.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (baldes[mid].ini <= r.dataDormir) lo = mid; else hi = mid - 1; }
      baldes[lo].itens.push(r);
    });
  }
  baldes.forEach((b) => {
    const rs = resumo(b.itens);
    const h = mediaHorarios(b.itens);
    const coch = b.itens.reduce((a, r) => a + minCochilos(r), 0);
    Object.assign(b, { n: b.itens.length, mediaCochilo: b.itens.length ? coch / b.itens.length : null, temCochilo: coch > 0, media: rs.media, total: rs.total, dormir: h && h.dormir, acordar: h && h.acordar, sensacao: rs.mediaSensacao });
  });
  return { baldes, lista };
}
export function agrupar(ini, fim, modo = escolherModo(ini, fim)) {
  if (!MODOS_AGRUPAR.includes(modo)) modo = escolherModo(ini, fim);
  return memo(`agrupar:${ini}:${fim}:${modo}`, () => ({ modo, ...montarBaldes(ini, fim, modo) }));
}

/** Evolução da média: por semana; em períodos longos por mês e, acima de 8 anos, por ano. */
export function semanas(ini, fim) {
  return memo(`semanas:${ini}:${fim}`, () => {
    const dias = D.diferencaDias(ini, fim) + 1;
    const modo = dias <= 400 ? 'semana' : dias <= 366 * 8 ? 'mes' : 'ano';
    const out = montarBaldes(ini, fim, modo).baldes.map((b) => ({ ini: b.ini, fim: b.fim, rotulo: b.rotulo, media: b.media, n: b.n }));
    out.modo = modo;
    return out;
  });
}

export function distribuicao(lista, meta = metaMin()) {
  const c = { 'muito-abaixo': 0, abaixo: 0, dentro: 0, acima: 0 };
  lista.forEach((r) => { c[classificar(efetivo(r), meta)]++; });
  return c;
}

/** Cochilos de uma lista de dias: quantos, total e média por cochilo (minutos). */
export function resumoCochilos(lista) {
  let n = 0, total = 0, diasCom = 0;
  for (const d of lista) {
    const cs = d.itens ? d.cochilos : ehCochilo(d) ? [d] : [];
    if (!cs.length) continue;
    diasCom++; n += cs.length;
    total += cs.reduce((a, r) => a + efetivoUm(r), 0);
  }
  return { n, total, diasCom, media: n ? total / n : null };
}

export function contagemSensacao(lista) {
  const c = [0, 0, 0, 0, 0]; let semInfo = 0;
  lista.forEach((r) => { if (r.sensacao) c[r.sensacao - 1]++; else semInfo++; });
  return { c, semInfo };
}

/** Médias mensais dos últimos N meses (evolução histórica). */
export function historicoMensal(meses = 12) {
  return memo('hist:' + meses, () => {
    const hoje = D.hojeISO();
    const out = [];
    for (let i = meses - 1; i >= 0; i--) {
      const ini = D.inicioMes(D.somarMeses(D.inicioMes(hoje), -i));
      const x = D.lerData(ini);
      const t = totalMes(ini);
      out.push({ rotulo: `${D.MESES_CURTOS[x.m - 1]}/${String(x.a).slice(2)}`, media: t.media, n: t.n });
    }
    return out;
  });
}

/* ---------- Planejador e Calculadora de Intervalo ---------- */
/**
 * Calculadora de Intervalo de Sono.
 * @param {object} p { data, hora, modo: 'duracao'|'horario', horas, minutos, horaAcordar, latencia }
 */
export function calcularIntervalo(p) {
  const meta = metaMin();
  const lat = p.latencia === '' || p.latencia === null || p.latencia === undefined ? metas().latencia : Number(p.latencia);
  if (!D.dataValida(p.data) || !D.horaValida(p.hora)) return { ok: false, erro: 'Informe um horário de dormir válido.' };
  if (!(lat >= 0 && lat <= 180)) return { ok: false, erro: 'O tempo para pegar no sono deve ficar entre 0 e 180 minutos.' };
  let intervalo;
  if (p.modo === 'horario') {
    if (!D.horaValida(p.horaAcordar)) return { ok: false, erro: 'Informe um horário de acordar válido.' };
    intervalo = D.lerHora(p.horaAcordar) - D.lerHora(p.hora);
    if (intervalo <= 0) intervalo += 1440; // passa da meia-noite
  } else {
    const h = Number(p.horas || 0), m = Number(p.minutos || 0);
    if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || m < 0 || m > 59) return { ok: false, erro: 'Use horas e minutos válidos (minutos de 0 a 59).' };
    intervalo = Math.round(h * 60 + m);
  }
  if (intervalo <= 0) return { ok: false, erro: 'O tempo até acordar precisa ser maior que zero.' };
  if (intervalo > 16 * 60) return { ok: false, erro: 'Use um intervalo de até 16 horas.' };
  const acordar = D.somarMinutos(p.data, p.hora, intervalo);
  const sono = Math.max(0, intervalo - lat);
  const diff = sono - meta;
  const pct = Math.round((sono / meta) * 100);
  let dormirIdeal = null;
  if (diff < 0) dormirIdeal = D.somarMinutos(acordar.data, acordar.hora, -(meta + lat));
  return { ok: true, intervalo, latencia: lat, sono, meta, diff, pct, acordar, dormirIdeal, data: p.data, hora: p.hora };
}

/** Modo 1: quero acordar às X → horários sugeridos para deitar. */
export function sugerirDormir(dataAcordar, horaAcordar, duracoes, lat) {
  return duracoes.map((min) => ({ duracao: min, deitar: D.somarMinutos(dataAcordar, horaAcordar, -(min + lat)) }));
}
/** Modo 2: se eu dormir às X → horários para acordar. */
export function sugerirAcordar(dataDormir, horaDormir, duracoes, lat) {
  return duracoes.map((min) => ({ duracao: min, acordar: D.somarMinutos(dataDormir, horaDormir, min + lat) }));
}
