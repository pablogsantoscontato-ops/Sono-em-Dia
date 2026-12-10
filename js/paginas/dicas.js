/* Página Dicas — hábitos que ajudam a dormir melhor.
   Cada dica pode ser marcada como "Vou praticar"; a escolha fica salva no navegador. */
import { CATEGORIAS, DICAS } from '../conteudo/dicas.js';
import { criarBusca, destacar } from '../componentes/busca.js';
import { icone } from '../icones.js';
import { $, botaoAjuda, aviso } from '../ui.js';
import { dicasPraticando, alternarDicaPraticando } from '../armazenamento.js';

export function montar(el) {
  const cat = Object.fromEntries(CATEGORIAS.map((c) => [c.id, c]));
  const ordem = Object.fromEntries(DICAS.map((d, i) => [d.id, i + 1]));
  let soMinhas = false;

  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><div class="cab-titulo"><h1>Dicas para dormir melhor</h1>${botaoAjuda('atalhos')}</div>
    <p class="sub">Escolha as dicas que quer colocar em prática. Comece por uma ou duas — pequenas mudanças já fazem diferença.</p></div>
  </div>
  <div class="card dicas-progresso entra">
    <div style="flex:1;min-width:0">
      <p><b id="dp-n">0</b> de ${DICAS.length} dicas na sua lista de prática</p>
      <div class="barra" style="margin-top:8px"><div class="barra-valor" id="dp-barra"></div></div>
    </div>
    <button type="button" class="btn btn-sec btn-peq" id="dp-filtro" aria-pressed="false">Ver só as minhas</button>
  </div>
  <div id="busca"></div>
  <p class="aviso-info-txt">${icone('sobre')}<span>As dicas são gerais e informativas, não garantem resultados e não substituem avaliação médica.</span></p>`;

  const btnFiltro = $('#dp-filtro', el);
  function progresso() {
    const n = dicasPraticando().length;
    $('#dp-n', el).textContent = n;
    $('#dp-barra', el).style.width = Math.round((n / DICAS.length) * 100) + '%';
    btnFiltro.disabled = !n && !soMinhas;
  }

  const busca = criarBusca($('#busca', el), {
    itens: DICAS, categorias: CATEGORIAS, porPagina: 10, classeLista: 'lista-dicas', tagLista: 'ol',
    placeholder: 'Pesquisar dicas (ex.: celular, café, luz)',
    sugestoes: ['celular', 'quarto', 'cafe', 'rotina', 'respiracao'],
    textoDe: (d) => `${d.t} ${d.d} ${d.passo} ${cat[d.cat].nome}`,
    filtroExtra: () => (soMinhas ? (d) => dicasPraticando().includes(d.id) : null),
    aoLimpar: () => { soMinhas = false; btnFiltro.setAttribute('aria-pressed', 'false'); btnFiltro.textContent = 'Ver só as minhas'; },
    renderItem: (d, termos) => {
      const feita = dicasPraticando().includes(d.id);
      const li = document.createElement('li');
      li.className = 'dica-item' + (feita ? ' feita' : '');
      li.dataset.id = d.id;
      li.innerHTML = `<span class="dica-num">${String(ordem[d.id]).padStart(2, '0')}</span>
        <div><span class="dica-cat">${cat[d.cat].nome}</span><h3></h3><p class="dica-desc"></p>
        <p class="dica-passo">${icone('check')}<span></span></p></div>
        <div class="dica-acao"><button type="button" class="btn-tentar" aria-pressed="${feita}">${feita ? icone('check') + 'Praticando' : icone('plus') + 'Vou praticar'}</button></div>`;
      destacar(li.querySelector('h3'), d.t, termos);
      destacar(li.querySelector('.dica-desc'), d.d, termos);
      destacar(li.querySelector('.dica-passo span'), d.passo, termos);
      return li;
    },
  });

  el.addEventListener('click', (e) => {
    const b = e.target.closest('.btn-tentar'); if (!b) return;
    const li = b.closest('.dica-item');
    const on = alternarDicaPraticando(li.dataset.id);
    b.setAttribute('aria-pressed', on);
    b.innerHTML = on ? icone('check') + 'Praticando' : icone('plus') + 'Vou praticar';
    li.classList.toggle('feita', on);
    b.classList.remove('pulsar'); void b.offsetWidth; b.classList.add('pulsar');
    progresso();
    if (on) aviso('Dica adicionada à sua lista de prática.', 'ok', 2200);
    if (soMinhas && !on) busca.atualizar();
  });
  btnFiltro.addEventListener('click', () => {
    soMinhas = !soMinhas;
    btnFiltro.setAttribute('aria-pressed', soMinhas);
    btnFiltro.textContent = soMinhas ? 'Ver todas' : 'Ver só as minhas';
    busca.atualizar(); progresso();
  });
  progresso();
}
