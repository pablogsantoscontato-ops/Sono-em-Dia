/* Planejador de Sono — três perguntas simples, cada uma com sua resposta em destaque.
   As datas são deduzidas automaticamente (próxima vez que o horário acontece),
   então a pessoa só informa horários. */
import * as D from '../datas.js';
import * as C from '../calculos.js';
import { metas } from '../armazenamento.js';
import { icone } from '../icones.js';
import { $, $$, anel, animarProgresso, botaoAjuda } from '../ui.js';

const ABAS = [
  { id: 'acordar', rot: 'Que horas devo deitar?', curto: 'Que horas deitar?' },
  { id: 'dormir', rot: 'Que horas vou acordar?', curto: 'Que horas acordar?' },
  { id: 'calculadora', rot: 'Quanto vou dormir?', curto: 'Quanto vou dormir?' },
];
const DURACOES = [6 * 60, 7 * 60, 7.5 * 60, 8 * 60, 8.5 * 60, 9 * 60];
const AVISO = 'Os horários são estimativas para ajudar a planejar. O corpo não funciona como um relógio exato e nenhum cálculo garante uma noite melhor.';

/** Próxima data em que o horário acontece (com 2h de tolerância para "agora há pouco"). */
function proximaData(hora) {
  const ag = D.agora();
  const min = D.lerHora(hora), agoraMin = D.lerHora(ag.hora);
  return min >= agoraMin - 120 ? ag.data : D.somarDias(ag.data, 1);
}
/** "hoje (qui, 10/12)", "amanhã (sex, 11/12)"… */
function rel(iso) {
  const hoje = D.hojeISO();
  const dia = `${D.DIAS_CURTOS[D.diaSemana(iso)]}, ${D.fmtDataCurta(iso)}`;
  if (iso === hoje) return `hoje (${dia})`;
  if (iso === D.somarDias(hoje, 1)) return `amanhã (${dia})`;
  if (iso === D.somarDias(hoje, -1)) return `ontem (${dia})`;
  return dia;
}

function campoLat(id, valor) {
  return `<div class="campo"><label for="${id}">Quanto tempo você leva para pegar no sono?</label>
    <div class="campo-sufixo"><input type="number" id="${id}" inputmode="numeric" min="0" max="180" value="${valor}"><span>min</span></div>
    <span class="dica">Do momento em que deita até adormecer. Se não sabe, deixe ${valor} min — dá para mudar o padrão em Metas.</span></div>`;
}

