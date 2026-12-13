/* Dashboard principal */
import * as D from '../datas.js';
import * as C from '../calculos.js';
import { registros, prefs, metas, temDemonstracao } from '../armazenamento.js';
import { icone } from '../icones.js';
import { esc, anel, animarProgresso, contar, sparkline, $, $$, botaoAjuda, vazio } from '../ui.js';
import { cardRegistroRapido, noitePassadaRegistrada } from '../registroRapido.js';
import { graficoSobDemanda, cores, gradienteArea, corClasse, htmlVazio, hexAlpha } from '../graficos.js';
import { faixaNoiteHTML } from '../componentes/faixaNoite.js';
import { cochilosHTML } from '../componentes/diaSono.js';

function saudacao() {
  const h = D.agora().h;
  if (h >= 5 && h < 12) return { txt: 'Bom dia', ic: 'sol', frase: 'Que tal registrar como foi a sua noite?' };
  if (h >= 12 && h < 18) return { txt: 'Boa tarde', ic: 'sol', frase: 'Um bom sono começa com uma rotina tranquila à noite.' };
  return { txt: 'Boa noite', ic: 'lua', frase: 'Hora de desacelerar. Seu sono agradece.' };
}

/** Mensagens dinâmicas a partir dos dados reais. */
function mensagemDinamica(ind) {
  if (!registros().length) return 'Registre sua primeira noite para ver seus indicadores aqui.';
  if (ind.evolucao !== null && ind.evolucao > 5) return `Você dormiu ${D.fmtDur(ind.evolucao)} a mais por noite do que na semana passada. Continue assim!`;
  if (ind.evolucao !== null && ind.evolucao < -5) return `Você dormiu ${D.fmtDur(-ind.evolucao)} a menos por noite do que na semana passada.`;
  if (ind.sequencia.atual >= 2) return `${ind.sequencia.atual} noites seguidas atingindo a meta. Ótimo ritmo!`;
  if (ind.semana.n && ind.semana.media >= ind.meta) return 'Sua média da semana está dentro da meta.';
  if (ind.semana.n) return `Faltam ${D.fmtDur(ind.meta - ind.semana.media)} por noite, em média, para chegar à sua meta.`;
  return 'Sem registros nos últimos 7 dias — que tal registrar a noite de ontem?';
}

function cardIndicador({ ic, titulo, valor, unidade = '', desc, spark = '', id, extra = '' }) {
  return `<article class="tile card-ind" ${id ? `id="${id}"` : ''}>
    <div class="tile-cab"><span class="tile-ic">${icone(ic)}</span><span>${titulo}</span>${extra}</div>
    <div class="tile-valor">${valor}${unidade ? `<small>${unidade}</small>` : ''}</div>
    <div class="tile-desc">${desc}</div>${spark}</article>`;
}

