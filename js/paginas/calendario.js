/* Calendário do sono: visão por mês ou por ano, com saltos para qualquer mês, ano ou data.
   Fevereiro tem 29 dias em anos bissextos (calculado, nunca fixo). */
import * as D from '../datas.js';
import * as C from '../calculos.js';
import { registros } from '../armazenamento.js';
import { icone } from '../icones.js';
import { $, $$, esc, botaoAjuda } from '../ui.js';

let atual = null; // {a, m}
let visao = 'mes';
let selecionado = null;

const COR = { 'muito-abaixo': 'vermelho', abaixo: 'amarelo', dentro: 'verde', acima: 'verde', sem: 'cinza' };
const MESES = D.NOMES_MESES.map((n) => n[0].toUpperCase() + n.slice(1));

export function montar(el, params) {
  const hoje = D.lerData(D.hojeISO());
  const lista = registros();
  const ini = D.lerData(D.INAUGURACAO); // o calendário começa na inauguração do site
  const anoMin = ini.a;
  void lista;
  const anoMax = hoje.a + 1;
  visao = 'mes';
  if (params.mes && /^\d{4}-\d{2}$/.test(params.mes)) { const [a, m] = params.mes.split('-').map(Number); if (m >= 1 && m <= 12) atual = { a, m }; }
  if (params.ano && /^\d{4}$/.test(params.ano)) { atual = { a: +params.ano, m: atual?.m || 1 }; visao = 'ano'; }
  if (params.data && D.dataValida(params.data)) { const x = D.lerData(params.data); atual = { a: x.a, m: x.m }; }
  if (!atual) atual = { a: hoje.a, m: hoje.m };
  if (atual.a < ini.a || (atual.a === ini.a && atual.m < ini.m)) atual = { a: ini.a, m: ini.m };
  selecionado = params.data && D.dataValida(params.data) && params.data >= D.INAUGURACAO ? params.data : null;

  const anos = []; for (let a = anoMax; a >= anoMin; a--) anos.push(a);

  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><div class="cab-titulo"><h1>Calendário</h1>${botaoAjuda('calendario')}</div>
    <p class="sub">Cada quadrado é uma noite, colorida conforme sua meta. Escolha o mês e o ano para ver qualquer período desde a inauguração do site (${D.INAUGURACAO_BR}), ou veja o ano inteiro de uma vez.</p></div>
  </div>
  <div class="card entra cal-barra">
    <div class="segmentos" role="tablist" aria-label="Tipo de visualização">
      <button type="button" role="tab" data-visao="mes">Mês</button><button type="button" role="tab" data-visao="ano">Ano inteiro</button>
    </div>
    <div class="cal-saltos">
      <label class="campo campo-inline" id="wrap-mes"><span class="rotulo">Mês</span><select id="sel-mes">${MESES.map((n, i) => `<option value="${i + 1}">${n}</option>`).join('')}</select></label>
      <label class="campo campo-inline"><span class="rotulo">Ano</span><select id="sel-ano">${anos.map((a) => `<option value="${a}">${a}</option>`).join('')}</select></label>
      <label class="campo campo-inline"><span class="rotulo">Ir para a data</span><input type="date" id="sel-data" min="${D.INAUGURACAO}" max="${D.somarDias(D.hojeISO(), 366)}"></label>
      <button type="button" class="btn btn-sec btn-peq" id="cal-hoje">Hoje</button>
    </div>
    <div class="cal-atalhos" aria-label="Atalhos">
      <span class="mini">Atalhos:</span>
      <button type="button" class="chip" data-voltar="1">Mês passado</button>
      <button type="button" class="chip" data-voltar="6">6 meses atrás</button>
      <button type="button" class="chip" data-voltar="12">1 ano atrás</button>
    </div>
  </div>
  <div class="grade grade-cal">
    <section class="card entra cal-card">
      <div class="cal-topo">
        <button class="btn-icone" id="cal-ant" aria-label="Anterior">${icone('esq')}</button>
        <h2 id="cal-titulo" aria-live="polite"></h2>
        <button class="btn-icone" id="cal-prox" aria-label="Próximo">${icone('dir')}</button>
      </div>
      <div id="cal-corpo"></div>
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

  const corpo = $('#cal-corpo', el);
  const selMes = $('#sel-mes', el), selAno = $('#sel-ano', el), selData = $('#sel-data', el);

  $('#cal-ant', el).onclick = () => mudar(-1);
  $('#cal-prox', el).onclick = () => mudar(1);
  $('#cal-hoje', el).onclick = () => { atual = { a: hoje.a, m: hoje.m }; visao = 'mes'; selecionado = D.hojeISO(); render(); };
  selMes.onchange = () => { atual = { ...atual, m: +selMes.value }; selecionado = null; render(); };
  selAno.onchange = () => { atual = { ...atual, a: +selAno.value }; selecionado = null; render(); };
  selData.onchange = () => { if (!D.dataValida(selData.value)) return; if (selData.value < D.INAUGURACAO) selData.value = D.INAUGURACAO; const x = D.lerData(selData.value); atual = { a: x.a, m: x.m }; visao = 'mes'; selecionado = selData.value; render(); };
  $$('[data-visao]', el).forEach((b) => (b.onclick = () => { visao = b.dataset.visao; render(); }));
  $$('[data-voltar]', el).forEach((b) => (b.onclick = () => {
    const iso = D.somarMeses(D.paraISO(hoje.a, hoje.m, 1), -Number(b.dataset.voltar));
    const x = D.lerData(iso); atual = { a: x.a, m: x.m }; visao = 'mes'; selecionado = null; render();
  }));
  const antesIni = (a, m) => a < ini.a || (a === ini.a && m < ini.m);

  // Gesto de deslizar (celular)
  let x0 = null, y0 = null;
  corpo.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  corpo.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) mudar(dx < 0 ? 1 : -1);
    x0 = null;
  }, { passive: true });

  corpo.addEventListener('click', (e) => {
    const mes = e.target.closest('[data-abrir-mes]');
    if (mes) { const [a, m] = mes.dataset.abrirMes.split('-').map(Number); atual = { a, m }; visao = 'mes'; selecionado = null; render(); return; }
    const b = e.target.closest('[data-dia]');
    if (b) { selecionado = b.dataset.dia; marcarSel(); detalhe(); if (window.matchMedia('(max-width: 1099px)').matches) $('#cal-detalhe', el).scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
  });
  corpo.addEventListener('keydown', (e) => {
    const b = e.target.closest('.cal-grade [data-dia]'); if (!b) return;
    const passos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (passos[e.key] === undefined) return;
    e.preventDefault();
    const novo = D.somarDias(b.dataset.dia, passos[e.key]);
    if (novo < D.INAUGURACAO) return;
    const x = D.lerData(novo);
    selecionado = novo;
    if (x.m !== atual.m || x.a !== atual.a) { atual = { a: x.a, m: x.m }; render(); } else { marcarSel(); detalhe(); }
    $(`.cal-grade [data-dia="${novo}"]`, el)?.focus();
  });

  function mudar(n) {
    if (visao === 'ano') { if (atual.a + n < ini.a) return; atual = { ...atual, a: atual.a + n }; }
    else { let m = atual.m + n, a = atual.a; if (m < 1) { m = 12; a--; } if (m > 12) { m = 1; a++; } if (antesIni(a, m)) return; atual = { a, m }; }
    selecionado = null;
    corpo.classList.remove('desliza-esq', 'desliza-dir'); void corpo.offsetWidth;
    corpo.classList.add(n > 0 ? 'desliza-esq' : 'desliza-dir');
    render();
  }

  function sincronizarControles() {
    if (![...selAno.options].some((o) => +o.value === atual.a)) selAno.insertAdjacentHTML('beforeend', `<option value="${atual.a}">${atual.a}</option>`);
    if (visao === 'mes' && antesIni(atual.a, atual.m)) atual = { a: ini.a, m: ini.m };
    [...selMes.options].forEach((o) => { o.disabled = antesIni(atual.a, +o.value); });
    selMes.value = atual.m; selAno.value = atual.a;
    $('#cal-ant', el).disabled = visao === 'ano' ? atual.a <= ini.a : antesIni(atual.m === 1 ? atual.a - 1 : atual.a, atual.m === 1 ? 12 : atual.m - 1);
    $$('[data-voltar]', el).forEach((b) => { const x = D.lerData(D.somarMeses(D.paraISO(hoje.a, hoje.m, 1), -Number(b.dataset.voltar))); b.hidden = antesIni(x.a, x.m); });
    $('.cal-atalhos', el).hidden = $$('[data-voltar]', el).every((b) => b.hidden);
    $('#wrap-mes', el).hidden = visao === 'ano';
    $$('[data-visao]', el).forEach((b) => b.setAttribute('aria-selected', b.dataset.visao === visao));
    $('#cal-ant', el).setAttribute('aria-label', visao === 'ano' ? 'Ano anterior' : 'Mês anterior');
    $('#cal-prox', el).setAttribute('aria-label', visao === 'ano' ? 'Próximo ano' : 'Próximo mês');
    history.replaceState(null, '', visao === 'ano' ? `#calendario?ano=${atual.a}` : `#calendario?mes=${atual.a}-${String(atual.m).padStart(2, '0')}`);
  }

  function render() {
    sincronizarControles();
    if (visao === 'ano') { renderAno(); totalAno(); } else { renderMes(); totalMes(); }
    detalhe();
  }

  function infoNoite(iso, mapa, meta) {
    const r = mapa.get(iso);
    const ef = r ? C.efetivo(r) : null;
    const cl = r ? C.classificar(ef, meta) : 'sem';
    return { r, ef, cl };
  }

  function renderMes() {
    const { a, m } = atual;
    $('#cal-titulo', el).textContent = `${MESES[m - 1]} de ${a}`;
    const meta = C.metaMin();
    const mapa = new Map(C.dias().map((r) => [r.dataDormir, r]));
    const offset = D.diaSemana(D.paraISO(a, m, 1));
    const dias = D.diasNoMes(m, a);
    const hojeIso = D.hojeISO();
    let html = `<div class="cal-semana" aria-hidden="true">${D.DIAS_CURTOS.map((d) => `<span>${d}</span>`).join('')}</div><div class="cal-grade">`;
    for (let i = 0; i < offset; i++) html += '<span class="cal-vazio" aria-hidden="true"></span>';
    for (let d = 1; d <= dias; d++) {
      const iso = D.paraISO(a, m, d);
      const { r, ef, cl } = infoNoite(iso, mapa, meta);
      const nC = r ? C.resumoCochilos([r]).n : 0;
      const dica = r ? `${D.fmtData(iso)}: ${D.fmtDur(ef)}${nC ? ` com ${nC} ${nC === 1 ? 'cochilo' : 'cochilos'}` : ''} · ${C.ROTULO_CLASSE[cl]}` : `${D.fmtData(iso)}: sem registro`;
      if (iso < D.INAUGURACAO) { html += `<span class="cal-dia cal-antes" aria-hidden="true" title="Antes da inauguração do site"><span class="cal-num">${d}</span></span>`; continue; }
      html += `<button type="button" class="cal-dia cal-${COR[cl]}${iso === hojeIso ? ' hoje' : ''}${iso > hojeIso ? ' futuro' : ''}" data-dia="${iso}" aria-label="${esc(dica)}" title="${esc(dica)}" tabindex="${iso === (selecionado || hojeIso) ? 0 : -1}">
        <span class="cal-num">${d}</span>${r ? `<span class="cal-h">${D.fmtDur(ef, true)}${nC ? '<i class="cal-coch" aria-hidden="true">+z</i>' : ''}</span>` : ''}</button>`;
    }
    corpo.innerHTML = html + '</div>';
    const grade = $('.cal-grade', corpo);
    if (!$('[tabindex="0"]', grade)) grade.querySelector('.cal-dia')?.setAttribute('tabindex', '0');
    marcarSel();
  }

  function renderAno() {
    const { a } = atual;
    $('#cal-titulo', el).textContent = `Ano de ${a}`;
    const meta = C.metaMin();
    const mapa = new Map(C.dias().map((r) => [r.dataDormir, r]));
    const hojeIso = D.hojeISO();
    let html = '<div class="cal-ano">';
    for (let m = 1; m <= 12; m++) {
      const offset = D.diaSemana(D.paraISO(a, m, 1));
      const dias = D.diasNoMes(m, a);
      let n = 0, cel = '';
      for (let i = 0; i < offset; i++) cel += '<i class="ca-vazio"></i>';
      for (let d = 1; d <= dias; d++) {
        const iso = D.paraISO(a, m, d);
        const { r, ef, cl } = infoNoite(iso, mapa, meta);
        if (r) n++;
        if (iso < D.INAUGURACAO) { cel += '<i class="ca-d ca-antes"></i>'; continue; }
        cel += `<i class="ca-d cal-${COR[cl]}${iso === hojeIso ? ' hoje' : ''}${iso > hojeIso ? ' futuro' : ''}" title="${D.fmtData(iso)}${r ? ': ' + D.fmtDur(ef) : ''}"></i>`;
      }
      if (antesIni(a, m)) { html += `<div class="ca-mes ca-mes-antes" aria-hidden="true"><span class="ca-nome">${MESES[m - 1]}<small>antes do site</small></span><span class="ca-grade">${cel}</span></div>`; continue; }
      html += `<button type="button" class="ca-mes" data-abrir-mes="${a}-${m}" aria-label="Abrir ${MESES[m - 1]} de ${a}: ${n} ${n === 1 ? 'noite registrada' : 'noites registradas'}">
        <span class="ca-nome">${MESES[m - 1]}<small>${n ? n + (n === 1 ? ' noite' : ' noites') : '—'}</small></span><span class="ca-grade">${cel}</span></button>`;
    }
    corpo.innerHTML = html + '</div><p class="mini cal-ano-dica">Toque em um mês para abri-lo.</p>';
  }

  function marcarSel() {
    $$('.cal-grade .cal-dia', corpo).forEach((b) => { const s = b.dataset.dia === selecionado; b.classList.toggle('sel', s); b.setAttribute('aria-pressed', s); if (s) b.tabIndex = 0; });
  }

  function totalMes() {
    const t = C.totalMes(D.paraISO(atual.a, atual.m, 1));
    const meta = C.metaMin();
    const atingidas = t.lista.filter((r) => C.efetivo(r) >= meta).length;
    $('#cal-total', el).innerHTML = `<div class="card-cab"><h2>${icone('zzz')} Resumo de ${MESES[atual.m - 1].toLowerCase()}</h2><span class="pilula">${t.dias} dias${atual.m === 2 && t.dias === 29 ? ' · bissexto' : ''}</span></div>
      ${t.n ? `<div class="total-mes"><b>${D.fmtDur(t.total)}</b><span>de sono somado em ${t.n} ${t.n === 1 ? 'noite registrada' : 'noites registradas'} (de ${t.dias})</span></div>
      <div class="resumo-grade"><div><small>Média por noite</small><b>${D.fmtDur(t.media, true)}</b></div><div><small>Noites na meta</small><b>${atingidas} de ${t.n}</b></div></div>
      <div class="barra" title="Noites registradas no mês"><div class="barra-valor" style="width:${Math.round((t.n / t.dias) * 100)}%"></div></div>`
      : '<p class="mini">Nenhuma noite registrada neste mês.</p>'}`;
  }

  function totalAno() {
    const { a } = atual;
    const meta = C.metaMin();
    const doAno = C.dias().filter((r) => r.dataDormir.startsWith(a + '-'));
    const box = $('#cal-total', el);
    if (!doAno.length) { box.innerHTML = `<div class="card-cab"><h2>${icone('zzz')} Resumo de ${a}</h2></div><p class="mini">Nenhuma noite registrada neste ano.</p>`; return; }
    const efs = doAno.map(C.efetivo);
    const total = efs.reduce((s, x) => s + x, 0);
    const naMeta = efs.filter((x) => x >= meta).length;
    const porMes = new Map();
    doAno.forEach((r, i) => { const m = +r.dataDormir.slice(5, 7); const v = porMes.get(m) || { s: 0, n: 0 }; v.s += efs[i]; v.n++; porMes.set(m, v); });
    let melhor = null; porMes.forEach((v, m) => { const md = v.s / v.n; if (!melhor || md > melhor.md) melhor = { m, md }; });
    const diasAno = D.diasNoAno(a);
    box.innerHTML = `<div class="card-cab"><h2>${icone('zzz')} Resumo de ${a}</h2><span class="pilula">${diasAno} dias${diasAno === 366 ? ' · bissexto' : ''}</span></div>
      <div class="total-mes"><b>${D.fmtDur(total)}</b><span>de sono somado em ${doAno.length} ${doAno.length === 1 ? 'noite registrada' : 'noites registradas'}</span></div>
      <div class="resumo-grade"><div><small>Média por noite</small><b>${D.fmtDur(Math.round(total / doAno.length), true)}</b></div><div><small>Noites na meta</small><b>${Math.round((naMeta / doAno.length) * 100)}%</b></div>
      <div><small>Melhor mês (média)</small><b>${MESES[melhor.m - 1]}</b></div><div><small>Meses com registro</small><b>${porMes.size} de 12</b></div></div>`;
  }

  function detalhe() {
    const box = $('#cal-detalhe', el);
    if (visao === 'ano') { box.hidden = true; return; }
    box.hidden = false;
    if (!selecionado) { box.innerHTML = `<div class="card-cab"><h2>${icone('calendario')} Detalhes do dia</h2></div><p class="mini">Toque em um dia do calendário para ver os detalhes daquela noite.</p>`; return; }
    const r = C.dias().find((x) => x.dataDormir === selecionado);
    const meta = C.metaMin();
    const podeRegistrar = selecionado <= D.hojeISO();
    const btCochilo = podeRegistrar ? `<a class="btn btn-sec" href="#registrar?data=${selecionado}&tipo=cochilo">${icone('zzz')} Registrar cochilo</a>` : '';
    if (!r) {
      box.innerHTML = `<div class="card-cab"><h2>${icone('calendario')} ${esc(D.fmtDataLonga(selecionado))}</h2></div>
        <p class="mini">Nenhuma noite ou cochilo registrado com início nesta data.</p>
        ${podeRegistrar ? `<div class="form-acoes"><a class="btn btn-primario" href="#registrar?data=${selecionado}">${icone('plus')} Registrar esta noite</a>${btCochilo}</div>` : ''}`;
      return;
    }
    if (r.itens) {
      // Dia com cochilos: total do dia + cada registro.
      const ef = C.efetivo(r), diff = ef - meta, cl = C.classificar(ef, meta);
      box.innerHTML = `<div class="card-cab"><h2>${icone('lua')} ${esc(D.fmtDataLonga(selecionado))}</h2><span class="pilula ${COR[cl] === 'cinza' ? '' : COR[cl]}">${C.ROTULO_CLASSE[cl]}</span></div>
      <div class="det-grade">
        <div><small>Sono no dia</small><b>${D.fmtDur(ef)}</b></div>
        <div><small>Noite</small><b>${r.noite ? D.fmtDur(r.minNoite) : '—'}</b></div>
        <div><small>Cochilos</small><b>${D.fmtDur(r.minCochilos)}</b></div>
        <div><small>Sua meta</small><b>${D.fmtDur(meta)}</b></div>
        <div><small>Diferença</small><b class="cl-${cl}">${diff >= 0 ? '+' : '−'}${D.fmtDur(Math.abs(diff))}</b></div>
        <div><small>Ao acordar</small><b>${esc(C.rotuloSensacao(r.noite ? r.noite.sensacao : null))}</b></div>
      </div>
      <ul class="hist">${r.itens.map((x) => `<li class="hist-item"><span class="hist-cor ${C.ehCochilo(x) ? 'cl-bg-cochilo' : 'cl-bg-' + C.classificar(C.efetivo(x), meta)}" aria-hidden="true"></span>
        <div class="hist-info"><b>${C.rotuloTipo(x)}</b><span class="mini">${x.horaDormir} → ${x.horaAcordar}${x.obs ? ` · “${esc(x.obs)}”` : ''}</span></div>
        <b class="hist-dur">${D.fmtDur(C.efetivo(x), true)}</b>
        <div class="hist-acoes"><a class="btn-icone" href="#registrar?id=${x.id}" aria-label="Editar ${C.rotuloTipo(x).toLowerCase()} das ${x.horaDormir}" title="Editar">${icone('editar')}</a></div></li>`).join('')}</ul>
      ${podeRegistrar ? `<div class="form-acoes">${r.noite ? '' : `<a class="btn btn-primario" href="#registrar?data=${selecionado}">${icone('plus')} Registrar a noite</a>`}${btCochilo}</div>` : ''}`;
      return;
    }
    const ef = C.efetivo(r), diff = ef - meta, cl = C.classificar(ef, meta);
    box.innerHTML = `<div class="card-cab"><h2>${icone('lua')} ${esc(D.fmtDataLonga(selecionado))}</h2><span class="pilula ${COR[cl] === 'cinza' ? '' : COR[cl]}">${C.ROTULO_CLASSE[cl]}</span></div>
      <div class="det-grade">
        <div><small>Deitou</small><b>${r.horaDormir}</b></div>
        <div><small>Acordou</small><b>${r.horaAcordar}${r.dataAcordar !== r.dataDormir ? ` <i class="muted">${D.fmtDataCurta(r.dataAcordar)}</i>` : ''}</b></div>
        <div><small>Sono estimado</small><b>${D.fmtDur(ef)}</b></div>
        <div><small>Sua meta</small><b>${D.fmtDur(meta)}</b></div>
        <div><small>Diferença</small><b class="cl-${cl}">${diff >= 0 ? '+' : '−'}${D.fmtDur(Math.abs(diff))}</b></div>
        <div><small>Ao acordar</small><b>${esc(C.rotuloSensacao(r.sensacao))}</b></div>
      </div>
      ${r.obs ? `<p class="mini hist-obs">“${esc(r.obs)}”</p>` : ''}
      <div class="form-acoes"><a class="btn btn-sec" href="#registrar?id=${r.id}">${icone('editar')} Editar registro</a>${btCochilo}</div>`;
  }

  render();
}
