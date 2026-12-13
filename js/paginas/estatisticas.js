/* Estatísticas e gráficos com filtros de período. */
import * as D from '../datas.js';
import * as C from '../calculos.js';
import { registros, metricasOcultas, salvarMetricasOcultas } from '../armazenamento.js';
import { METRICAS, alternarMetrica } from '../metricas.js';

const ICONES_METRICA = { media: 'lua', total: 'zzz', melhor: 'estrela', curta: 'menos', meta: 'metas', regularidade: 'relogio', evolucao: 'subir', cochilos: 'zzz' };
import { icone } from '../icones.js';
import { $, $$, debounce, botaoAjuda, contar, aviso } from '../ui.js';
import { graficoSobDemanda, cores, corClasse, htmlVazio, gradienteArea, hexAlpha } from '../graficos.js';

const FILTROS = [
  { id: '7', rot: '7 dias' }, { id: '30', rot: '30 dias' }, { id: '90', rot: '90 dias' },
  { id: '6m', rot: '6 meses' }, { id: '1a', rot: '1 ano' }, { id: '5a', rot: '5 anos' }, { id: '10a', rot: '10 anos' },
  { id: 'tudo', rot: 'Tudo' }, { id: 'pers', rot: 'Personalizado' },
];
const MODOS = [{ id: 'auto', rot: 'Automático' }, { id: 'dia', rot: 'Por dia' }, { id: 'semana', rot: 'Por semana' }, { id: 'mes', rot: 'Por mês' }, { id: 'ano', rot: 'Por ano' }];
const MAX_BALDES = 400; // teto absoluto de barras/pontos por gráfico (evita travar)
/** Quantas barras cabem com legibilidade na largura atual (~7px por barra, mínimo 24). */
function maxBaldes() {
  const g = document.getElementById('g1');
  const larg = g ? g.clientWidth : window.innerWidth;
  return Math.max(24, Math.min(MAX_BALDES, Math.floor((larg || 360) / 7)));
}
const TXT_MODO = { dia: 'Uma barra por dia (noite + cochilos)', semana: 'Média por semana', mes: 'Média por mês', ano: 'Média por ano' };
let filtro = '30';
let pers = null;
let modoEsc = 'auto';
let desloc = 0;          // quantos períodos para trás (navegação ‹ ›)
let pilhaZoom = [];      // estados anteriores ao ampliar uma barra

/** Modo escolhido pela pessoa, ou automático; sobe de nível se geraria barras demais. */
function modo(ini, fim) {
  const dias = D.diferencaDias(ini, fim) + 1;
  const ordem = C.MODOS_AGRUPAR;
  const est = { dia: dias, semana: dias / 7, mes: dias / 30.4, ano: dias / 365 };
  let m = modoEsc === 'auto' ? C.escolherModo(ini, fim) : modoEsc;
  const lim = maxBaldes();
  while (est[m] > lim && m !== 'ano') m = ordem[ordem.indexOf(m) + 1];
  return m;
}

