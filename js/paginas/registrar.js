/* Registrar sono (qualquer data) + histórico com pesquisa, edição e exclusão. */
import * as D from '../datas.js';
import * as C from '../calculos.js';
import { registros, registroPorId, registroPorData, registrosDoDia, salvarRegistro, excluirRegistro, metas } from '../armazenamento.js';
import { icone } from '../icones.js';
import { esc, $, $$, aviso, confirmar, celebrar, debounce, botaoAjuda, vazio } from '../ui.js';

const POR_PAGINA = 20;
let estado;

export function montar(el, params) {
  const m = metas();
  const ag = D.agora();
  estado = { editando: null, acordarManual: false, ordem: 'recentes', limite: POR_PAGINA, filtroData: '', filtroTxt: '' };

  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><div class="cab-titulo"><h1>Registrar sono</h1>${botaoAjuda('registrar')}</div>
    <p class="sub">Registre noites e cochilos, inclusive de dias anteriores. Cada dia tem uma noite e quantos cochilos quiser, sempre pela data em que você deitou.</p></div>
  </div>
  <div class="grade grade-reg">
    <form class="card entra" id="form-reg" novalidate>
      <div class="card-cab"><h2 id="form-tit">${icone('registrar')} Nova noite</h2><button type="button" class="btn btn-fantasma btn-peq" id="cancelar-ed" hidden>Cancelar edição</button></div>
      <fieldset class="bloco"><legend>O que você quer registrar?</legend>
        <div class="tipo-sono" role="radiogroup" aria-label="Tipo de sono">
          <label class="sens"><input type="radio" name="tipo" value="noite" checked><span>${icone('lua')} Noite</span></label>
          <label class="sens"><input type="radio" name="tipo" value="cochilo"><span>${icone('zzz')} Cochilo</span></label>
        </div>
        <span class="dica" id="dica-tipo">A noite é o sono principal do dia. Cochilos somam ao sono do mesmo dia.</span></fieldset>
      <fieldset class="bloco"><legend>Quando foi dormir</legend>
        <div class="linha-campos">
          <div class="campo"><label for="f-dd">Data em que foi dormir</label><input type="date" id="f-dd" required min="${D.INAUGURACAO}" max="${D.somarDias(ag.data, 1)}"><span class="dica">O dia em que você deitou. Dormiu depois da meia-noite? Use o dia novo (ex.: deitou 00:30 de sexta → sexta).</span></div>
          <div class="campo"><label for="f-hd">Horário em que foi dormir</label><input type="time" id="f-hd" required><span class="dica">A hora em que deitou para dormir (não precisa ser exata).</span></div>
        </div></fieldset>
      <fieldset class="bloco"><legend>Quando acordou</legend>
        <div class="linha-campos">
          <div class="campo"><label for="f-da">Data em que acordou</label><input type="date" id="f-da" required min="${D.INAUGURACAO}"><span class="dica" id="dica-da">Preenchida sozinha: se acordou depois da meia-noite, vira o dia seguinte. Só mude se dormiu mais de um dia.</span></div>
          <div class="campo"><label for="f-ha">Horário em que acordou</label><input type="time" id="f-ha" required><span class="dica">A hora em que acordou de vez, ex.: quando o despertador tocou.</span></div>
        </div></fieldset>
      <fieldset class="bloco"><legend><span id="leg-durante">Durante a noite</span> <span class="muted">(opcional)</span></legend><p class="bloco-expl">Não lembra? Pode deixar em branco — o sono será calculado só pelos horários.</p>
        <div class="linha-campos">
          <div class="campo"><label for="f-lat">Tempo para pegar no sono (min)</label><input type="number" id="f-lat" inputmode="numeric" min="0" max="600" step="1" placeholder="ex.: 15"><span class="dica">Quanto tempo ficou deitado até adormecer. É descontado do sono.</span></div>
          <div class="campo"><label for="f-desp">Vezes que acordou</label><input type="number" id="f-desp" inputmode="numeric" min="0" max="50" step="1" placeholder="ex.: 1"><span class="dica">Quantas vezes acordou no meio da noite (ir ao banheiro conta).</span></div>
          <div class="campo"><label for="f-acord">Tempo acordado no total (min)</label><input type="number" id="f-acord" inputmode="numeric" min="0" max="900" step="1" placeholder="ex.: 10"><span class="dica">Somando todas as vezes, quanto tempo ficou acordado. Também é descontado.</span></div>
        </div></fieldset>
      <fieldset class="bloco"><legend>Como se sentiu ao acordar <span class="muted">(opcional)</span></legend><p class="bloco-expl">Toque na opção que mais combina. Ajuda a perceber se você descansa bem.</p>
        <div class="sensacoes" role="radiogroup" aria-label="Como se sentiu ao acordar">
          ${C.SENSACOES.map((s) => `<label class="sens"><input type="radio" name="sens" value="${s.v}"><span><i class="sens-n">${s.v}</i>${s.rotulo}</span></label>`).join('')}
        </div></fieldset>
      <div class="campo"><label for="f-obs">Observações <span class="muted">(opcional)</span></label><textarea id="f-obs" maxlength="500" placeholder="Ex.: tomei café à noite, dia de muito estresse…"></textarea></div>
      <div class="previa" id="previa" aria-live="polite"></div>
      <div class="erros" id="erros" role="alert"></div>
      <div class="form-acoes">
        <button type="submit" class="btn btn-primario" id="salvar">${icone('check')} Salvar registro</button>
        <button type="button" class="btn btn-fantasma" id="limpar-form">Limpar</button>
      </div>
    </form>

    <section class="card entra" id="historico">
      <div class="card-cab"><h2>${icone('livro')} Histórico</h2><span class="pilula" id="hist-qtd"></span></div>
      <div class="hist-filtros">
        <div class="campo"><label for="h-data">Pesquisar por data</label><input type="date" id="h-data" min="${D.INAUGURACAO}"></div>
        <div class="campo"><label for="h-txt">Texto ou dd/mm</label><input type="search" id="h-txt" placeholder="ex.: 07/12 ou café"></div>
        <div class="campo"><label for="h-ord">Ordem</label><select id="h-ord"><option value="recentes">Mais recentes primeiro</option><option value="antigos">Mais antigos primeiro</option></select></div>
      </div>
      <div id="hist-lista"></div>
    </section>
  </div>`;

  const f = (id) => $('#' + id, el);
  const tipoAtual = () => ($('input[name="tipo"]:checked', el) || {}).value === 'cochilo' ? 'cochilo' : 'noite';
  const marcarTipo = (t) => { $$('input[name="tipo"]', el).forEach((x) => (x.checked = x.value === t)); textosTipo(); };
  function textosTipo() {
    const c = tipoAtual() === 'cochilo';
    if (!estado.editando) f('form-tit').innerHTML = `${icone('registrar')} ${c ? 'Novo cochilo' : 'Nova noite'}`;
    f('leg-durante').textContent = c ? 'Durante o cochilo' : 'Durante a noite';
    f('salvar').innerHTML = `${icone('check')} ${c ? 'Salvar cochilo' : 'Salvar registro'}`;
  }
  const preencherNovo = (data, tipo = 'noite') => {
    estado.editando = null; estado.acordarManual = false;
    marcarTipo(tipo);
    const dd = D.naoAntesDaInauguracao(data && D.dataValida(data) ? data : tipo === 'cochilo' ? ag.data : (ag.h < 14 ? D.somarDias(ag.data, -1) : ag.data));
    f('f-dd').value = dd;
    if (tipo === 'cochilo') { f('f-hd').value = '14:00'; f('f-ha').value = '14:30'; }
    else { f('f-hd').value = m.horaDormir; f('f-ha').value = m.horaAcordar; }
    f('f-lat').value = ''; f('f-desp').value = ''; f('f-acord').value = ''; f('f-obs').value = '';
    $$('input[name="sens"]', el).forEach((r) => (r.checked = false));
    ajustarDataAcordar(true);
    textosTipo();
    f('cancelar-ed').hidden = true;
    f('erros').innerHTML = '';
    previa();
  };
  const preencherEdicao = (r) => {
    estado.editando = r; estado.acordarManual = true;
    marcarTipo(C.ehCochilo(r) ? 'cochilo' : 'noite');
    f('f-dd').value = r.dataDormir; f('f-hd').value = r.horaDormir; f('f-da').value = r.dataAcordar; f('f-ha').value = r.horaAcordar;
    f('f-lat').value = r.latencia ?? ''; f('f-desp').value = r.despertares ?? ''; f('f-acord').value = r.tempoAcordado ?? ''; f('f-obs').value = r.obs || '';
    $$('input[name="sens"]', el).forEach((x) => (x.checked = +x.value === r.sensacao));
    f('form-tit').innerHTML = `${icone('editar')} Editando ${C.ehCochilo(r) ? 'o cochilo' : 'a noite'} de ${D.fmtData(r.dataDormir)}`;
    f('cancelar-ed').hidden = false;
    f('erros').innerHTML = '';
    previa();
  };

  function ajustarDataAcordar(forcar) {
    if (estado.acordarManual && !forcar) return;
    const dd = f('f-dd').value, hd = D.lerHora(f('f-hd').value), ha = D.lerHora(f('f-ha').value);
    if (!D.dataValida(dd) || hd === null || ha === null) return;
    f('f-da').value = ha <= hd ? D.somarDias(dd, 1) : dd;
  }

  function lerForm() {
    const sens = $('input[name="sens"]:checked', el);
    return {
      id: estado.editando ? estado.editando.id : undefined,
      tipo: tipoAtual(),
      dataDormir: f('f-dd').value, horaDormir: f('f-hd').value, dataAcordar: f('f-da').value, horaAcordar: f('f-ha').value,
      latencia: f('f-lat').value, despertares: f('f-desp').value, tempoAcordado: f('f-acord').value,
      sensacao: sens ? +sens.value : null, obs: f('f-obs').value.trim(),
      demo: estado.editando ? estado.editando.demo : false, criadoEm: estado.editando ? estado.editando.criadoEm : undefined,
    };
  }

  function previa() {
    const r = lerForm();
    const box = f('previa');
    if (!D.dataValida(r.dataDormir) || !D.dataValida(r.dataAcordar) || !D.horaValida(r.horaDormir) || !D.horaValida(r.horaAcordar)) {
      box.innerHTML = '<p class="mini">Preencha datas e horários válidos para ver o cálculo.</p>'; return;
    }
    const cama = D.duracaoMin(r.dataDormir, r.horaDormir, r.dataAcordar, r.horaAcordar);
    if (cama <= 0 || cama > 1440) { box.innerHTML = '<p class="mini erro-txt">O horário de acordar precisa ser depois do horário de dormir (máx. 24h).</p>'; return; }
    const desc = (+r.latencia || 0) + (+r.tempoAcordado || 0);
    const ef = cama - desc;
    const meta = C.metaMin();
    if (r.tipo === 'cochilo') {
      // O cochilo soma ao sono do dia: mostra o total do dia com ele.
      const outros = registrosDoDia(r.dataDormir).filter((x) => x.id !== r.id);
      const totalDia = outros.reduce((a, x) => a + C.efetivo(x), 0) + ef;
      const clD = C.classificar(totalDia);
      box.innerHTML = `<div class="previa-grade">
      <div><small>Cochilo</small><b class="destaque">${D.fmtDur(ef)}</b></div>
      <div><small>Sono total do dia</small><b>${D.fmtDur(totalDia)}</b></div>
      <div><small>Em relação à meta (${D.fmtDur(meta, true)})</small><b class="cl-${clD}">${totalDia >= meta ? '+' : ''}${D.fmtDur(totalDia - meta)}</b></div>
    </div>
    <p class="mini">${D.fmtDataLonga(r.dataDormir)} ${r.horaDormir} → ${r.horaAcordar}. ${outros.length ? `Soma com ${outros.length === 1 ? 'o outro registro' : `os outros ${outros.length} registros`} do dia.` : 'Ainda não há outro registro nesse dia.'}</p>`;
      return;
    }
    const cl = C.classificar(ef);
    box.innerHTML = `<div class="previa-grade">
      <div><small>Na cama</small><b>${D.fmtDur(cama)}</b></div>
      <div><small>Sono efetivo estimado</small><b class="destaque">${D.fmtDur(ef)}</b></div>
      <div><small>Em relação à meta (${D.fmtDur(meta, true)})</small><b class="cl-${cl}">${ef >= meta ? '+' : ''}${D.fmtDur(ef - meta)}</b></div>
    </div>
    <p class="mini">${D.fmtDataLonga(r.dataDormir)} ${r.horaDormir} → ${D.fmtDataLonga(r.dataAcordar)} ${r.horaAcordar}.
    ${desc ? `Descontados ${D.fmtDur(desc)} (para adormecer e acordado).` : 'Sem descontos informados: o sono efetivo é igual ao tempo na cama.'}</p>`;
  }

  ['f-dd', 'f-hd', 'f-ha'].forEach((id) => f(id).addEventListener('input', () => { ajustarDataAcordar(); previa(); }));
  f('f-da').addEventListener('input', () => { estado.acordarManual = true; previa(); });
  ['f-lat', 'f-acord', 'f-desp'].forEach((id) => f(id).addEventListener('input', previa));
  $$('input[name="tipo"]', el).forEach((x) => x.addEventListener('change', () => {
    // Novo registro: troca os horários sugeridos para combinar com o tipo.
    if (!estado.editando) {
      const c = tipoAtual() === 'cochilo';
      if (c && f('f-hd').value === m.horaDormir && f('f-ha').value === m.horaAcordar) { f('f-hd').value = '14:00'; f('f-ha').value = '14:30'; ajustarDataAcordar(true); }
      else if (!c && f('f-hd').value === '14:00' && f('f-ha').value === '14:30') { f('f-hd').value = m.horaDormir; f('f-ha').value = m.horaAcordar; ajustarDataAcordar(true); }
    }
    textosTipo(); previa();
  }));
  f('limpar-form').addEventListener('click', () => preencherNovo());
  f('cancelar-ed').addEventListener('click', () => { preencherNovo(); history.replaceState(null, '', '#registrar'); });

  f('form-reg').addEventListener('submit', async (e) => {
    e.preventDefault();
    const dados = lerForm();
    const antes = C.indicadores();
    const mediaAntes = antes.semana.media;
    const res = salvarRegistro(dados);
    if (!res.ok) {
      if (res.duplicado) {
        const comoCochilo = await confirmar({ titulo: 'Esse dia já tem uma noite', texto: `Já existe a noite de ${D.fmtData(res.duplicado.dataDormir)} (${res.duplicado.horaDormir} → ${res.duplicado.horaAcordar}). Cada dia tem uma noite. Foi um cochilo? Salve como cochilo, ou edite a noite existente.`, ok: 'Salvar como cochilo', cancelar: 'Editar noite existente' });
        if (comoCochilo) { marcarTipo('cochilo'); f('form-reg').requestSubmit(); }
        else if (comoCochilo === false) preencherEdicao(res.duplicado);
        return;
      }
      f('erros').innerHTML = `<ul>${res.erros.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
      return;
    }
    const ef = C.efetivo(res.registro);
    aviso(res.editado ? 'Registro atualizado. Indicadores recalculados.' : `${C.ehCochilo(res.registro) ? 'Cochilo' : 'Noite'} de ${D.fmtData(res.registro.dataDormir)} registrad${C.ehCochilo(res.registro) ? 'o' : 'a'}: ${D.fmtDur(ef)} de sono.`);
    const depois = C.indicadores();
    const efDia = C.efetivo(C.dias().find((d) => d.dataDormir === res.registro.dataDormir) || res.registro);
    if (!res.editado && efDia >= depois.meta && efDia - ef < depois.meta) celebrar(C.ehCochilo(res.registro) ? 'Com o cochilo, você bateu a meta do dia! ✨' : 'Meta atingida nessa noite! ✨');
    else if (mediaAntes !== null && depois.semana.media !== null && depois.semana.media > mediaAntes + 5 && depois.semanaAnterior.media !== null && depois.semana.media > depois.semanaAnterior.media) celebrar('Sua média semanal melhorou!');
    history.replaceState(null, '', '#registrar');
    preencherNovo();
    renderHistorico(true);
  });

  /* ---------- Histórico ---------- */
  function renderHistorico(destacarPrimeiro) {
    let lista = registros().slice();
    if (estado.filtroData) lista = lista.filter((r) => r.dataDormir === estado.filtroData || r.dataAcordar === estado.filtroData);
    if (estado.filtroTxt) {
      const iso = D.brParaISO(estado.filtroTxt);
      const t = estado.filtroTxt.toLowerCase();
      lista = lista.filter((r) => (iso ? r.dataDormir === iso : false) || D.fmtData(r.dataDormir).includes(t) || (r.obs || '').toLowerCase().includes(t));
    }
    if (estado.ordem === 'recentes') lista.reverse();
    const nC = registros().filter(C.ehCochilo).length, nN = registros().length - nC;
    f('hist-qtd').textContent = `${nN} ${nN === 1 ? 'noite' : 'noites'}${nC ? ` · ${nC} ${nC === 1 ? 'cochilo' : 'cochilos'}` : ''}`;
    const box = f('hist-lista');
    if (!registros().length) { box.innerHTML = vazio({ icone: 'livro', titulo: 'Seu histórico está vazio', texto: 'Os registros aparecem aqui em ordem cronológica, com opção de editar e excluir.' }); return; }
    if (!lista.length) { box.innerHTML = vazio({ icone: 'busca', titulo: 'Nenhum registro encontrado', texto: 'Tente outra data ou limpe a pesquisa.', acao: '<button class="btn btn-sec btn-peq" id="h-limpar">Limpar pesquisa</button>' }); $('#h-limpar', box).onclick = limparFiltros; return; }
    const pag = lista.slice(0, estado.limite);
    box.innerHTML = `<ul class="hist">${pag.map((r, i) => {
      const e = C.efetivo(r), cl = C.ehCochilo(r) ? 'cochilo' : C.classificar(e);
      return `<li class="hist-item ${destacarPrimeiro && i === 0 && estado.ordem === 'recentes' ? '' : ''}" data-id="${r.id}">
        <span class="hist-cor cl-bg-${cl}" aria-hidden="true"></span>
        <div class="hist-info">
          <b>${esc(D.fmtDataLonga(r.dataDormir))}${C.ehCochilo(r) ? ' <span class="pilula cochilo">cochilo</span>' : ''}${r.demo ? ' <span class="pilula roxo">demo</span>' : ''}</b>
          <span class="mini">${r.horaDormir} → ${r.horaAcordar}${r.dataAcordar !== D.somarDias(r.dataDormir, 1) && r.dataAcordar !== r.dataDormir ? ' (' + D.fmtDataCurta(r.dataAcordar) + ')' : ''} · na cama ${D.fmtDur(C.naCama(r))}${r.latencia !== null ? ' · ' + r.latencia + ' min p/ dormir' : ''}${r.despertares !== null ? ' · acordou ' + r.despertares + 'x' : ''}${r.sensacao ? ' · ' + esc(C.rotuloSensacao(r.sensacao)) : ''}</span>
          ${r.obs ? `<span class="mini hist-obs">“${esc(r.obs)}”</span>` : ''}
        </div>
        <b class="hist-dur cl-${cl}">${D.fmtDur(e, true)}</b>
        <div class="hist-acoes">
          <button class="btn-icone" data-acao="editar" aria-label="Editar ${C.ehCochilo(r) ? 'cochilo' : 'registro'} de ${D.fmtData(r.dataDormir)}" title="Editar">${icone('editar')}</button>
          <button class="btn-icone perigo" data-acao="excluir" aria-label="Excluir ${C.ehCochilo(r) ? 'cochilo' : 'registro'} de ${D.fmtData(r.dataDormir)}" title="Excluir">${icone('lixo')}</button>
        </div></li>`;
    }).join('')}</ul>
    ${lista.length > estado.limite ? `<div class="ver-mais"><button class="btn btn-sec" id="h-mais">Ver mais (${lista.length - estado.limite} restantes)</button></div>` : ''}`;
    $('#h-mais', box)?.addEventListener('click', () => { estado.limite += POR_PAGINA; renderHistorico(); });
  }
  function limparFiltros() { estado.filtroData = ''; estado.filtroTxt = ''; f('h-data').value = ''; f('h-txt').value = ''; renderHistorico(); }

  f('hist-lista').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-acao]'); if (!b) return;
    const r = registroPorId(b.closest('[data-id]').dataset.id); if (!r) return;
    if (b.dataset.acao === 'editar') { preencherEdicao(r); f('form-reg').scrollIntoView({ behavior: 'smooth', block: 'start' }); f('f-dd').focus({ preventScroll: true }); }
    else {
      const ok = await confirmar({ titulo: 'Excluir registro?', texto: `${C.ehCochilo(r) ? 'O cochilo' : 'A noite'} de ${D.fmtData(r.dataDormir)} (${r.horaDormir} → ${r.horaAcordar}, ${D.fmtDur(C.efetivo(r))}) será removid${C.ehCochilo(r) ? 'o' : 'a'}. As estatísticas serão atualizadas.`, ok: 'Excluir', perigo: true });
      if (!ok) return;
      const li = b.closest('.hist-item'); li.classList.add('saindo');
      setTimeout(() => {
        excluirRegistro(r.id);
        if (estado.editando && estado.editando.id === r.id) preencherNovo();
        aviso('Registro excluído. Indicadores atualizados.');
        renderHistorico();
      }, 220);
    }
  });
  f('h-data').addEventListener('input', (e) => { estado.filtroData = e.target.value; estado.limite = POR_PAGINA; renderHistorico(); });
  f('h-txt').addEventListener('input', debounce((e) => { estado.filtroTxt = e.target.value.trim(); estado.limite = POR_PAGINA; renderHistorico(); }, 200));
  f('h-ord').addEventListener('change', (e) => { estado.ordem = e.target.value; renderHistorico(); });

  // Parâmetros: edição (#registrar?id=..), data vinda do calendário (#registrar?data=..)
  const alvo = params.id ? registroPorId(params.id) : null;
  if (alvo) preencherEdicao(alvo);
  else if (params.data && D.dataValida(params.data)) {
    const existente = params.tipo === 'cochilo' ? null : registroPorData(params.data);
    if (existente) preencherEdicao(existente); else preencherNovo(params.data, params.tipo === 'cochilo' ? 'cochilo' : 'noite');
  } else preencherNovo(undefined, params.tipo === 'cochilo' ? 'cochilo' : 'noite');
  renderHistorico();
  if (params.novo || params.data || alvo) setTimeout(() => f('f-dd').focus({ preventScroll: true }), 60);
}
