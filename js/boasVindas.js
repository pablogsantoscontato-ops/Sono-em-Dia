/* Boas-vindas na primeira visita: explica o site em linguagem simples,
   pergunta a meta de sono e oferece três formas de começar. Pode ser pulada. */
import * as A from './armazenamento.js';
import { icone, logo } from './icones.js';
import { $, $$, aviso } from './ui.js';

const METAS = [7, 7.5, 8, 8.5, 9];
const fmtMeta = (h) => (h % 1 ? `${Math.floor(h)}h30` : `${h}h`);

export function deveMostrarBoasVindas() {
  return !A.prefs().boasVindas && !A.registros().length;
}

export function abrirBoasVindas() {
  const m = A.metas();
  let passo = 0, meta = METAS.includes(m.metaHoras) ? m.metaHoras : 8;
  const fundo = document.createElement('div');
  fundo.className = 'modal-fundo bv-fundo';
  fundo.innerHTML = `<div class="modal bv" role="dialog" aria-modal="true" aria-labelledby="bv-tit">
    <div class="bv-passos" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="bv-corpo"></div>
  </div>`;
  const corpo = $('.bv-corpo', fundo);
  const anterior = document.activeElement;

  const telas = [
    () => `<div class="bv-topo">${logo(44)}</div>
      <h2 id="bv-tit">Bem-vindo ao Sono em Dia</h2>
      <p class="modal-txt">Um caderno simples para acompanhar seu sono. Sem cadastro: tudo fica salvo só neste aparelho.</p>
      <ul class="bv-lista">
        <li>${icone('registrar')}<div><b>Anote suas noites</b><span>Só a hora que deitou e a hora que acordou.</span></div></li>
        <li>${icone('estatisticas')}<div><b>Veja como está indo</b><span>Médias, gráficos e um calendário colorido.</span></div></li>
        <li>${icone('assistente')}<div><b>Peça ajuda ao assistente</b><span>Ele responde perguntas e registra noites por você.</span></div></li>
      </ul>
      <div class="modal-acoes"><button class="btn btn-fantasma" data-acao="pular">Pular</button><button class="btn btn-primario" data-acao="prox">Começar</button></div>`,
    () => `<h2 id="bv-tit">Quantas horas você quer dormir?</h2>
      <p class="modal-txt">Essa é a sua meta. A maioria dos adultos se sente bem entre 7 e 9 horas. Dá para mudar depois.</p>
      <div class="bv-metas" role="radiogroup" aria-label="Meta de sono por noite">
        ${METAS.map((h) => `<button type="button" role="radio" aria-checked="${h === meta}" data-meta="${h}">${fmtMeta(h)}</button>`).join('')}
      </div>
      <div class="linha-campos" style="margin-top:16px">
        <label class="campo"><span class="rotulo">Costumo acordar às</span><input type="time" id="bv-acordar" value="${m.horaAcordar}"></label>
        <label class="campo"><span class="rotulo">Como quer ser chamado(a)? <span class="muted">(opcional)</span></span><input id="bv-nome" maxlength="40" value="${A.prefs().nome || ''}" autocomplete="given-name"></label>
      </div>
      <div class="modal-acoes"><button class="btn btn-fantasma" data-acao="voltar">Voltar</button><button class="btn btn-primario" data-acao="prox">Continuar</button></div>`,
    () => `<h2 id="bv-tit">Tudo pronto! Como quer começar?</h2>
      <div class="bv-opcoes">
        <button type="button" class="bv-op" data-fim="registrar">${icone('plus')}<div><b>Anotar a noite passada</b><span>Recomendado — leva 10 segundos.</span></div></button>
        <button type="button" class="bv-op" data-fim="demo">${icone('estatisticas')}<div><b>Ver com dados de exemplo</b><span>Mostra o site preenchido. Dá para remover depois.</span></div></button>
        <button type="button" class="bv-op" data-fim="explorar">${icone('dashboard')}<div><b>Explorar por conta própria</b><span>Ir direto para a página inicial.</span></div></button>
      </div>
      <div class="modal-acoes"><button class="btn btn-fantasma" data-acao="voltar">Voltar</button></div>`,
  ];

  function mostrar(dir = 1) {
    corpo.innerHTML = telas[passo]();
    corpo.style.setProperty('--dir', dir);
    corpo.classList.remove('bv-anim'); void corpo.offsetWidth; corpo.classList.add('bv-anim');
    $$('.bv-passos i', fundo).forEach((x, i) => x.classList.toggle('on', i <= passo));
    (corpo.querySelector('.btn-primario, .bv-op') || corpo.querySelector('button')).focus();
  }

  function salvarPasso2() {
    const acordar = $('#bv-acordar', fundo)?.value;
    const atual = A.metas();
    // Sugere a hora de deitar a partir da meta e da hora de acordar.
    let horaDormir = atual.horaDormir;
    if (acordar && /^\d{2}:\d{2}$/.test(acordar)) {
      const [h, mi] = acordar.split(':').map(Number);
      const deitar = ((h * 60 + mi - meta * 60 - atual.latencia) % 1440 + 1440) % 1440;
      horaDormir = `${String(Math.floor(deitar / 60)).padStart(2, '0')}:${String(deitar % 60).padStart(2, '0')}`;
    }
    A.salvarMetas({ ...atual, metaHoras: meta, horaAcordar: acordar || atual.horaAcordar, horaDormir });
    const nome = $('#bv-nome', fundo)?.value.trim();
    if (nome !== undefined) A.salvarPrefs({ nome });
  }

  function fechar(destino) {
    A.salvarPrefs({ boasVindas: true });
    fundo.classList.remove('vis');
    document.removeEventListener('keydown', tecla, true);
    setTimeout(() => fundo.remove(), 250);
    if (destino) location.hash = destino;
    else if (anterior && anterior.focus) anterior.focus();
  }

  fundo.addEventListener('click', async (e) => {
    const bMeta = e.target.closest('[data-meta]');
    if (bMeta) { meta = +bMeta.dataset.meta; $$('[data-meta]', fundo).forEach((x) => x.setAttribute('aria-checked', +x.dataset.meta === meta)); return; }
    const b = e.target.closest('[data-acao]');
    if (b) {
      if (b.dataset.acao === 'pular') return fechar();
      if (b.dataset.acao === 'voltar') { passo--; return mostrar(-1); }
      if (b.dataset.acao === 'prox') { if (passo === 1) salvarPasso2(); passo++; return mostrar(1); }
    }
    const f = e.target.closest('[data-fim]');
    if (!f) return;
    if (f.dataset.fim === 'demo') {
      const { gerarDemo } = await import('./paginas/config.js');
      const n = A.adicionarVarios(gerarDemo(60));
      aviso(`${n} noites de exemplo carregadas. Remova quando quiser em Configurações.`, 'info', 4500);
      fechar('#dashboard');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } else if (f.dataset.fim === 'registrar') {
      fechar('#dashboard');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      setTimeout(() => document.querySelector('.rapido input')?.focus(), 500);
    } else fechar('#dashboard');
  });
  const tecla = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); fechar(); }
    if (e.key === 'Tab') {
      const els = $$('button, input', fundo); const i = els.indexOf(document.activeElement);
      e.preventDefault(); els[(i + (e.shiftKey ? -1 : 1) + els.length) % els.length].focus();
    }
  };
  document.addEventListener('keydown', tecla, true);
  document.body.appendChild(fundo);
  requestAnimationFrame(() => { fundo.classList.add('vis'); mostrar(); });
}
