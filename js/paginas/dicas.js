/* Página Dicas — hábitos que ajudam a dormir melhor. */
import { CATEGORIAS, DICAS } from '../conteudo/dicas.js';
import { criarBusca, destacar } from '../componentes/busca.js';
import { icone } from '../icones.js';
import { $, botaoAjuda } from '../ui.js';

export function montar(el) {
  const cat = Object.fromEntries(CATEGORIAS.map((c, i) => [c.id, { ...c, i }]));
  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><div class="cab-titulo"><h1>Dicas para dormir melhor</h1>${botaoAjuda('atalhos')}</div>
    <p class="sub">Hábitos práticos que podem ajudar no sono e na disposição durante o dia.</p></div>
  </div>
  <div id="busca"></div>
  <p class="aviso-info-txt">${icone('sobre')}<span>As dicas são gerais e informativas, não garantem resultados e não substituem avaliação médica.</span></p>`;
  criarBusca($('#busca', el), {
    itens: DICAS, categorias: CATEGORIAS, porPagina: 9, classeLista: 'grade-dicas',
    placeholder: 'Pesquise uma dica (ex.: celular, café, luz)…',
    sugestoes: ['celular', 'quarto', 'cafe', 'rotina', 'respiracao'],
    textoDe: (d) => `${d.t} ${d.d} ${d.passo} ${cat[d.cat].nome}`,
    renderItem: (d, termos) => {
      const c = cat[d.cat];
      const a = document.createElement('article');
      a.className = `dica-card card-clicavel cat-${c.i % 7}`;
      a.dataset.id = d.id;
      a.innerHTML = `<div class="dica-topo"><span class="dica-ic">${icone(c.icone)}</span><span class="pilula">${c.nome}</span></div>
        <h3></h3><p class="dica-desc"></p><div class="dica-passo"><b>Na prática</b><p></p></div>`;
      destacar(a.querySelector('h3'), d.t, termos);
      destacar(a.querySelector('.dica-desc'), d.d, termos);
      destacar(a.querySelector('.dica-passo p'), d.passo, termos);
      return a;
    },
  });
}
