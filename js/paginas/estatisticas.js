/* Estatísticas e gráficos com filtros de período. */
import * as D from '../datas.js';
import * as C from '../calculos.js';
import { registros } from '../armazenamento.js';
import { icone } from '../icones.js';
import { $, $$, debounce, botaoAjuda, contar, aviso } from '../ui.js';
import { graficoSobDemanda, cores, corClasse, htmlVazio, gradienteArea, hexAlpha } from '../graficos.js';

const FILTROS = [
  { id: '7', rot: '7 dias' }, { id: '30', rot: '30 dias' }, { id: '90', rot: '90 dias' },
  { id: '6m', rot: '6 meses' }, { id: '1a', rot: '1 ano' }, { id: 'tudo', rot: 'Todo o período' }, { id: 'pers', rot: 'Personalizado' },
];
const MODOS = [{ id: 'auto', rot: 'Automático' }, { id: 'dia', rot: 'Por dia' }, { id: 'semana', rot: 'Por semana' }, { id: 'mes', rot: 'Por mês' }, { id: 'ano', rot: 'Por ano' }];
const MAX_BALDES = 400; // nunca desenha barras demais (evita travar)
const TXT_MODO = { dia: 'Uma barra por noite', semana: 'Média por semana', mes: 'Média por mês', ano: 'Média por ano' };
let filtro = '30';
let pers = null;
let modoEsc = 'auto';

/** Modo escolhido pela pessoa, ou automático; sobe de nível se geraria barras demais. */
function modo(ini, fim) {
  const dias = D.diferencaDias(ini, fim) + 1;
  const ordem = C.MODOS_AGRUPAR;
  const est = { dia: dias, semana: dias / 7, mes: dias / 30.4, ano: dias / 365 };
  let m = modoEsc === 'auto' ? C.escolherModo(ini, fim) : modoEsc;
  while (est[m] > MAX_BALDES && m !== 'ano') m = ordem[ordem.indexOf(m) + 1];
  return m;
}