function intervalo() {
  const r0 = intervaloBruto();
  return { ini: D.naoAntesDaInauguracao(r0.ini), fim: r0.fim < D.INAUGURACAO ? D.INAUGURACAO : r0.fim };
}
const MESES_FILTRO = { '6m': 6, '1a': 12, '5a': 60, '10a': 120 };
const navegavel = () => filtro !== 'tudo' && filtro !== 'pers';
function intervaloBruto() {
  const hojeReal = D.hojeISO();
  if (MESES_FILTRO[filtro]) {
    const n = MESES_FILTRO[filtro];
    const fim = D.somarMeses(hojeReal, -n * desloc);
    return { ini: D.somarDias(D.somarMeses(fim, -n), 1), fim };
  }
  const hoje = D.somarDias(hojeReal, -(+filtro || 30) * desloc);
  if (filtro === 'tudo') {
    const r = registros();
    return r.length ? { ini: r[0].dataDormir, fim: r[r.length - 1].dataDormir > hoje ? r[r.length - 1].dataDormir : hoje } : C.intervaloUltimos(7);
  }
  if (filtro === 'pers' && pers) return pers;
  return C.intervaloUltimos(+filtro || 30, hoje);
}
const hrs = (min) => (min === null || min === undefined ? null : +(min / 60).toFixed(2));
const fmtH = (v) => { const h = Math.floor(v), m = Math.round((v - h) * 60); return `${String(h % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };

let ro = null;
export function desmontar() { if (ro) { ro.disconnect(); ro = null; } }

export function montar(el) {
  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><div class="cab-titulo"><h1>Estatísticas</h1>${botaoAjuda('estatisticas')}</div>
    <p class="sub">Gráficos que se ajustam ao período: de uma semana até 30 anos de noites, sem travar.</p></div>
  </div>
  <div class="filtros-est entra">
    <div class="segmentos" role="group" aria-label="Período">${FILTROS.map((f) => `<button type="button" data-f="${f.id}" aria-pressed="${f.id === filtro}">${f.rot}</button>`).join('')}</div>
    <div class="pers" id="pers" ${filtro === 'pers' ? '' : 'hidden'}>
      <div class="campo"><label for="p-ini">De</label><input type="date" id="p-ini" min="${D.INAUGURACAO}"></div>
      <div class="campo"><label for="p-fim">Até</label><input type="date" id="p-fim" min="${D.INAUGURACAO}"></div>
      <button class="btn btn-sec" id="p-ok">Aplicar</button>
    </div>
    <div class="filtros-linha">
      <div class="campo campo-peq"><label for="e-modo">Agrupar</label><select id="e-modo">${MODOS.map((m) => `<option value="${m.id}" ${m.id === modoEsc ? 'selected' : ''}>${m.rot}</option>`).join('')}</select></div>
    </div>
    <div class="periodo-nav">
      <button type="button" class="btn-icone" id="p-ant" aria-label="Período anterior" title="Período anterior">${icone('esq')}</button>
      <p class="periodo-txt" id="periodo-txt" aria-live="polite"></p>
      <button type="button" class="btn-icone" id="p-prox" aria-label="Próximo período" title="Próximo período">${icone('dir')}</button>
    </div>
    <div class="zoom-barra" id="zoom-barra" hidden><span id="zoom-txt"></span><button type="button" class="btn btn-sec btn-peq" id="zoom-voltar">${icone('esq')} Voltar ao período anterior</button></div>
  </div>
  <div class="metricas-cab entra">
    <div class="metricas-tit"><h2>Resumo do período</h2><span class="mini" id="m-cont" aria-live="polite"></span></div>
    <button type="button" class="btn btn-sec btn-peq" id="m-config" aria-expanded="false" aria-controls="m-painel">${icone('ajustes')} Personalizar</button>
  </div>
  <div class="metricas-painel card" id="m-painel" hidden>
    <div class="mpn-cab">
      <div><h3>Métricas exibidas</h3><p class="mini">Ative ou desative cada cartão. A escolha fica salva na sua conta.</p></div>
      <button type="button" class="btn btn-fantasma btn-peq" id="m-todas">Mostrar todas</button>
    </div>
    <ul class="metricas-lista" aria-label="Métricas exibidas">${METRICAS.map((m) => `<li><button type="button" role="switch" class="m-item" data-metrica="${m.id}" aria-checked="true"><span class="m-ic" aria-hidden="true">${icone(ICONES_METRICA[m.id])}</span><span class="m-rot">${m.rotulo}</span><span class="m-switch" aria-hidden="true"></span></button></li>`).join('')}</ul>
  </div>
  <section class="grade grade-resumo" id="resumo"></section>
  <section class="grade grade-graf">
    <article class="card entra span-2"><div class="card-cab"><h2>${icone('estatisticas')} Horas dormidas</h2><span class="mini" id="modo-txt"></span></div><div class="grafico-caixa alto" id="g1"></div><p class="grafico-dica" id="g1-dica" hidden>Toque ou clique numa barra para ampliar aquele período.</p></article>
    <article class="card entra"><div class="card-cab"><h2>${icone('subir')} <span id="g2-tit">Evolução semanal</span></h2></div><div class="grafico-caixa" id="g2"></div></article>
    <article class="card entra"><div class="card-cab"><h2>${icone('relogio')} Regularidade dos horários</h2></div><div class="grafico-caixa" id="g3"></div></article>
    <article class="card entra"><div class="card-cab"><h2>${icone('coracao')} Qualidade percebida</h2></div><div class="grafico-caixa" id="g4"></div></article>
    <article class="card entra"><div class="card-cab"><h2>${icone('metas')} Distribuição em relação à meta</h2></div><div class="grafico-caixa" id="g5"></div></article>
  </section>`;

  const ctrls = {};
  const gerar = {
    g1() {
      const { ini, fim } = intervalo();
      const ag = C.agrupar(ini, fim, modo(ini, fim));
      if (!ag.lista.length) return { vazio: htmlVazio('Sem registros neste período. Gráfico vazio significa que não há noites registradas entre essas datas.') };
      const c = cores(), meta = C.metaMin();
      // Com cochilos no período, a barra vira duas partes empilhadas: noite + cochilos (somam o sono do dia).
      const temCochilo = ag.baldes.some((b) => b.temCochilo);
      const coch = ag.baldes.map((b) => (b.media === null ? null : b.mediaCochilo || 0));
      const vals = ag.baldes.map((b, i) => hrs(b.media === null ? null : temCochilo ? b.media - coch[i] : b.media));
      const sets = [
        { type: 'bar', label: temCochilo ? 'Noite' : ag.modo === 'dia' ? 'Horas dormidas' : 'Média do período', data: vals, stack: 'sono', backgroundColor: ag.baldes.map((b) => hexAlpha(corClasse(C.classificar(b.media, meta)) || c.grade, 0.85)), borderRadius: 6, maxBarThickness: 34, order: 2 },
        { type: 'line', label: 'Meta', data: ag.baldes.map(() => hrs(meta)), stack: 'meta', borderColor: c.roxo2, borderDash: [6, 5], borderWidth: 2, pointRadius: 0, order: 1 },
      ];
      if (temCochilo) sets.splice(1, 0, { type: 'bar', label: 'Cochilos', data: coch.map(hrs), stack: 'sono', backgroundColor: hexAlpha(c.ciano, 0.9), borderRadius: 6, maxBarThickness: 34, order: 2 });
      const iMeta = sets.findIndex((x) => x.label === 'Meta');
      return {
        tipo: 'bar', pontos: ag.baldes.length,
        dados: {
          labels: ag.baldes.map((b) => b.rotulo),
          datasets: sets,
        },
        opcoes: {
          plugins: { legend: { display: false }, tooltip: { callbacks: {
            title: (it) => { const b = ag.baldes[it[0].dataIndex]; return b.ini === b.fim ? D.fmtDataLonga(b.ini) : `${D.fmtData(b.ini)} a ${D.fmtData(b.fim)}`; },
            label: (ctx) => { if (ctx.datasetIndex === iMeta) return `Meta: ${D.fmtDur(meta)}`; const b = ag.baldes[ctx.dataIndex]; if (b.media === null) return 'Sem registro'; if (temCochilo && ctx.dataset.label === 'Cochilos') return b.mediaCochilo ? `Cochilos: ${D.fmtDur(b.mediaCochilo)}${ag.modo !== 'dia' ? ' por dia' : ''}` : null; if (temCochilo) return `Noite: ${D.fmtDur(b.media - (b.mediaCochilo || 0))} · total ${D.fmtDur(b.media)}${ag.modo !== 'dia' ? ` (${b.n} ${b.n === 1 ? 'dia' : 'dias'})` : ''} · ${C.ROTULO_CLASSE[C.classificar(b.media, meta)]}`; return `${ag.modo === 'dia' ? 'Dormiu' : 'Média'}: ${D.fmtDur(b.media)}${ag.modo !== 'dia' ? ` (${b.n} ${b.n === 1 ? 'noite' : 'noites'})` : ''} · ${C.ROTULO_CLASSE[C.classificar(b.media, meta)]}`; },
          } } },
          scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, suggestedMax: 10, ticks: { callback: (v) => v + 'h' } } },
          onClick: (ev, els) => { if (!els.length || ag.modo === 'dia') return; const b = ag.baldes[els[0].index]; if (b && b.n) ampliar(b); },
          onHover: (ev, els) => { const t = ev.native && ev.native.target; if (t) t.style.cursor = els.length && ag.modo !== 'dia' ? 'zoom-in' : 'default'; },
        },
        fallback: temCochilo
          ? { colunas: ['Período', 'Horas', 'Cochilos'], linhas: ag.baldes.map((b) => [b.rotulo, b.media === null ? '—' : D.fmtDur(b.media), b.mediaCochilo ? D.fmtDur(b.mediaCochilo) : '—']) }
          : { colunas: ['Período', 'Horas'], linhas: ag.baldes.map((b) => [b.rotulo, b.media === null ? '—' : D.fmtDur(b.media)]) },
      };
    },
    g2() {
      const { ini, fim } = intervalo();
      const sem = C.semanas(ini, fim);
      if (!sem.some((s) => s.media !== null)) return { vazio: htmlVazio('Sem registros neste período.') };
      const c = cores();
      return {
        tipo: 'line', pontos: sem.length,
        dados: { labels: sem.map((s) => s.rotulo), datasets: [
          { label: 'Média da semana', data: sem.map((s) => hrs(s.media)), borderColor: c.azul, backgroundColor: gradienteArea(c.azul, 0.35), fill: true, tension: 0.4, spanGaps: true, pointRadius: sem.length > 30 ? 0 : 4, pointBackgroundColor: c.azul, borderWidth: 2.5 },
          { label: 'Meta', data: sem.map(() => hrs(C.metaMin())), borderColor: c.roxo2, borderDash: [6, 5], borderWidth: 1.5, pointRadius: 0 },
        ] },
        opcoes: { plugins: { legend: { display: false }, tooltip: { callbacks: { title: (it) => { const s = sem[it[0].dataIndex]; return sem.modo === 'semana' ? `Semana de ${D.fmtData(s.ini)}` : sem.modo === 'mes' ? `Mês de ${s.rotulo}` : `Ano de ${s.rotulo}`; }, label: (ctx) => ctx.datasetIndex ? `Meta: ${D.fmtDur(C.metaMin())}` : sem[ctx.dataIndex].media === null ? 'Sem registros' : `Média: ${D.fmtDur(sem[ctx.dataIndex].media)} (${sem[ctx.dataIndex].n} ${sem[ctx.dataIndex].n === 1 ? 'noite' : 'noites'})` } } }, scales: { y: { suggestedMin: 4, suggestedMax: 10, ticks: { callback: (v) => v + 'h' } } } },
        fallback: { colunas: ['Semana', 'Média'], linhas: sem.map((s) => [s.rotulo, s.media === null ? '—' : D.fmtDur(s.media)]) },
      };
    },
    g3() {
      const { ini, fim } = intervalo();
      const ag = C.agrupar(ini, fim, modo(ini, fim));
      if (!ag.lista.length) return { vazio: htmlVazio('Sem registros neste período.') };
      const c = cores();
      const dorm = ag.baldes.map((b) => (b.dormir ? C.normDormir(b.dormir) / 60 : null));
      const acor = ag.baldes.map((b) => (b.acordar ? D.lerHora(b.acordar) / 60 + 24 : null));
      return {
        tipo: 'line', pontos: ag.baldes.length,
        dados: { labels: ag.baldes.map((b) => b.rotulo), datasets: [
          { label: 'Deitou', data: dorm, borderColor: c.roxo2, backgroundColor: c.roxo2, spanGaps: true, tension: 0.3, pointRadius: ag.baldes.length > 40 ? 0 : 3, borderWidth: 2 },
          { label: 'Acordou', data: acor, borderColor: c.ciano, backgroundColor: c.ciano, spanGaps: true, tension: 0.3, pointRadius: ag.baldes.length > 40 ? 0 : 3, borderWidth: 2 },
        ] },
        opcoes: {
          plugins: { tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${ctx.raw === null ? '—' : fmtH(ctx.raw)}` } } },
          scales: { y: { reverse: true, ticks: { callback: (v) => fmtH(v), stepSize: 2 } } },
        },
        fallback: { colunas: ['Período', 'Deitou', 'Acordou'], linhas: ag.baldes.map((b) => [b.rotulo, b.dormir || '—', b.acordar || '—']) },
      };
    },
    g4() {
      const { ini, fim } = intervalo();
      const lista = C.noPeriodo(ini, fim);
      const { c: cont, semInfo } = C.contagemSensacao(lista);
      if (!cont.some(Boolean)) return { vazio: htmlVazio(lista.length ? `Nenhuma sensação informada nas ${lista.length} noites deste período.` : 'Sem registros neste período.') };
      const c = cores();
      const paleta = [c.vermelho, c.amarelo, hexAlpha(c.azul, 0.8), c.roxo2, c.verde];
      return {
        tipo: 'doughnut', pontos: 5,
        dados: { labels: C.SENSACOES.map((s) => s.rotulo), datasets: [{ data: cont, backgroundColor: paleta, borderColor: c.card, borderWidth: 3, hoverOffset: 6 }] },
        opcoes: { cutout: '64%', interaction: { mode: 'nearest', intersect: true }, plugins: { legend: { position: ($('#g4', el).clientWidth || 0) < 420 ? 'bottom' : 'right' }, tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${ctx.raw} ${ctx.raw === 1 ? 'noite' : 'noites'}` }, }, subtitle: { display: !!semInfo, text: `${semInfo} sem informação`, color: c.texto, position: 'bottom' } }, scales: { x: { display: false }, y: { display: false } } },
        fallback: { colunas: ['Sensação', 'Noites'], linhas: C.SENSACOES.map((s, i) => [s.rotulo, cont[i]]) },
      };
    },
    g5() {
      const { ini, fim } = intervalo();
      const lista = C.noPeriodo(ini, fim);
      if (!lista.length) return { vazio: htmlVazio('Sem registros neste período.') };
      const d = C.distribuicao(lista);
      const c = cores();
      const chaves = ['muito-abaixo', 'abaixo', 'dentro', 'acima'];
      return {
        tipo: 'bar', categorias: true, registros: lista.length, pontos: 4,
        dados: { labels: ['Muito abaixo', 'Abaixo', 'Dentro', 'Acima'], datasets: [{ label: 'Noites', data: chaves.map((k) => d[k]), backgroundColor: chaves.map((k) => hexAlpha(corClasse(k), 0.85)), borderRadius: 8, maxBarThickness: 56 }] },
        opcoes: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => `${ctx.raw} ${ctx.raw === 1 ? 'noite' : 'noites'} (${Math.round((ctx.raw / lista.length) * 100)}%)` } } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } },
        fallback: { colunas: ['Faixa', 'Noites'], linhas: chaves.map((k) => [C.ROTULO_CLASSE[k], d[k]]) },
      };
    },
  };

  function resumoHTML() {
    const { ini, fim } = intervalo();
    const lista = C.noPeriodo(ini, fim);
    const r = C.resumo(lista);
    const reg = C.regularidade(lista);
    const dias = D.diferencaDias(ini, fim) + 1;
    // comparação com o período anterior de mesmo tamanho (datas reais)
    const antIni = D.somarDias(ini, -dias), antFim = D.somarDias(ini, -1);
    const rAnt = C.resumo(C.noPeriodo(antIni, antFim));
    const ev = r.media !== null && rAnt.media !== null ? r.media - rAnt.media : null;
    const rcP = C.resumoCochilos(lista);
    $('#periodo-txt', el).textContent = `${D.fmtData(ini)} a ${D.fmtData(fim)} · ${dias} ${dias === 1 ? "dia" : "dias"} · ${r.n} ${r.n === 1 ? 'dia registrado' : 'dias registrados'}${rcP.n ? ` · ${rcP.n} ${rcP.n === 1 ? 'cochilo' : 'cochilos'}` : ''}`;
    $('#modo-txt', el).textContent = TXT_MODO[modo(ini, fim)];
    $('#g1-dica', el).hidden = modo(ini, fim) === 'dia' || !r.n;
    $('#p-ant', el).disabled = !navegavel() || ini <= D.INAUGURACAO;
    $('#p-prox', el).disabled = !navegavel() || desloc === 0;
    $('.periodo-nav', el).classList.toggle('sem-nav', !navegavel());
    $('#zoom-barra', el).hidden = !pilhaZoom.length;
    if (pilhaZoom.length) $('#zoom-txt', el).textContent = `Ampliado: ${D.fmtData(ini)} a ${D.fmtData(fim)}`;
    $('#g2-tit', el).textContent = { semana: 'Evolução semanal', mes: 'Evolução mensal', ano: 'Evolução anual' }[C.semanas(ini, fim).modo];
    const tile = (id, ic, t, v, d) => `<div class="tile entra" data-metrica="${id}"><div class="tile-cab"><span class="tile-ic">${icone(ic)}</span>${t}</div><div class="tile-valor">${v}</div><div class="tile-desc">${d}</div></div>`;
    if (!r.n) return `<div class="card span-all">${htmlVazio('Sem registros neste período. Escolha outro filtro ou registre noites.')}</div>`;
    const ocultas = new Set(metricasOcultas());
    if (ocultas.size === METRICAS.length) return '<p class="mini metricas-todas-ocultas span-all">Todas as métricas estão ocultas. Use "Personalizar" para exibi-las de novo.</p>';
    const tiles = {
      media: () => tile('media', 'lua', 'Média diária', D.fmtDur(r.media, true), `Na cama: ${D.fmtDur(r.mediaCama, true)}`),
      total: () => tile('total', 'zzz', 'Total no período', D.fmtDur(r.total, true), `${r.n} ${r.n === 1 ? 'noite registrada' : 'noites registradas'}`),
      melhor: () => tile('melhor', 'estrela', 'Melhor noite', D.fmtDur(C.efetivo(r.melhor), true), D.fmtData(r.melhor.dataDormir)),
      curta: () => tile('curta', 'menos', 'Noite mais curta', D.fmtDur(C.efetivo(r.pior), true), D.fmtData(r.pior.dataDormir)),
      meta: () => tile('meta', 'metas', 'Meta atingida', `<span class="conta" data-n="${r.pct}">${r.pct}</span><small>%</small>`, `${r.atingidas} de ${r.n} ${r.n === 1 ? 'noite' : 'noites'}`),
      regularidade: () => tile('regularidade', 'relogio', 'Regularidade', reg.score !== null ? `${reg.score}<small>/100</small>` : '—', reg.rotulo),
      cochilos: () => { const rc = C.resumoCochilos(lista); return tile('cochilos', 'zzz', 'Cochilos', rc.n ? D.fmtDur(rc.total, true) : '—', rc.n ? `${rc.n} ${rc.n === 1 ? 'cochilo' : 'cochilos'} · média de ${D.fmtDur(rc.media, true)}` : 'Nenhum cochilo no período'); },
      evolucao: () => tile('evolucao', ev !== null && ev < 0 ? 'descer' : 'subir', 'Evolução', ev === null ? '—' : (Math.round(ev) === 0 ? 'Igual' : (ev > 0 ? '+' : '−') + D.fmtDur(Math.abs(ev), true)), ev === null ? 'Sem dados no período anterior' : 'vs. período anterior equivalente'),
    };
    return METRICAS.filter((m) => !ocultas.has(m.id)).map((m) => tiles[m.id]()).join('');
  }

  function atualizarResumo() {
    $('#resumo', el).innerHTML = resumoHTML();
    $$('.conta', el).forEach((x) => contar(x, +x.dataset.n));
    const ocultas = new Set(metricasOcultas());
    $$('#m-painel [data-metrica]', el).forEach((b) => b.setAttribute('aria-checked', String(!ocultas.has(b.dataset.metrica))));
    const vis = METRICAS.length - ocultas.size;
    $('#m-cont', el).textContent = vis === METRICAS.length ? 'Todas as métricas visíveis' : `${vis} de ${METRICAS.length} métricas visíveis`;
    $('#m-todas', el).disabled = ocultas.size === 0;
  }
  function atualizar(primeira) {
    atualizarResumo();
    Object.keys(gerar).forEach((k) => {
      if (primeira || !ctrls[k]) ctrls[k] = graficoSobDemanda($('#' + k, el), gerar[k]);
      else if (ctrls[k].chart) ctrls[k].atualizar(gerar[k]);
      else { ctrls[k].destruir(); ctrls[k] = graficoSobDemanda($('#' + k, el), gerar[k]); }
    });
  }
  const atualizarDeb = debounce(() => atualizar(false), 180);

  /* Zoom: ampliar uma barra (ano → meses, mês → dias...) sem recarregar dados. */
  function ampliar(b) {
    pilhaZoom.push({ filtro, pers, desloc, modoEsc });
    filtro = 'pers'; pers = { ini: b.ini, fim: b.fim }; modoEsc = 'auto';
    sincronizarControles(); atualizarDeb();
  }
  function sincronizarControles() {
    $$('.segmentos [data-f]', el).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.f === filtro)));
    $('#pers', el).hidden = filtro !== 'pers';
    if (filtro === 'pers' && pers) { $('#p-ini', el).value = pers.ini; $('#p-fim', el).value = pers.fim; }
    $('#e-modo', el).value = modoEsc;
  }
  /* Mostrar ou ocultar cartões de métricas (preferência salva na conta, tabela ajustes). */
  $('#m-config', el).addEventListener('click', (e) => {
    const p = $('#m-painel', el); p.hidden = !p.hidden;
    e.currentTarget.setAttribute('aria-expanded', String(!p.hidden));
  });
  $('#m-painel', el).addEventListener('click', (e) => {
    const b = e.target.closest('[data-metrica]'); if (!b) return;
    salvarMetricasOcultas(alternarMetrica(metricasOcultas(), b.dataset.metrica));
    atualizarResumo();
  });
  $('#m-todas', el).addEventListener('click', () => { salvarMetricasOcultas([]); atualizarResumo(); });
  $('#zoom-voltar', el).addEventListener('click', () => {
    const a = pilhaZoom.pop(); if (!a) return;
    ({ filtro, pers, desloc, modoEsc } = a);
    sincronizarControles(); atualizarDeb();
  });
  $('#p-ant', el).addEventListener('click', () => { desloc++; atualizarDeb(); });
  $('#p-prox', el).addEventListener('click', () => { if (desloc > 0) { desloc--; atualizarDeb(); } });

  /* Largura mudou (girar o celular, redimensionar janela): ajusta a densidade só se o agrupamento mudar. */
  let modoAtual = null;
  ro = new ResizeObserver(debounce(() => {
    const { ini, fim } = intervalo(); const m = modo(ini, fim);
    if (modoAtual && m !== modoAtual) atualizar(false);
    modoAtual = m;
  }, 250));
  ro.observe($('#g1', el));

  $('.segmentos', el).addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    filtro = b.dataset.f; desloc = 0; pilhaZoom = [];
    $$('.segmentos [data-f]', el).forEach((x) => x.setAttribute('aria-pressed', x === b));
    $('#pers', el).hidden = filtro !== 'pers';
    if (filtro === 'pers') {
      const it = pers || C.intervaloUltimos(30);
      $('#p-ini', el).value = it.ini; $('#p-fim', el).value = it.fim;
      if (!pers) { pers = it; }
    }
    atualizarDeb();
  });
  $('#p-ok', el).addEventListener('click', () => {
    const ini = $('#p-ini', el).value, fim = $('#p-fim', el).value;
    if (!D.dataValida(ini) || !D.dataValida(fim) || ini > fim) { aviso('Escolha um período válido (data inicial antes da final).', 'erro'); return; }
    if (D.diferencaDias(ini, fim) > 366 * 40) { aviso('Use um período de até 40 anos.', 'erro'); return; }
    pers = { ini, fim }; pilhaZoom = [];
    atualizarDeb();
  });

  $('#e-modo', el).addEventListener('change', (e) => {
    modoEsc = e.target.value;
    const { ini, fim } = intervalo();
    if (modoEsc !== 'auto' && modo(ini, fim) !== modoEsc) aviso(`Período longo demais para agrupar assim; mostrando ${TXT_MODO[modo(ini, fim)].toLowerCase()}.`, 'info', 2600);
    atualizarDeb();
  });

  atualizar(true);
}
