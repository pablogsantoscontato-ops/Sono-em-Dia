/* Boas-vindas na primeira visita — feita para quem não tem prática com sites:
   só 2 passos, um botão grande por tela dizendo exatamente o que acontece,
   e "Passo 1 de 2" escrito por extenso. Pode ser pulada. */
import * as A from './armazenamento.js';
import { icone, logo } from './icones.js';
import { $, $$ } from './ui.js';

const METAS = [7, 7.5, 8, 8.5, 9];
const fmtMeta = (h) => (h % 1 ? `${Math.floor(h)}h30` : `${h} horas`);

export function deveMostrarBoasVindas() {
  return !A.prefs().boasVindas && !A.registros().length;
}

export function abrirBoasVindas() {
  const m = A.metas();
  let passo = 0, meta = METAS.includes(m.metaHoras) ? m.metaHoras : 8;
  const fundo = document.createElement('div');
  fundo.className = 'modal-fundo bv-fundo';
  fundo.innerHTML = `<div class="modal bv" role="dialog" aria-modal="true" aria-labelledby="bv-tit">
    <p class="bv-etapa" aria-live="polite"></p>
    <div class="bv-passos" aria-hidden="true"><i></i><i></i></div>
    <div class="bv-corpo"></div>
  </div>`;
  const corpo = $('.bv-corpo', fundo);
  const anterior = document.activeElement;

  const telas = [
    () => `<div class="bv-topo">${logo(44)}</div>
      <h2 id="bv-tit">Bem-vindo ao Sono em Dia</h2>
      <p class="modal-txt">Aqui você anota a hora em que dormiu e a hora em que acordou, e o site mostra se você está dormindo o suficiente.</p>
      <ul class="bv-lista">
        <li>${icone('check')}<div><b>Salvo na sua conta</b><span>Use no celular e no computador com o mesmo login.</span></div></li>
        <li>${icone('check')}<div><b>Leva poucos segundos por dia</b><span>De manhã, você confirma dois horários.</span></div></li>
      </ul>
      <div class="bv-acoes">
        <button class="btn btn-primario bv-grande" data-acao="prox">Começar ${icone('dir')}</button>
        <button class="bv-link" data-acao="pular">Agora não, quero só olhar</button>
      </div>`,
    () => `<h2 id="bv-tit">Só duas perguntas</h2>
      <p class="bv-pergunta" id="bv-q1">1. Quantas horas você quer dormir por noite?</p>
      <p class="bv-ajuda">Toque em uma opção. Se não souber, deixe 8 horas.</p>
      <div class="bv-metas" role="radiogroup" aria-labelledby="bv-q1">
        ${METAS.map((h) => `<button type="button" role="radio" aria-checked="${h === meta}" data-meta="${h}">${fmtMeta(h)}</button>`).join('')}
      </div>
      <label class="bv-pergunta" for="bv-acordar">2. A que horas você costuma acordar?</label>
      <p class="bv-ajuda">Toque no horário para mudar.</p>
      <input type="time" id="bv-acordar" class="input-grande bv-hora" value="${m.horaAcordar}">
      <div class="bv-acoes">
        <button class="btn btn-primario bv-grande" data-acao="fim">${icone('check')} Pronto, começar a usar</button>
        <button class="bv-link" data-acao="voltar">${icone('esq')} Voltar</button>
      </div>`,
  ];

  function mostrar(dir = 1) {
    corpo.innerHTML = telas[passo]();
    corpo.style.setProperty('--dir', dir);
    corpo.classList.remove('bv-anim'); void corpo.offsetWidth; corpo.classList.add('bv-anim');
    $('.bv-etapa', fundo).textContent = `Passo ${passo + 1} de ${telas.length}`;
    $$('.bv-passos i', fundo).forEach((x, i) => x.classList.toggle('on', i <= passo));
    corpo.querySelector('.btn-primario').focus();
  }

  function salvar() {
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
  }

  function fechar(destino) {
    A.salvarPrefs({ boasVindas: true });
    fundo.classList.remove('vis');
    document.removeEventListener('keydown', tecla, true);
    setTimeout(() => fundo.remove(), 250);
    if (destino) { location.hash = destino; window.dispatchEvent(new HashChangeEvent('hashchange')); }
    else if (anterior && anterior.focus) anterior.focus();
  }

  fundo.addEventListener('click', (e) => {
    const bMeta = e.target.closest('[data-meta]');
    if (bMeta) { meta = +bMeta.dataset.meta; $$('[data-meta]', fundo).forEach((x) => x.setAttribute('aria-checked', +x.dataset.meta === meta)); return; }
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    const a = b.dataset.acao;
    if (a === 'pular') fechar();
    else if (a === 'voltar') { passo = 0; mostrar(-1); }
    else if (a === 'prox') { passo = 1; mostrar(1); }
    else if (a === 'fim') {
      salvar();
      fechar('#dashboard');
      setTimeout(() => document.querySelector('.rapido input')?.focus(), 500);
    }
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
