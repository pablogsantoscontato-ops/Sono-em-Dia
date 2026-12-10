/* Página Perguntas (FAQ) — dúvidas apenas sobre o sono. */
import { CATEGORIAS, PERGUNTAS } from '../conteudo/perguntas.js';
import { criarBusca, itemSanfona, destacar } from '../componentes/busca.js';
import { icone } from '../icones.js';
import { $, botaoAjuda } from '../ui.js';

export function montar(el) {
  const nomeCat = Object.fromEntries(CATEGORIAS.map((c) => [c.id, c.nome]));
  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><div class="cab-titulo"><h1>Perguntas frequentes (FAQ)</h1>${botaoAjuda('atalhos')}</div>
    <p class="sub">Dúvidas sobre o sono. Para saber como usar o site, veja a página <a href="#ajuda">Ajuda</a>.</p></div>
  </div>
  <div id="busca"></div>
  <p class="aviso-info-txt">${icone('sobre')}<span>Conteúdo informativo e geral. Não substitui avaliação médica, não faz diagnósticos e não indica medicamentos.</span></p>`;
  criarBusca($('#busca', el), {
    itens: PERGUNTAS, categorias: CATEGORIAS, porPagina: 10, aoVazio: true,
    placeholder: 'Pesquise uma dúvida sobre o sono…',
    sugestoes: ['quantas horas', 'cochilo', 'cansado', 'cafe', 'horario'],
    textoDe: (q) => `${q.p} ${q.r} ${nomeCat[q.cat]}`,
    renderItem: (q, termos) => itemSanfona({ id: q.id, titulo: q.p, rotuloCat: nomeCat[q.cat], termos, corpo: (box, t) => { const p = document.createElement('p'); destacar(p, q.r, t); box.appendChild(p); } }),
  });
}
