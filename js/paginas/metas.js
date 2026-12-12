/* Metas e progresso */
import * as D from '../datas.js';
import * as C from '../calculos.js';
import { metas, salvarMetas } from '../armazenamento.js';
import { icone } from '../icones.js';
import { $, $$, anel, animarProgresso, contar, aviso, celebrar, botaoAjuda } from '../ui.js';
import { graficoSobDemanda, cores, gradienteArea, htmlVazio } from '../graficos.js';

export function formMetasHTML(m) {
  return `<form id="form-metas" class="form-metas" novalidate>
    <div class="linha-campos">
      <div class="campo"><label for="m-horas">Meta de horas por noite</label><input type="number" id="m-horas" inputmode="decimal" min="3" max="14" step="0.25" value="${m.metaHoras}"><span class="dica">Quantas horas de sono você quer ter por noite. Ex.: 7.5 = 7h30. A maioria dos adultos fica entre 7 e 9.</span></div>
      <div class="campo"><label for="m-lat">Tempo para pegar no sono (min)</label><input type="number" id="m-lat" inputmode="numeric" min="0" max="180" step="1" value="${m.latencia}"><span class="dica">Em média, quanto você demora para adormecer depois de deitar. Usado no Planejador e no registro rápido.</span></div>
    </div>
    <div class="linha-campos">
      <div class="campo"><label for="m-dorm">Horário desejado para dormir</label><input type="time" id="m-dorm" value="${m.horaDormir}"><span class="dica">A hora em que você quer deitar na maioria das noites.</span></div>
      <div class="campo"><label for="m-acord">Horário desejado para acordar</label><input type="time" id="m-acord" value="${m.horaAcordar}"><span class="dica">A hora do seu despertador.</span></div>
    </div>
    <p class="mini" id="m-previa"></p>
    <div class="erros" id="m-erro" role="alert"></div>
    <button type="submit" class="btn btn-primario">${icone('check')} Salvar metas</button>
  </form>`;
}

export function ligarFormMetas(raiz, aoSalvar) {
  const previa = () => {
    const d = D.lerHora($('#m-dorm', raiz).value), a = D.lerHora($('#m-acord', raiz).value);
    const lat = +$('#m-lat', raiz).value || 0, meta = Math.round((+$('#m-horas', raiz).value || 0) * 60);
    if (d === null || a === null) return;
    let janela = a - d; if (janela <= 0) janela += 1440;
    const sono = janela - lat;
    $('#m-previa', raiz).textContent = `Com esses horários você teria ${D.fmtDur(janela)} na cama e cerca de ${D.fmtDur(sono)} de sono — ${sono >= meta ? 'suficiente para a meta.' : `faltariam ${D.fmtDur(meta - sono)} para a meta.`}`;
  };
  $$('#form-metas input', raiz).forEach((i) => i.addEventListener('input', previa));
  previa();
  $('#form-metas', raiz).addEventListener('submit', (e) => {
    e.preventDefault();
    const r = salvarMetas({ metaHoras: $('#m-horas', raiz).value, horaDormir: $('#m-dorm', raiz).value, horaAcordar: $('#m-acord', raiz).value, latencia: $('#m-lat', raiz).value });
    $('#m-erro', raiz).textContent = r.ok ? '' : r.erro;
    if (r.ok) { aviso('Metas salvas. Indicadores recalculados.'); aoSalvar && aoSalvar(); }
  });
}