export function montar(el) {
  const ind = C.indicadores();
  const s = saudacao();
  const nome = prefs().nome;
  const m = metas();
  const u = ind.ultimo;
  const ef = u ? C.efetivo(u) : null;
  const pctUltima = u ? Math.round((ef / ind.meta) * 100) : 0;
  const hoje = D.hojeISO();

  // Série dos últimos 7 dias (para sparklines)
  const dias7 = Array.from({ length: 7 }, (_, i) => D.somarDias(hoje, i - 6)).filter((d) => d >= D.INAUGURACAO);
  const mapa = new Map(C.dias().map((r) => [r.dataDormir, r])); // noite + cochilos do dia somados
  const serie7 = dias7.map((d) => (mapa.has(d) ? C.efetivo(mapa.get(d)) : null));
  const serie14 = Array.from({ length: 14 }, (_, i) => { const d = D.somarDias(hoje, i - 13); return mapa.has(d) ? C.efetivo(mapa.get(d)) : null; });
  const serieDormir = Array.from({ length: 14 }, (_, i) => { const d = D.somarDias(hoje, i - 13); return mapa.has(d) ? C.normDormir(mapa.get(d).horaDormir) : null; });

  const ev = ind.evolucao;
  const evTxt = ev === null ? '—' : (ev >= 0 ? '+' : '−') + D.fmtDur(Math.abs(ev), true);
  const sem = ind.semana;
  const mes = ind.mes;

  el.innerHTML = `
  <section class="ola entra">
    <div class="ola-txt">
      <p class="ola-data">${icone(s.ic)} <span>${esc(D.fmtDataLonga(hoje))}</span></p>
      <h1>${s.txt}${nome ? ', ' + esc(nome) : ''}!</h1>
      <p class="ola-msg">${esc(mensagemDinamica(ind))}</p>
    </div>
    <div class="ola-acoes">
      <a class="btn btn-primario" href="#registrar?novo=1">${icone('plus')} Registrar noite</a>
      <a class="btn btn-sec" href="#registrar?novo=1&tipo=cochilo">${icone('zzz')} Registrar cochilo</a>
      <a class="btn btn-sec" href="#planejador?aba=calculadora">${icone('planejador')} Calculadora</a>
      ${botaoAjuda('dashboard')}
    </div>
  </section>
  ${temDemonstracao() ? `<div class="faixa-demo entra">${icone('sobre')} Você está vendo <b>dados de demonstração</b>. <a href="#config">Remover em Configurações</a></div>` : ''}

  <section class="heroi card entra" aria-labelledby="heroi-tit">
    ${u ? `<div class="heroi-topo">
        <div>
          <h2 class="heroi-rot" id="heroi-tit">${u.soCochilo ? 'Último dia registrado' : 'Última noite registrada'}, ${esc(D.fmtDataMedia(u.dataDormir))}</h2>
          <p class="heroi-dur"><b>${D.fmtDur(ef)}</b> <span>${u.itens ? 'de sono no dia' : 'de sono estimado'}</span></p>
          ${u.itens ? cochilosHTML(u) : ''}
          <p class="heroi-sub">${D.fmtDur(C.naCama(u))} na cama${C.semDescontos(u) ? ' · <span class="pilula amarelo" title="Tempo para adormecer e tempo acordado não foram informados">sem descontos</span>' : ''}</p>
        </div>
        <div class="heroi-meta"><span class="heroi-pct cl-${C.classificar(ef, ind.meta)}"><b class="anel-num" data-n="${pctUltima}">${pctUltima}</b>%</span><small>da meta de ${D.fmtDur(ind.meta, true)}</small></div>
      </div>
      ${faixaNoiteHTML({ dormir: u.horaDormir, acordar: u.horaAcordar, metaDormir: m.horaDormir, metaAcordar: m.horaAcordar, rotulo: `Dormiu das ${u.horaDormir} às ${u.horaAcordar}. Janela da meta: ${m.horaDormir} às ${m.horaAcordar}.` })}
      <dl class="faixa-horas">
        <div><dt>Deitou</dt><dd>${u.horaDormir}</dd></div>
        <div><dt>Adormeceu</dt><dd>${u.latencia !== null ? D.somarMinutos(u.dataDormir, u.horaDormir, u.latencia).hora : '—'}</dd></div>
        <div><dt>Acordou</dt><dd>${u.horaAcordar}</dd></div>
        <div><dt>Sensação</dt><dd>${esc(C.rotuloSensacao(u.sensacao))}</dd></div>
      </dl>
      <p class="faixa-legenda"><span class="fl-sono"></span>Seu sono <span class="fl-meta"></span>Janela da meta (${m.horaDormir} às ${m.horaAcordar})</p>` : `<h2 class="sr" id="heroi-tit">Última noite</h2>${vazio({ icone: 'cama', titulo: 'Nenhuma noite registrada ainda', texto: 'Registre a primeira noite e o Início passa a mostrar sua faixa de sono, médias e regularidade.', acao: '<a class="btn btn-primario" href="#registrar?novo=1">Registrar primeira noite</a>' })}`}
  </section>

  <section class="card painel-ind entra" aria-labelledby="ind-tit">
  <h2 class="sr" id="ind-tit">Indicadores</h2>
  <div class="grade grade-ind">
    ${cardIndicador({ ic: 'lua', titulo: 'Sono da última noite', valor: u ? D.fmtDur(ef, true) : '—', desc: u ? `${D.fmtData(u.dataDormir)} · ${C.ROTULO_CLASSE[C.classificar(ef)].toLowerCase()}` : 'Sem registros', spark: sparkline(serie7) })}
    ${cardIndicador({ ic: 'estatisticas', titulo: 'Média semanal', valor: sem.media !== null ? D.fmtDur(sem.media, true) : '—', desc: sem.n ? `Últimos 7 dias · ${sem.n} ${sem.n === 1 ? 'noite' : 'noites'}` : 'Sem registros neste período', spark: sparkline(serie7, { cor: 'var(--azul)' }) })}
    ${cardIndicador({ ic: 'metas', titulo: 'Meta diária', valor: D.fmtDur(ind.meta, true), desc: `Deitar ${m.horaDormir} · acordar ${m.horaAcordar}`, extra: '<a class="tile-link" href="#metas" aria-label="Editar metas">' + icone('editar') + '</a>' })}
    <article class="tile card-ind">
      <div class="tile-cab"><span class="tile-ic">${icone('subir')}</span><span>Progresso semanal</span></div>
      <div class="tile-valor"><span class="conta" data-n="${ind.progresso ?? ''}">${ind.progresso ?? '—'}</span>${ind.progresso !== null ? '<small>%</small>' : ''}</div>
      <div class="barra"><div class="barra-valor" data-alvo="${ind.progresso ?? 0}"></div></div>
      <div class="tile-desc">${sem.n ? `Meta atingida em ${sem.atingidas} de ${sem.n} ${sem.n === 1 ? 'noite' : 'noites'}` : 'Sem registros neste período'}</div>
    </article>
    ${cardIndicador({ ic: 'relogio', titulo: 'Regularidade', valor: ind.regularidade.score !== null ? `<span class="conta" data-n="${ind.regularidade.score}">${ind.regularidade.score}</span>` : '—', unidade: ind.regularidade.score !== null ? '/100' : '', desc: ind.regularidade.score !== null ? `${ind.regularidade.rotulo} · variação de ~${Math.round(ind.regularidade.desvioDormir)} min ao deitar` : 'Dados insuficientes (mín. 3 noites em 14 dias)', spark: sparkline(serieDormir, { cor: 'var(--ciano)' }) })}
    ${cardIndicador({ ic: ev !== null && ev < 0 ? 'descer' : 'subir', titulo: 'Evolução', valor: evTxt, desc: ev === null ? 'Dados insuficientes para comparar' : `vs. semana anterior (${D.fmtDur(ind.semanaAnterior.media, true)})`, spark: sparkline(serie14, { cor: ev !== null && ev < 0 ? 'var(--amarelo)' : 'var(--verde)' }), extra: ev !== null ? `<span class="pilula ${ev >= 0 ? 'verde' : 'amarelo'}" style="margin-left:auto">${ev >= 0 ? 'melhorou' : 'caiu'}</span>` : '' })}
    ${cardIndicador({ ic: 'zzz', titulo: 'Total da semana', valor: sem.n ? D.fmtDur(sem.total, true) : '—', desc: sem.n ? `${sem.n} ${sem.n === 1 ? 'noite registrada' : 'noites registradas'}` : 'Sem registros neste período' })}
    ${cardIndicador({ ic: 'calendario', titulo: 'Total do mês', valor: mes.n ? D.fmtDur(mes.total, true) : '—', desc: mes.n ? `${mes.n} ${mes.n === 1 ? 'noite registrada' : 'noites registradas'} em ${D.NOMES_MESES[mes.m - 1]} (${mes.dias} dias)` : 'Sem registros neste período' })}
  </div></section>

  <section class="grade grade-dash">
    <article class="card entra">
      <div class="card-cab"><h2>${icone('estatisticas')} Últimos 7 dias</h2>
        <div class="legenda"><span><i class="ponto" style="background:var(--verde)"></i>Na meta</span><span><i class="ponto" style="background:var(--amarelo)"></i>Abaixo</span><span><i class="ponto" style="background:var(--vermelho)"></i>Muito abaixo</span><span><i class="linha-meta"></i>Meta</span></div>
      </div>
      <div class="grafico-caixa alto" id="g-semana"></div>
    </article>
    <article class="card entra">
      <div class="card-cab"><h2>${icone('livro')} Registros recentes</h2><a class="btn btn-fantasma btn-peq" href="#registrar">Ver todos</a></div>
      <div id="recentes"></div>
      <div class="resumo-ev" id="resumo-ev"></div>
    </article>
  </section>`;

  // Registros recentes
  const recentes = registros().slice(-5).reverse();
  $('#recentes', el).innerHTML = recentes.length ? `<ul class="lista-rec">${recentes.map((r) => {
    const e = C.efetivo(r), cl = C.classificar(e), coch = C.ehCochilo(r);
    return `<li><a href="#registrar?id=${r.id}" class="rec-item">
      <span class="rec-dia"><b>${D.lerData(r.dataDormir).d}</b><small>${D.MESES_CURTOS[D.lerData(r.dataDormir).m - 1]}</small></span>
      <span class="rec-info"><b>${D.fmtDur(e)}</b><small>${coch ? 'Cochilo · ' : ''}${r.horaDormir} às ${r.horaAcordar}${r.demo ? ' · demonstração' : ''}</small>${faixaNoiteHTML({ dormir: r.horaDormir, acordar: r.horaAcordar, metaDormir: m.horaDormir, metaAcordar: m.horaAcordar, compacta: true })}</span>
      ${coch ? '<span class="pilula cochilo">Cochilo</span>' : `<span class="pilula ${cl === 'dentro' || cl === 'acima' ? 'verde' : cl === 'abaixo' ? 'amarelo' : 'vermelho'}">${C.ROTULO_CLASSE[cl].replace(' da meta', '')}</span>`}
    </a></li>`;
  }).join('')}</ul>` : '<p class="mini">Nenhum registro ainda.</p>';

  // Resumo da evolução
  const r30 = C.resumo(C.noPeriodo(D.somarDias(hoje, -29), hoje));
  $('#resumo-ev', el).innerHTML = r30.n ? `<h3>Resumo dos últimos 30 dias</h3>
    <div class="resumo-grade">
      <div><small>Média</small><b>${D.fmtDur(r30.media, true)}</b></div>
      <div><small>Melhor noite</small><b>${D.fmtDur(C.efetivo(r30.melhor), true)}</b><small>${D.fmtDataCurta(r30.melhor.dataDormir)}</small></div>
      <div><small>Mais curta</small><b>${D.fmtDur(C.efetivo(r30.pior), true)}</b><small>${D.fmtDataCurta(r30.pior.dataDormir)}</small></div>
      <div><small>Na meta</small><b>${r30.pct}%</b><small>${r30.atingidas}/${r30.n} noites</small></div>
    </div>` : '';

  // Gráfico principal
  graficoSobDemanda($('#g-semana', el), () => {
    if (!serie7.some((v) => v !== null)) return { vazio: htmlVazio('Sem registros nos últimos 7 dias.') };
    const c = cores();
    const pontosCor = serie7.map((v) => (v === null ? c.grade : corClasse(C.classificar(v, ind.meta))));
    return {
      tipo: 'line', pontos: 7,
      dados: {
        labels: dias7.map((d) => `${D.DIAS_CURTOS[D.diaSemana(d)]} ${D.fmtDataCurta(d)}`),
        datasets: [
          { label: 'Horas dormidas', data: serie7.map((v) => (v === null ? null : +(v / 60).toFixed(2))), borderColor: c.roxo2, backgroundColor: gradienteArea(c.roxo, 0.4), fill: true, tension: 0.42, spanGaps: true, borderWidth: 3, pointRadius: 6, pointHoverRadius: 8, pointBackgroundColor: pontosCor, pointBorderColor: c.card, pointBorderWidth: 2 },
          { label: 'Meta', data: dias7.map(() => +(ind.meta / 60).toFixed(2)), borderColor: hexAlpha(c.azul, 0.9), borderDash: [6, 6], borderWidth: 2, pointRadius: 0, fill: false },
        ],
      },
      opcoes: {
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (ctx) => ctx.datasetIndex === 1 ? `Meta: ${D.fmtDur(ind.meta)}` : ctx.raw === null ? 'Sem registro' : `Dormiu: ${D.fmtDur(Math.round(ctx.raw * 60))} · ${C.ROTULO_CLASSE[C.classificar(Math.round(ctx.raw * 60), ind.meta)]}` } },
        },
        scales: { y: { suggestedMin: 4, suggestedMax: 10, ticks: { callback: (v) => v + 'h' } } },
      },
      fallback: { colunas: ['Dia', 'Horas'], linhas: dias7.map((d, i) => [D.fmtData(d), serie7[i] === null ? '—' : D.fmtDur(serie7[i])]) },
    };
  });

  // Animações de números e progresso
  const num = $('.anel-num', el);
  if (!noitePassadaRegistrada()) {
    const heroi = $('.heroi', el);
    heroi.parentNode.insertBefore(cardRegistroRapido(() => window.dispatchEvent(new HashChangeEvent('hashchange'))), heroi);
  }
  if (num) contar(num, +num.dataset.n);
  $$('.conta', el).forEach((c) => { if (c.dataset.n !== '') contar(c, +c.dataset.n); });
  animarProgresso(el);
}
