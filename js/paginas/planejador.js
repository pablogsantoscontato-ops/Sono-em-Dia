/* Planejador de Sono (2 modos) + Calculadora de Intervalo de Sono */
import * as D from '../datas.js';
import * as C from '../calculos.js';
import { metas } from '../armazenamento.js';
import { icone } from '../icones.js';
import { $, $$, anel, animarProgresso, botaoAjuda } from '../ui.js';

const ABAS = [
  { id: 'acordar', rot: 'Quero acordar às…' },
  { id: 'dormir', rot: 'Se eu dormir às…' },
  { id: 'calculadora', rot: 'Calculadora de intervalo' },
];
const AVISO = 'Os horários são estimativas. Os ciclos de sono não têm duração exata e nenhum cálculo garante uma noite melhor.';

export function montar(el, params) {
  const m = metas();
  const ag = D.agora();
  let aba = ABAS.some((a) => a.id === params.aba) ? params.aba : 'acordar';
  const metaMin = Math.round(m.metaHoras * 60);
  const duracoes = [...new Set([6 * 60, 7 * 60, 7.5 * 60, 8 * 60, 9 * 60, metaMin])].sort((a, b) => b - a);

  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><div class="cab-titulo"><h1>Planejador de Sono</h1>${botaoAjuda('planejador')}</div>
    <p class="sub">Descubra a que horas deitar ou acordar e quanto você vai dormir em um intervalo de tempo.</p></div>
  </div>
  <div class="segmentos entra abas-plan" role="tablist" aria-label="Ferramentas">${ABAS.map((a) => `<button role="tab" id="tab-${a.id}" aria-controls="pn-${a.id}" data-aba="${a.id}" aria-selected="${a.id === aba}">${a.rot}</button>`).join('')}</div>

  <section class="painel-plan" id="pn-acordar" role="tabpanel" aria-labelledby="tab-acordar">
    <div class="grade grade-plan">
      <form class="card entra" id="f1" novalidate>
        <div class="card-cab"><h2>${icone('alarme')} Modo 1 · Quero acordar em determinado horário</h2></div>
        <div class="linha-campos">
          <div class="campo"><label for="p1-hora">Preciso acordar às</label><input type="time" id="p1-hora" value="${m.horaAcordar}"></div>
          <div class="campo"><label for="p1-data">No dia</label><input type="date" id="p1-data" value="${ag.h >= 12 ? D.somarDias(ag.data, 1) : ag.data}"></div>
        </div>
        <div class="linha-campos">
          <div class="campo"><label for="p1-dur">Duração desejada (horas)</label><input type="number" id="p1-dur" inputmode="decimal" min="3" max="14" step="0.25" value="${m.metaHoras}"></div>
          <div class="campo"><label for="p1-lat">Tempo para pegar no sono (min)</label><input type="number" id="p1-lat" inputmode="numeric" min="0" max="180" value="${m.latencia}"></div>
        </div>
      </form>
      <div class="card entra" id="r1" aria-live="polite"></div>
    </div>
  </section>

  <section class="painel-plan" id="pn-dormir" role="tabpanel" aria-labelledby="tab-dormir">
    <div class="grade grade-plan">
      <form class="card entra" id="f2" novalidate>
        <div class="card-cab"><h2>${icone('lua')} Modo 2 · Se eu dormir neste horário, quando acordar?</h2></div>
        <div class="linha-campos">
          <div class="campo"><label for="p2-hora">Vou dormir às</label><input type="time" id="p2-hora" value="${ag.hora}"></div>
          <div class="campo"><label for="p2-data">No dia</label><input type="date" id="p2-data" value="${ag.data}"></div>
        </div>
        <div class="linha-campos">
          <div class="campo"><label for="p2-lat">Tempo para pegar no sono (min)</label><input type="number" id="p2-lat" inputmode="numeric" min="0" max="180" value="${m.latencia}"></div>
          <div class="campo campo-btn"><button type="button" class="btn btn-sec" id="p2-agora">${icone('relogio')} Dormir agora</button></div>
        </div>
      </form>
      <div class="card entra" id="r2" aria-live="polite"></div>
    </div>
  </section>

  <section class="painel-plan" id="pn-calculadora" role="tabpanel" aria-labelledby="tab-calculadora">
    <div class="grade grade-plan">
      <form class="card entra" id="f3" novalidate>
        <div class="card-cab"><h2>${icone('planejador')} Calculadora de Intervalo de Sono</h2></div>
        <div class="linha-campos">
          <div class="campo"><label for="c-hora">Horário de dormir</label><input type="time" id="c-hora" value="${ag.hora}"></div>
          <div class="campo"><label for="c-data">Data</label><input type="date" id="c-data" value="${ag.data}"></div>
          <div class="campo campo-btn"><button type="button" class="btn btn-sec" id="c-agora">${icone('relogio')} Dormir agora</button></div>
        </div>
        <div class="campo"><span class="rotulo" id="rot-modo">Quando precisa acordar?</span>
          <div class="segmentos" role="radiogroup" aria-labelledby="rot-modo">
            <button type="button" data-modo="duracao" class="ativo" aria-pressed="true">Em X horas e minutos</button>
            <button type="button" data-modo="horario" aria-pressed="false">Em um horário</button>
          </div>
        </div>
        <div class="linha-campos" id="c-duracao">
          <div class="campo"><label for="c-h">Horas</label><input type="number" id="c-h" inputmode="numeric" min="0" max="16" value="7"></div>
          <div class="campo"><label for="c-m">Minutos</label><input type="number" id="c-m" inputmode="numeric" min="0" max="59" value="0"></div>
        </div>
        <div class="linha-campos" id="c-horario" hidden>
          <div class="campo"><label for="c-acordar">Acordar às</label><input type="time" id="c-acordar" value="${m.horaAcordar}"></div>
        </div>
        <div class="campo"><label for="c-lat">Tempo para pegar no sono (min) <span class="muted">· padrão das metas</span></label><input type="number" id="c-lat" inputmode="numeric" min="0" max="180" value="${m.latencia}"></div>
        <div class="erros" id="c-erro" role="alert"></div>
      </form>
      <div class="card entra calc-res" id="r3" aria-live="polite"></div>
    </div>
  </section>
  <p class="aviso-info-txt entra">${icone('sobre')}<span>${AVISO}</span></p>`;

  const v = (id) => $('#' + id, el).value;
  let modoCalc = 'duracao';

  function trocarAba(id) {
    aba = id;
    $$('[data-aba]', el).forEach((b) => b.setAttribute('aria-selected', b.dataset.aba === id));
    $$('.painel-plan', el).forEach((p) => { p.hidden = p.id !== 'pn-' + id; });
    history.replaceState(null, '', '#planejador?aba=' + id);
  }
  $('.abas-plan', el).addEventListener('click', (e) => { const b = e.target.closest('[data-aba]'); if (b) trocarAba(b.dataset.aba); });

  const quando = (data, ref) => (data === ref ? 'no mesmo dia' : data === D.somarDias(ref, 1) ? 'no dia seguinte' : data === D.somarDias(ref, -1) ? 'na véspera' : D.fmtDataCurta(data));

  function modo1() {
    const lat = +v('p1-lat'), dur = Math.round(+v('p1-dur') * 60), data = v('p1-data'), hora = v('p1-hora');
    const box = $('#r1', el);
    if (!D.horaValida(hora) || !D.dataValida(data) || !(lat >= 0 && lat <= 180) || !(dur >= 180 && dur <= 840)) { box.innerHTML = '<p class="mini">Preencha horário, data, duração (3–14h) e tempo para pegar no sono (0–180 min).</p>'; return; }
    const lista = [...new Set([dur, ...duracoes])].sort((a, b) => b - a);
    const sug = C.sugerirDormir(data, hora, lista, lat);
    box.innerHTML = `<div class="card-cab"><h2>Horários sugeridos para deitar</h2></div>
      <ul class="sugestoes">${sug.map((s) => `<li class="${s.duracao === dur ? 'destaque' : ''}">
        <span class="sug-hora">${s.deitar.hora}</span>
        <span class="sug-info"><b>${D.fmtDur(s.duracao)} de sono</b><small>deitar ${quando(s.deitar.data, data)} · ${D.fmtDataCurta(s.deitar.data)}</small></span>
        ${s.duracao === dur ? '<span class="pilula roxo">desejado</span>' : s.duracao === metaMin ? '<span class="pilula">sua meta</span>' : ''}</li>`).join('')}</ul>
      <p class="mini">Inclui ${lat} min para pegar no sono. Acordar: ${D.fmtDataLonga(data)}, ${hora}.</p>`;
  }

  function modo2() {
    const lat = +v('p2-lat'), data = v('p2-data'), hora = v('p2-hora');
    const box = $('#r2', el);
    if (!D.horaValida(hora) || !D.dataValida(data) || !(lat >= 0 && lat <= 180)) { box.innerHTML = '<p class="mini">Preencha horário, data e tempo para pegar no sono (0–180 min).</p>'; return; }
    const sug = C.sugerirAcordar(data, hora, duracoes, lat);
    box.innerHTML = `<div class="card-cab"><h2>Horários para acordar</h2></div>
      <ul class="sugestoes">${sug.map((s) => `<li class="${s.duracao === metaMin ? 'destaque' : ''}">
        <span class="sug-hora">${s.acordar.hora}</span>
        <span class="sug-info"><b>${D.fmtDur(s.duracao)} de sono</b><small>${quando(s.acordar.data, data)} · ${D.fmtDataCurta(s.acordar.data)}</small></span>
        ${s.duracao === metaMin ? '<span class="pilula roxo">sua meta</span>' : ''}</li>`).join('')}</ul>
      <p class="mini">Considera ${lat} min para pegar no sono a partir das ${hora}.</p>`;
  }

  function calc() {
    const r = C.calcularIntervalo({ data: v('c-data'), hora: v('c-hora'), modo: modoCalc, horas: v('c-h'), minutos: v('c-m'), horaAcordar: v('c-acordar'), latencia: v('c-lat') });
    const box = $('#r3', el);
    $('#c-erro', el).textContent = r.ok ? '' : r.erro;
    if (!r.ok) { box.innerHTML = `<p class="mini">${r.erro}</p>`; return; }
    const falta = r.diff < 0;
    box.innerHTML = `
      <div class="calc-topo">
        ${anel({ pct: Math.min(100, r.pct), tam: 150, esp: 13, cls: 'anel-calc', conteudo: `<b class="anel-num">${r.pct}</b><span class="anel-pct">%</span><small>da meta</small>` })}
        <div class="calc-acordar"><small>Você vai acordar às</small><b>${r.acordar.hora}</b><span>${quando(r.acordar.data, r.data)} · ${D.fmtDataLonga(r.acordar.data)}</span></div>
      </div>
      <div class="det-grade">
        <div><small>Tempo na cama</small><b>${D.fmtDur(r.intervalo)}</b></div>
        <div><small>Sono estimado</small><b class="destaque">${D.fmtDur(r.sono)}</b></div>
        <div><small>Para pegar no sono</small><b>${r.latencia} min</b></div>
        <div><small>${falta ? 'Falta para a meta' : 'Passa da meta'}</small><b class="${falta ? 'cl-abaixo' : 'cl-dentro'}">${D.fmtDur(Math.abs(r.diff))}</b></div>
      </div>
      ${falta ? `<div class="dica-calc">${icone('alarme')}<span>Para alcançar a meta de ${D.fmtDur(r.meta)} acordando às ${r.acordar.hora}, você precisaria deitar às <b>${r.dormirIdeal.hora}</b>${r.dormirIdeal.data !== r.data ? ` (${D.fmtDataCurta(r.dormirIdeal.data)})` : ''}.</span></div>` : `<div class="dica-calc ok">${icone('check')}<span>Esse intervalo cobre sua meta de ${D.fmtDur(r.meta)}.</span></div>`}
      <p class="mini">Resultado estimado; não garante a qualidade do sono.</p>`;
    animarProgresso(box);
  }

  ['p1-hora', 'p1-data', 'p1-dur', 'p1-lat'].forEach((id) => $('#' + id, el).addEventListener('input', modo1));
  ['p2-hora', 'p2-data', 'p2-lat'].forEach((id) => $('#' + id, el).addEventListener('input', modo2));
  ['c-hora', 'c-data', 'c-h', 'c-m', 'c-acordar', 'c-lat'].forEach((id) => $('#' + id, el).addEventListener('input', calc));
  $('#p2-agora', el).onclick = () => { const a = D.agora(); $('#p2-hora', el).value = a.hora; $('#p2-data', el).value = a.data; modo2(); };
  $('#c-agora', el).onclick = () => { const a = D.agora(); $('#c-hora', el).value = a.hora; $('#c-data', el).value = a.data; calc(); };
  $$('[data-modo]', el).forEach((b) => b.addEventListener('click', () => {
    modoCalc = b.dataset.modo;
    $$('[data-modo]', el).forEach((x) => { x.classList.toggle('ativo', x === b); x.setAttribute('aria-pressed', x === b); });
    $('#c-duracao', el).hidden = modoCalc !== 'duracao';
    $('#c-horario', el).hidden = modoCalc !== 'horario';
    calc();
  }));
  $$('form', el).forEach((f) => f.addEventListener('submit', (e) => e.preventDefault()));

  trocarAba(aba);
  modo1(); modo2(); calc();
}