export function montar(el) {
  const m = metas();
  const ind = C.indicadores();
  const s = ind.semana;
  const pct = s.n ? Math.round((s.atingidas / 7) * 100) : 0;
  const ev = ind.evolucao;

  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><div class="cab-titulo"><h1>Metas e progresso</h1>${botaoAjuda('metas')}</div>
    <p class="sub">Defina suas metas pessoais e acompanhe o quanto você está chegando perto delas.</p></div>
  </div>
  <section class="grade grade-metas">
    <article class="card entra metas-anel">
      <div class="card-cab"><h2>${icone('metas')} Progresso da semana</h2><span class="mini">últimos 7 dias</span></div>
      <div class="metas-anel-corpo">
        ${anel({ pct, tam: 180, esp: 16, cls: 'anel-metas', conteudo: `<b class="anel-num" data-n="${s.atingidas}">0</b><span class="anel-pct">/7</span><small>noites na meta</small>` })}
        <ul class="metas-lista">
          <li><span>Média atual</span><b>${s.media !== null ? D.fmtDur(s.media) : '—'}</b></li>
          <li><span>Meta</span><b>${D.fmtDur(ind.meta)}</b></li>
          <li><span>Semana anterior</span><b>${ind.semanaAnterior.media !== null ? D.fmtDur(ind.semanaAnterior.media) : '—'}</b></li>
          <li><span>Comparação</span><b class="${ev === null ? '' : ev >= 0 ? 'cl-dentro' : 'cl-abaixo'}">${ev === null ? 'Dados insuficientes' : (ev >= 0 ? '+' : '−') + D.fmtDur(Math.abs(ev)) + ' por noite'}</b></li>
        </ul>
      </div>
      <div class="barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, Math.round(ind.progresso ?? 0))}" aria-label="Progresso da média em relação à meta"><div class="barra-valor" data-alvo="${ind.progresso ?? 0}"></div></div>
      <p class="mini">${ind.progresso !== null ? `Sua média corresponde a ${ind.progresso}% da meta.` : 'Registre noites para acompanhar o progresso.'}</p>
    </article>
    <article class="card entra">
      <div class="card-cab"><h2>${icone('chama')} Sequência</h2></div>
      <div class="sequencia">
        <div class="seq-num"><b class="conta" data-n="${ind.sequencia.atual}">0</b><span>${ind.sequencia.atual === 1 ? 'noite seguida' : 'noites seguidas'} na meta</span></div>
        <div class="seq-dias">${Array.from({ length: 7 }, (_, i) => {
          const d = D.somarDias(ind.hoje, i - 6);
          const r = ind.lista7.find((x) => x.dataDormir === d);
          const ok = r && C.efetivo(r) >= ind.meta;
          return `<span class="seq-d ${r ? (ok ? 'ok' : 'nao') : ''}" title="${D.fmtData(d)}: ${r ? D.fmtDur(C.efetivo(r)) : 'sem registro'}"><i>${ok ? icone('check') : ''}</i><small>${D.DIAS_CURTOS[D.diaSemana(d)]}</small></span>`;
        }).join('')}</div>
        <p class="mini">Melhor sequência: <b>${ind.sequencia.melhor}</b> ${ind.sequencia.melhor === 1 ? 'noite' : 'noites'}.</p>
      </div>
    </article>
    <article class="card entra">
      <div class="card-cab"><h2>${icone('config')} Configurar metas</h2></div>
      ${formMetasHTML(m)}
    </article>
    <article class="card entra span-2">
      <div class="card-cab"><h2>${icone('subir')} Evolução histórica</h2><span class="mini">média mensal · últimos 12 meses</span></div>
      <div class="grafico-caixa" id="g-hist"></div>
    </article>
  </section>`;

  ligarFormMetas(el, () => window.dispatchEvent(new HashChangeEvent('hashchange')));

  graficoSobDemanda($('#g-hist', el), () => {
    const h = C.historicoMensal(12);
    if (!h.some((x) => x.media !== null)) return { vazio: htmlVazio('Ainda não há registros para mostrar a evolução.') };
    const c = cores();
    return {
      tipo: 'line', pontos: 12,
      dados: { labels: h.map((x) => x.rotulo), datasets: [
        { label: 'Média mensal', data: h.map((x) => (x.media === null ? null : +(x.media / 60).toFixed(2))), borderColor: c.roxo2, backgroundColor: gradienteArea(c.roxo, 0.35), fill: true, tension: 0.4, spanGaps: true, pointRadius: 4, pointBackgroundColor: c.roxo2, borderWidth: 2.5 },
        { label: 'Meta', data: h.map(() => +(ind.meta / 60).toFixed(2)), borderColor: c.azul, borderDash: [6, 5], pointRadius: 0, borderWidth: 1.5 },
      ] },
      opcoes: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => ctx.datasetIndex ? `Meta: ${D.fmtDur(ind.meta)}` : h[ctx.dataIndex].media === null ? 'Sem registros' : `Média: ${D.fmtDur(h[ctx.dataIndex].media)} (${h[ctx.dataIndex].n} noites)` } } }, scales: { y: { suggestedMin: 4, suggestedMax: 10, ticks: { callback: (v) => v + 'h' } } } },
      fallback: { colunas: ['Mês', 'Média'], linhas: h.map((x) => [x.rotulo, x.media === null ? '—' : D.fmtDur(x.media)]) },
    };
  });

  const n = $('.anel-num', el); if (n) contar(n, +n.dataset.n);
  $$('.conta', el).forEach((x) => contar(x, +x.dataset.n));
  animarProgresso(el);
  let jaCelebrou = true;
  try { jaCelebrou = !!sessionStorage.getItem('sd-celebrou-metas'); sessionStorage.setItem('sd-celebrou-metas', '1'); } catch { /* ignora */ }
  if (s.n && s.media >= ind.meta && !jaCelebrou) {
    celebrar('Sua média da semana está dentro da meta! 🌙');
  }
}