export function montar(el, params) {
  const m = metas();
  const metaMin = Math.round(m.metaHoras * 60);
  let aba = ABAS.some((a) => a.id === params.aba) ? params.aba : 'acordar';
  let duracaoEscolhida = metaMin;
  const opcoesDur = [...new Set([...DURACOES, metaMin])].sort((a, b) => a - b);

  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><div class="cab-titulo"><h1>Planejador de Sono</h1>${botaoAjuda('planejador')}</div>
    <p class="sub">Escolha uma pergunta, preencha os horários e veja a resposta na hora. Não precisa salvar nada.</p></div>
  </div>
  <div class="segmentos entra abas-plan" role="tablist" aria-label="Perguntas do planejador">${ABAS.map((a) => `<button role="tab" id="tab-${a.id}" aria-controls="pn-${a.id}" data-aba="${a.id}" aria-selected="${a.id === aba}"><span class="so-pc">${a.rot}</span><span class="so-cel">${a.curto}</span></button>`).join('')}</div>

  <section class="painel-plan" id="pn-acordar" role="tabpanel" aria-labelledby="tab-acordar">
    <div class="grade grade-plan">
      <form class="card entra form-plan" novalidate>
        <p class="plan-expl">Diga a hora em que precisa acordar e quanto quer dormir. O site calcula a hora de deitar.</p>
        <div class="campo"><label for="p1-hora">1. A que horas você precisa acordar?</label>
          <input type="time" id="p1-hora" value="${m.horaAcordar}" class="input-grande">
          <span class="dica">Ex.: a hora do despertador. Já vem com o horário das suas metas.</span></div>
        <div class="campo"><span class="rotulo" id="p1-dur-rot">2. Quantas horas quer dormir?</span>
          <div class="chips-escolha" role="radiogroup" aria-labelledby="p1-dur-rot">${opcoesDur.map((d) => `<button type="button" role="radio" data-dur="${d}" aria-checked="${d === metaMin}">${D.fmtDur(d)}${d === metaMin ? '<small>sua meta</small>' : ''}</button>`).join('')}</div>
          <span class="dica">A maioria dos adultos se sente bem entre 7 e 9 horas.</span></div>
        <details class="plan-ajuste"><summary>Ajuste opcional</summary>${campoLat('p1-lat', m.latencia)}</details>
      </form>
      <div class="card entra res-plan" id="r1" aria-live="polite"></div>
    </div>
  </section>

  <section class="painel-plan" id="pn-dormir" role="tabpanel" aria-labelledby="tab-dormir">
    <div class="grade grade-plan">
      <form class="card entra form-plan" novalidate>
        <p class="plan-expl">Diga a hora em que vai deitar. O site mostra a que horas acordar para dormir 6, 7, 8 ou 9 horas.</p>
        <div class="campo"><label for="p2-hora">1. A que horas você vai deitar?</label>
          <div class="campo-com-btn"><input type="time" id="p2-hora" value="${m.horaDormir}" class="input-grande"><button type="button" class="btn btn-sec" id="p2-agora">${icone('relogio')} Agora</button></div>
          <span class="dica">Vai deitar já? Toque em "Agora" para usar o horário atual.</span></div>
        <details class="plan-ajuste"><summary>Ajuste opcional</summary>${campoLat('p2-lat', m.latencia)}</details>
      </form>
      <div class="card entra res-plan" id="r2" aria-live="polite"></div>
    </div>
  </section>

  <section class="painel-plan" id="pn-calculadora" role="tabpanel" aria-labelledby="tab-calculadora">
    <div class="grade grade-plan">
      <form class="card entra form-plan" novalidate>
        <p class="plan-expl">Já sabe a que horas vai deitar e acordar? Veja quanto vai dormir e se isso cobre sua meta.</p>
        <div class="linha-campos">
          <div class="campo"><label for="c-hora">1. Vou deitar às</label>
            <div class="campo-com-btn"><input type="time" id="c-hora" value="${m.horaDormir}" class="input-grande"><button type="button" class="btn btn-sec btn-icone-txt" id="c-agora" aria-label="Usar o horário atual">${icone('relogio')}<span>Agora</span></button></div></div>
          <div class="campo"><label for="c-acordar">2. Vou acordar às</label><input type="time" id="c-acordar" value="${m.horaAcordar}" class="input-grande"></div>
        </div>
        <span class="dica">Se o horário de acordar for menor que o de deitar, o site entende que é no dia seguinte (ex.: deitar 23:00 e acordar 07:00).</span>
        <details class="plan-ajuste"><summary>Ajuste opcional</summary>${campoLat('c-lat', m.latencia)}</details>
        <div class="erros" id="c-erro" role="alert"></div>
      </form>
      <div class="card entra res-plan calc-res" id="r3" aria-live="polite"></div>
    </div>
  </section>
  <p class="aviso-info-txt entra">${icone('sobre')}<span>${AVISO}</span></p>`;

  const v = (id) => $('#' + id, el).value;
  const lat = (id) => { const n = Number(v(id)); return Number.isFinite(n) && n >= 0 && n <= 180 ? Math.round(n) : null; };

  function trocarAba(id) {
    aba = id;
    $$('[data-aba]', el).forEach((b) => b.setAttribute('aria-selected', b.dataset.aba === id));
    $$('.painel-plan', el).forEach((p) => { p.hidden = p.id !== 'pn-' + id; });
    history.replaceState(null, '', '#planejador?aba=' + id);
  }
  $('.abas-plan', el).addEventListener('click', (e) => { const b = e.target.closest('[data-aba]'); if (b) trocarAba(b.dataset.aba); });

  const erroBox = (txt) => `<div class="res-vazio">${icone('alerta')}<p>${txt}</p></div>`;

  function q1() {
    const box = $('#r1', el), hora = v('p1-hora'), l = lat('p1-lat');
    if (!D.horaValida(hora)) { box.innerHTML = erroBox('Escolha a hora em que precisa acordar.'); return; }
    if (l === null) { box.innerHTML = erroBox('O tempo para pegar no sono precisa ficar entre 0 e 180 minutos.'); return; }
    const dataAc = proximaData(hora);
    const todas = C.sugerirDormir(dataAc, hora, opcoesDur, l);
    const principal = todas.find((s) => s.duracao === duracaoEscolhida);
    const outras = todas.filter((s) => s !== principal).sort((a, b) => D.minutosAbs(a.deitar.data, a.deitar.hora) - D.minutosAbs(b.deitar.data, b.deitar.hora));
    box.innerHTML = `
      <span class="res-rot">Resposta</span>
      <p class="res-frase">Deite às</p>
      <b class="res-hora">${principal.deitar.hora}</b>
      <p class="res-det">${rel(principal.deitar.data)} para dormir <b>${D.fmtDur(principal.duracao)}</b> e acordar às <b>${hora}</b> de ${rel(dataAc)}.</p>
      <p class="mini">Já conta ${l} min para pegar no sono.</p>
      <h3 class="res-sub">Outras opções</h3>
      <ul class="opcoes-plan">${outras.map((s) => `<li><span class="op-hora">${s.deitar.hora}</span><span>deitar para dormir <b>${D.fmtDur(s.duracao)}</b>${s.duracao === metaMin ? ' <i class="pilula">sua meta</i>' : ''}</span></li>`).join('')}</ul>`;
  }

  function q2() {
    const box = $('#r2', el), hora = v('p2-hora'), l = lat('p2-lat');
    if (!D.horaValida(hora)) { box.innerHTML = erroBox('Escolha a hora em que vai deitar.'); return; }
    if (l === null) { box.innerHTML = erroBox('O tempo para pegar no sono precisa ficar entre 0 e 180 minutos.'); return; }
    const dataD = proximaData(hora);
    const sug = C.sugerirAcordar(dataD, hora, opcoesDur, l);
    const p = sug.find((s) => s.duracao === metaMin);
    box.innerHTML = `
      <span class="res-rot">Para cumprir sua meta de ${D.fmtDur(metaMin)}</span>
      <p class="res-frase">Coloque o despertador para</p>
      <b class="res-hora">${p.acordar.hora}</b>
      <p class="res-det">de ${rel(p.acordar.data)}, deitando às <b>${hora}</b> de ${rel(dataD)}.</p>
      <p class="mini">Já conta ${l} min para pegar no sono.</p>
      <h3 class="res-sub">Se quiser dormir outro tanto</h3>
      <ul class="opcoes-plan">${sug.filter((s) => s !== p).map((s) => `<li><span class="op-hora">${s.acordar.hora}</span><span>acordar após <b>${D.fmtDur(s.duracao)}</b> de sono</span></li>`).join('')}</ul>`;
  }

  function q3() {
    const box = $('#r3', el), hora = v('c-hora'), acordar = v('c-acordar'), l = lat('c-lat');
    const dataD = D.horaValida(hora) ? proximaData(hora) : D.hojeISO();
    const r = C.calcularIntervalo({ data: dataD, hora, modo: 'horario', horaAcordar: acordar, latencia: l === null ? -1 : l });
    $('#c-erro', el).textContent = r.ok ? '' : r.erro;
    if (!r.ok) { box.innerHTML = erroBox(r.erro); return; }
    const falta = r.diff < 0;
    box.innerHTML = `
      <div class="calc-topo">
        ${anel({ pct: Math.min(100, r.pct), tam: 132, esp: 12, cls: 'anel-calc', conteudo: `<b class="anel-num">${r.pct}</b><span class="anel-pct">%</span><small>da meta</small>` })}
        <div class="calc-acordar"><small>Você vai dormir cerca de</small><b>${D.fmtDur(r.sono)}</b><span>deitando às ${r.hora} de ${rel(r.data)} e acordando às ${r.acordar.hora}${r.acordar.data === r.data ? ' do mesmo dia' : ' de ' + rel(r.acordar.data)}</span></div>
      </div>
      <div class="det-grade">
        <div><small>Tempo deitado</small><b>${D.fmtDur(r.intervalo)}</b></div>
        <div><small>Menos o tempo para pegar no sono</small><b>− ${r.latencia} min</b></div>
      </div>
      ${falta ? `<div class="dica-calc">${icone('alarme')}<span>Faltam <b>${D.fmtDur(-r.diff)}</b> para sua meta de ${D.fmtDur(r.meta)}. Para cumpri-la acordando às ${r.acordar.hora}, deite às <b>${r.dormirIdeal.hora}</b> de ${rel(r.dormirIdeal.data)}.</span></div>`
        : `<div class="dica-calc ok">${icone('check')}<span>Isso cobre sua meta de ${D.fmtDur(r.meta)}${r.diff > 0 ? ` e sobram ${D.fmtDur(r.diff)}` : ''}.</span></div>`}`;
    animarProgresso(box);
  }

  ['p1-hora', 'p1-lat'].forEach((id) => $('#' + id, el).addEventListener('input', q1));
  ['p2-hora', 'p2-lat'].forEach((id) => $('#' + id, el).addEventListener('input', q2));
  ['c-hora', 'c-acordar', 'c-lat'].forEach((id) => $('#' + id, el).addEventListener('input', q3));
  $('#pn-acordar', el).addEventListener('click', (e) => {
    const b = e.target.closest('[data-dur]'); if (!b) return;
    duracaoEscolhida = +b.dataset.dur;
    $$('[data-dur]', el).forEach((x) => x.setAttribute('aria-checked', +x.dataset.dur === duracaoEscolhida));
    q1();
  });
  $('#p2-agora', el).onclick = () => { $('#p2-hora', el).value = D.agora().hora; q2(); };
  $('#c-agora', el).onclick = () => { $('#c-hora', el).value = D.agora().hora; q3(); };
  $$('form', el).forEach((f) => f.addEventListener('submit', (e) => e.preventDefault()));

  trocarAba(aba);
  q1(); q2(); q3();
}
