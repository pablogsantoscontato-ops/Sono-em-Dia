/* Calendário mensal do sono (fevereiro com 29 dias em anos bissextos). */
import * as D from '../datas.js';
import * as C from '../calculos.js';
import { registros } from '../armazenamento.js';
import { icone } from '../icones.js';
import { $, $$, esc, botaoAjuda } from '../ui.js';

let atual = null; // {a, m}
let selecionado = null;

const COR = { 'muito-abaixo': 'vermelho', abaixo: 'amarelo', dentro: 'verde', acima: 'verde', sem: 'cinza' };

export function montar(el, params) {
  const hoje = D.lerData(D.hojeISO());
  if (params.mes && /^\d{4}-\d{2}$/.test(params.mes)) { const [a, m] = params.mes.split('-').map(Number); if (m >= 1 && m <= 12) atual = { a, m }; }
  if (!atual) atual = { a: hoje.a, m: hoje.m };
  selecionado = null;

  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><div class="cab-titulo"><h1>Calendário</h1>${botaoAjuda('calendario')}</div>
    <p class="sub">Veja cada noite em relação à sua meta. Toque em um dia para ver detalhes, editar ou adicionar um registro.</p></div>
  </div>
  <div class="grade grade-cal">
    <section class="card entra cal-card">
      <div class="cal-topo">
        <button class="btn-icone" id="cal-ant" aria-label="Mês anterior">${icone('esq')}</button>
        <h2 id="cal-titulo" aria-live="polite"></h2>
        <button class="btn-icone" id="cal-prox" aria-label="Próximo mês">${icone('dir')}</button>
        <button class="btn btn-fantasma btn-peq" id="cal-hoje">Hoje</button>
      </div>
      <div class="cal-semana" aria-hidden="true">${D.DIAS_CURTOS.map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="cal-grade" id="cal-grade" role="grid"></div>
      <div class="cal-legenda">
        <span><i class="ponto cal-vermelho"></i>Muito abaixo</span><span><i class="ponto cal-amarelo"></i>Abaixo</span>
        <span><i class="ponto cal-verde"></i>Meta atingida</span><span><i class="ponto cal-cinza"></i>Sem registro</span>
      </div>
    </section>
    <aside class="grade cal-lado">
      <section class="card entra" id="cal-total"></section>
      <section class="card entra" id="cal-detalhe"></section>
    </aside>
  </div>`;

  $('#cal-ant', el).onclick = () => mudar(-1);
  $('#cal-prox', el).onclick = () => mudar(1);
  $('#cal-hoje', el).onclick = () => { atual = { a: hoje.a, m: hoje.m }; selecionado = D.hojeISO(); render(); };

  // Gesto de deslizar para trocar o mês (celular)
  const grade = $('#cal-grade', el);
  let x0 = null, y0 = null;
  grade.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  grade.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) mudar(dx < 0 ? 1 : -1);
    x0 = null;
  }, { passive: true });

  grade.addEventListener('click', (e) => { const b = e.target.closest('[data-dia]'); if (b) { selecionado = b.dataset.dia; marcarSel(); detalhe(); } });
  grade.addEventListener('keydown', (e) => {
    const b = e.target.closest('[data-dia]'); if (!b) return;
    const passos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (passos[e.key] === undefined) return;
    e.preventDefault();
    const novo = D.somarDias(b.dataset.dia, passos[e.key]);
    const x = D.lerData(novo);
    selecionado = novo;
    if (x.m !== atual.m || x.a !== atual.a) { atual = { a: x.a, m: x.m }; render(); }
    else { marcarSel(); detalhe(); }
    $(`[data-dia="${novo}"]`, el)?.focus();
  });

  function mudar(n) {
    let m = atual.m + n, a = atual.a;
    if (m < 1) { m = 12; a--; } if (m > 12) { m = 1; a++; }
    atual = { a, m }; selecionado = null;
    grade.classList.remove('desliza-esq', 'desliza-dir'); void grade.offsetWidth;
    grade.classList.add(n > 0 ? 'desliza-esq' : 'desliza-dir');
    render();
  }

  function render() {
    const { a, m } = atual;
    $('#cal-titulo', el).textContent = D.fmtMesAno(a, m).replace(/^./, (c) => c.toUpperCase());
    const meta = C.metaMin();
    const mapa = new Map(registros().map((r) => [r.dataDormir, r]));
    const primeiro = D.paraISO(a, m, 1);
    const offset = D.diaSemana(primeiro);
    const dias = D.diasNoMes(m, a); // 28, 29, 30 ou 31 — nunca fixo
    const hoje = D.hojeISO();
    let html = '';
    for (let i = 0; i < offset; i++) html += '<span class="cal-vazio" aria-hidden="true"></span>';
    for (let d = 1; d <= dias; d++) {
      const iso = D.paraISO(a, m, d);
      const r = mapa.get(iso);
      const ef = r ? C.efetivo(r) : null;
      const cl = r ? C.classificar(ef, meta) : 'sem';
      const dica = r ? `${D.fmtData(iso)}: ${D.fmtDur(ef)} · ${C.ROTULO_CLASSE[cl]}` : `${D.fmtData(iso)}: sem registro`;
      html += `<button type="button" class="cal-dia cal-${COR[cl]}${iso === hoje ? ' hoje' : ''}${iso > hoje ? ' futuro' : ''}" data-dia="${iso}" role="gridcell" aria-label="${esc(dica)}" title="${esc(dica)}" tabindex="${iso === (selecionado || hoje) ? 0 : -1}">
        <span class="cal-num">${d}</span>${r ? `<span class="cal-h">${D.fmtDur(ef, true)}</span>` : ''}</button>`;
    }
    grade.innerHTML = html;
    if (!$('[tabindex="0"]', grade)) grade.querySelector('.cal-dia')?.setAttribute('tabindex', '0');
    marcarSel();
    totalMes();
    detalhe();
  }

  function marcarSel() {
    $$('.cal-dia', grade).forEach((b) => { const s = b.dataset.dia === selecionado; b.classList.toggle('sel', s); b.setAttribute('aria-selected', s); if (s) b.tabIndex = 0; });
  }

  function totalMes() {
    const t = C.totalMes(D.paraISO(atual.a, atual.m, 1));
    const meta = C.metaMin();
    const atingidas = t.lista.filter((r) => C.efetivo(r) >= meta).length;
    $('#cal-total', el).innerHTML = `<div class="card-cab"><h2>${icone('zzz')} Total do mês</h2><span class="pilula">${t.dias} dias${atual.m === 2 && t.dias === 29 ? ' · bissexto' : ''}</span></div>
      ${t.n ? `<div class="total-mes"><b>${D.fmtDur(t.total)}</b><span>${t.n} ${t.n === 1 ? 'noite registrada' : 'noites registradas'} de ${t.dias}</span></div>
      <div class="resumo-grade"><div><small>Média</small><b>${D.fmtDur(t.media, true)}</b></div><div><small>Na meta</small><b>${atingidas}/${t.n}</b></div></div>
      <div class="barra" title="Noites registradas no mês"><div class="barra-valor" style="width:${Math.round((t.n / t.dias) * 100)}%"></div></div>`
      : '<p class="mini">Sem registros neste período.</p>'}`;
  }

  function detalhe() {
    const box = $('#cal-detalhe', el);
    if (!selecionado) { box.innerHTML = `<div class="card-cab"><h2>${icone('calendario')} Detalhes do dia</h2></div><p class="mini">Selecione um dia no calendário.</p>`; return; }
    const r = registros().find((x) => x.dataDormir === selecionado);
    const meta = C.metaMin();
    if (!r) {
      box.innerHTML = `<div class="card-cab"><h2>${icone('calendario')} ${esc(D.fmtDataLonga(selecionado))}</h2></div>
        <p class="mini">Nenhuma noite registrada com início nesta data.</p>
        <a class="btn btn-primario" href="#registrar?data=${selecionado}">${icone('plus')} Adicionar registro</a>`;
      return;
    }
    const ef = C.efetivo(r), diff = ef - meta, cl = C.classificar(ef, meta);
    box.innerHTML = `<div class="card-cab"><h2>${icone('lua')} ${esc(D.fmtDataLonga(selecionado))}</h2><span class="pilula ${COR[cl] === 'cinza' ? '' : COR[cl]}">${C.ROTULO_CLASSE[cl]}</span></div>
      <div class="det-grade">
        <div><small>Dormiu</small><b>${r.horaDormir}</b></div>
        <div><small>Acordou</small><b>${r.horaAcordar}${r.dataAcordar !== r.dataDormir ? ` <i class="muted">${D.fmtDataCurta(r.dataAcordar)}</i>` : ''}</b></div>
        <div><small>Duração do sono</small><b>${D.fmtDur(ef)}</b></div>
        <div><small>Meta diária</small><b>${D.fmtDur(meta)}</b></div>
        <div><small>Diferença</small><b class="cl-${cl}">${diff >= 0 ? '+' : ''}${D.fmtDur(diff)}</b></div>
        <div><small>Ao acordar</small><b>${esc(C.rotuloSensacao(r.sensacao))}</b></div>
      </div>
      ${r.obs ? `<p class="mini hist-obs">“${esc(r.obs)}”</p>` : ''}
      <a class="btn btn-sec" href="#registrar?id=${r.id}">${icone('editar')} Editar registro</a>`;
  }

  render();
}