function intervalo() {
  const r0 = intervaloBruto();
  return { ini: D.naoAntesDaInauguracao(r0.ini), fim: r0.fim < D.INAUGURACAO ? D.INAUGURACAO : r0.fim };
}
function intervaloBruto() {
  const hoje = D.hojeISO();
  if (filtro === '1a') return { ini: D.somarDias(D.somarMeses(hoje, -12), 1), fim: hoje };
  if (filtro === '6m') return { ini: D.somarDias(D.somarMeses(hoje, -6), 1), fim: hoje };
  if (filtro === 'tudo') {
    const r = registros();
    return r.length ? { ini: r[0].dataDormir, fim: r[r.length - 1].dataDormir > hoje ? r[r.length - 1].dataDormir : hoje } : C.intervaloUltimos(7);
  }
  if (filtro === 'pers' && pers) return pers;
  return C.intervaloUltimos(+filtro || 30);
}
const hrs = (min) => (min === null || min === undefined ? null : +(min / 60).toFixed(2));
const fmtH = (v) => { const h = Math.floor(v), m = Math.round((v - h) * 60); return `${String(h % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };

export function montar(el) {
  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><div class="cab-titulo"><h1>Estatísticas</h1>${botaoAjuda('estatisticas')}</div>
    <p class="sub">Gráficos que se ajustam ao período: de uma semana até 30 anos de noites, sem travar.</p></div>
  </div>
  <div class="filtros-est entra">
    <div class="segmentos" role="tablist" aria-label="Período">${FILTROS.map((f) => `<button role="tab" data-f="${f.id}" aria-selected="${f.id === filtro}">${f.rot}</button>`).join('')}</div>
    <div class="pers" id="pers" ${filtro === 'pers' ? '' : 'hidden'}>
      <div class="campo"><label for="p-ini">De</label><input type="date" id="p-ini" min="${D.INAUGURACAO}"></div>
      <div class="campo"><label for="p-fim">Até</label><input type="date" id="p-fim" min="${D.INAUGURACAO}"></div>
      <button class="btn btn-sec" id="p-ok">Aplicar</button>
    </div>
    <div class="filtros-linha">
      <div class="campo campo-peq"><label for="e-modo">Agrupar</label><select id="e-modo">${MODOS.map((m) => `<option value="${m.id}" ${m.id === modoEsc ? 'selected' : ''}>${m.rot}</option>`).join('')}</select></div>
    </div>
    <p class="mini" id="periodo-txt"></p>
  </div>
  <section class="grade grade-resumo" id="resumo"></section>
  <section class="grade grade-graf">
    <article class="card entra span-2"><div class="card-cab"><h2>${icone('estatisticas')} Horas dormidas</h2><span class="mini" id="modo-txt"></span></div><div class="grafico-caixa alto" id="g1"></div></article>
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
      const vals = ag.baldes.map((b) => hrs(b.media));
      return {
        tipo: 'bar', pontos: ag.baldes.length,
        dados: {
          labels: ag.baldes.map((b) => b.rotulo),
          datasets: [
            { type: 'bar', label: ag.modo === 'dia' ? 'Horas dormidas' : 'Média do período', data: vals, backgroundColor: ag.baldes.map((b) => hexAlpha(corClasse(C.classificar(b.media, meta)) || c.grade, 0.85)), borderRadius: 6, maxBarThickness: 34, order: 2 },
            { type: 'line', label: 'Meta', data: ag.baldes.map(() => hrs(meta)), borderColor: c.roxo2, borderDash: [6, 5], borderWidth: 2, pointRadius: 0, order: 1 },
          ],
        },
        opcoes: {
          plugins: { legend: { display: false }, tooltip: { callbacks: {
            title: (it) => { const b = ag.baldes[it[0].dataIndex]; return b.ini === b.fim ? D.fmtDataLonga(b.ini) : `${D.fmtData(b.ini)} a ${D.fmtData(b.fim)}`; },
            label: (ctx) => { if (ctx.datasetIndex === 1) return `Meta: ${D.fmtDur(meta)}`; const b = ag.baldes[ctx.dataIndex]; if (b.media === null) return 'Sem registro'; return `${ag.modo === 'dia' ? 'Dormiu' : 'Média'}: ${D.fmtDur(b.media)}${ag.modo !== 'dia' ? ` (${b.n} ${b.n === 1 ? 'noite' : 'noites'})` : ''} · ${C.ROTULO_CLASSE[C.classificar(b.media, meta)]}`; },
          } } },
          scales: { y: { beginAtZero: true, suggestedMax: 10, ticks: { callback: (v) => v + 'h' } } },
        },
        fallback: { colunas: ['Período', 'Horas'], linhas: ag.baldes.map((b) => [b.rotulo, b.media === null ? '—' : D.fmtDur(b.media)]) },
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
        opcoes: { cutout: '64%', interaction: { mode: 'nearest', intersect: true }, plugins: { legend: { position: 'right' }, tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${ctx.raw} ${ctx.raw === 1 ? 'noite' : 'noites'}` }, }, subtitle: { display: !!semInfo, text: `${semInfo} sem informação`, color: c.texto, position: 'bottom' } }, scales: { x: { display: false }, y: { display: false } } },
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
    $('#periodo-txt', el).textContent = `${D.fmtData(ini)} a ${D.fmtData(fim)} · ${dias} ${dias === 1 ? "dia" : "dias"} · ${r.n} ${r.n === 1 ? 'noite registrada' : 'noites registradas'}`;
    $('#modo-txt', el).textContent = TXT_MODO[modo(ini, fim)];
    $('#g2-tit', el).textContent = { semana: 'Evolução semanal', mes: 'Evolução mensal', ano: 'Evolução anual' }[C.semanas(ini, fim).modo];
    const tile = (ic, t, v, d) => `<div class="tile entra"><div class="tile-cab"><span class="tile-ic">${icone(ic)}</span>${t}</div><div class="tile-valor">${v}</div><div class="tile-desc">${d}</div></div>`;
    if (!r.n) return `<div class="card span-all">${htmlVazio('Sem registros neste período. Escolha outro filtro ou registre noites.')}</div>`;
    return [
      tile('lua', 'Média diária', D.fmtDur(r.media, true), `Na cama: ${D.fmtDur(r.mediaCama, true)}`),
      tile('zzz', 'Total no período', D.fmtDur(r.total, true), `${r.n} ${r.n === 1 ? 'noite registrada' : 'noites registradas'}`),
      tile('estrela', 'Melhor noite', D.fmtDur(C.efetivo(r.melhor), true), D.fmtData(r.melhor.dataDormir)),
      tile('menos', 'Noite mais curta', D.fmtDur(C.efetivo(r.pior), true), D.fmtData(r.pior.dataDormir)),
      tile('metas', 'Meta atingida', `<span class="conta" data-n="${r.pct}">${r.pct}</span><small>%</small>`, `${r.atingidas} de ${r.n} ${r.n === 1 ? 'noite' : 'noites'}`),
      tile('relogio', 'Regularidade', reg.score !== null ? `${reg.score}<small>/100</small>` : '—', reg.rotulo),
      tile(ev !== null && ev < 0 ? 'descer' : 'subir', 'Evolução', ev === null ? '—' : (ev >= 0 ? '+' : '−') + D.fmtDur(Math.abs(ev), true), ev === null ? 'Sem dados no período anterior' : 'vs. período anterior equivalente'),
    ].join('');
  }

  function atualizar(primeira) {
    $('#resumo', el).innerHTML = resumoHTML();
    $$('.conta', el).forEach((x) => contar(x, +x.dataset.n));
    Object.keys(gerar).forEach((k) => {
      if (primeira || !ctrls[k]) ctrls[k] = graficoSobDemanda($('#' + k, el), gerar[k]);
      else if (ctrls[k].chart) ctrls[k].atualizar(gerar[k]);
      else { ctrls[k].destruir(); ctrls[k] = graficoSobDemanda($('#' + k, el), gerar[k]); }
    });
  }
  const atualizarDeb = debounce(() => atualizar(false), 180);

  $('.segmentos', el).addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    filtro = b.dataset.f;
    $$('.segmentos [data-f]', el).forEach((x) => x.setAttribute('aria-selected', x === b));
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
    pers = { ini, fim };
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
