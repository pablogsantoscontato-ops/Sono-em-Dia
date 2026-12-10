/* Página Ajuda — como usar o site (passo a passo). */
import { CATEGORIAS, AJUDA } from '../conteudo/ajuda.js';
import { criarBusca, itemSanfona, destacar } from '../componentes/busca.js';
import { $ } from '../ui.js';

export function montar(el, params) {
  const nomeCat = Object.fromEntries(CATEGORIAS.map((c) => [c.id, c.nome]));
  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><h1>Ajuda</h1>
    <p class="sub">Passo a passo de cada ferramenta do Sono em Dia, com o que significa cada campo e exemplos. Dúvidas sobre o sono ficam em <a href="#perguntas">Perguntas (FAQ)</a>.</p></div>
  </div>
  <div id="busca"></div>`;
  const busca = criarBusca($('#busca', el), {
    itens: AJUDA, categorias: CATEGORIAS, porPagina: 30,
    placeholder: 'Pesquise na ajuda (ex.: backup, editar, calendário)…',
    sugestoes: ['registrar', 'backup', 'calendario', 'meta', 'assistente'],
    textoDe: (a) => `${a.t} ${a.intro} ${a.passos.join(' ')} ${(a.campos || []).flat().join(' ')} ${a.exemplo || ''} ${nomeCat[a.cat]}`,
    renderItem: (a, termos) => itemSanfona({
      id: a.id, titulo: a.t, rotuloCat: nomeCat[a.cat], termos,
      corpo: (box, t) => {
        const p = document.createElement('p'); destacar(p, a.intro, t); box.appendChild(p);
        const ol = document.createElement('ol');
        a.passos.forEach((s) => { const li = document.createElement('li'); destacar(li, s, t); ol.appendChild(li); });
        box.appendChild(ol);
        if (a.campos && a.campos.length) {
          const h = document.createElement('h4'); h.className = 'aj-sub'; h.textContent = 'O que significa cada campo'; box.appendChild(h);
          const dl = document.createElement('dl'); dl.className = 'aj-campos';
          a.campos.forEach(([nome, txt]) => { const dt = document.createElement('dt'); destacar(dt, nome, t); const dd = document.createElement('dd'); destacar(dd, txt, t); dl.append(dt, dd); });
          box.appendChild(dl);
        }
        if (a.exemplo) { const ex = document.createElement('p'); ex.className = 'aj-exemplo'; const b = document.createElement('b'); b.textContent = 'Exemplo: '; const sp = document.createElement('span'); destacar(sp, a.exemplo, t); ex.append(b, sp); box.appendChild(ex); }
        if (a.link) { const l = document.createElement('a'); l.className = 'btn btn-sec btn-peq aj-link'; l.href = a.link[0]; l.textContent = a.link[1]; box.appendChild(l); }
      },
    }),
  });
  if (params.topico) busca.abrirItem(params.topico);
}
