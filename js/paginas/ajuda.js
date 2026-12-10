/* Página Ajuda — como usar o site (passo a passo). */
import { CATEGORIAS, AJUDA } from '../conteudo/ajuda.js';
import { criarBusca, itemSanfona, destacar } from '../componentes/busca.js';
import { $ } from '../ui.js';

export function montar(el, params) {
  const nomeCat = Object.fromEntries(CATEGORIAS.map((c) => [c.id, c.nome]));
  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><h1>Ajuda</h1>
    <p class="sub">Como usar cada funcionalidade do Sono em Dia. Dúvidas sobre o sono ficam em <a href="#perguntas">Perguntas (FAQ)</a>.</p></div>
  </div>
  <div id="busca"></div>`;
  const busca = criarBusca($('#busca', el), {
    itens: AJUDA, categorias: CATEGORIAS, porPagina: 30,
    placeholder: 'Pesquise na ajuda (ex.: backup, editar, calendário)…',
    sugestoes: ['registrar', 'backup', 'calendario', 'meta', 'assistente'],
    textoDe: (a) => `${a.t} ${a.intro} ${a.passos.join(' ')} ${nomeCat[a.cat]}`,
    renderItem: (a, termos) => itemSanfona({
      id: a.id, titulo: a.t, rotuloCat: nomeCat[a.cat], termos,
      corpo: (box, t) => {
        const p = document.createElement('p'); destacar(p, a.intro, t); box.appendChild(p);
        const ol = document.createElement('ol');
        a.passos.forEach((s) => { const li = document.createElement('li'); destacar(li, s, t); ol.appendChild(li); });
        box.appendChild(ol);
      },
    }),
  });
  if (params.topico) busca.abrirItem(params.topico);
}
