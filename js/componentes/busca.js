/* Componente reaproveitado de pesquisa + filtros (Perguntas, Dicas e Ajuda).
   Usa a mesma normalização do chatbot e destaca os termos encontrados. */
import { icone } from '../icones.js';
import { debounce, normalizar, $, $$ } from '../ui.js';

/** Normaliza preservando o mapa de posições para destacar no texto original. */
function normComMapa(txt) {
  let norm = '', mapa = [];
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    for (const ch of c) { norm += ch; mapa.push(i); }
  }
  return { norm, mapa };
}

/** Preenche um elemento com o texto, destacando os termos com <mark> (sem innerHTML do conteúdo). */
export function destacar(el, texto, termos) {
  el.textContent = '';
  if (!termos.length) { el.textContent = texto; return; }
  const { norm, mapa } = normComMapa(texto);
  const faixas = [];
  termos.forEach((t) => {
    let i = norm.indexOf(t);
    while (i !== -1 && t) { faixas.push([mapa[i], mapa[i + t.length - 1] + 1]); i = norm.indexOf(t, i + t.length); }
  });
  faixas.sort((a, b) => a[0] - b[0]);
  let pos = 0;
  faixas.forEach(([a, b]) => {
    if (a < pos) return;
    el.appendChild(document.createTextNode(texto.slice(pos, a)));
    const mk = document.createElement('mark'); mk.textContent = texto.slice(a, b); el.appendChild(mk);
    pos = b;
  });
  el.appendChild(document.createTextNode(texto.slice(pos)));
}

/**
 * @param {HTMLElement} raiz
 * @param {{itens, categorias, placeholder, porPagina, textoDe(item), renderItem(item, termos), sugestoes, aoVazio}} op
 */
export function criarBusca(raiz, op) {
  const porPagina = op.porPagina || 8;
  let termo = '', cats = new Set(), limite = porPagina;
  const indice = op.itens.map((it) => ({ it, norm: normalizar(op.textoDe(it)) }));

  raiz.innerHTML = `
    <div class="busca entra">
      <div class="busca-campo">${icone('busca')}
        <input class="busca-input" type="search" placeholder="${op.placeholder}" aria-label="${op.placeholder}" autocomplete="off">
        <kbd class="busca-atalho">/</kbd>
        <button class="btn-icone busca-limpar" type="button" aria-label="Limpar pesquisa" hidden>${icone('x')}</button>
      </div>
      <div class="busca-chips" role="group" aria-label="Filtrar por categoria">
        <button type="button" class="chip ativo" data-cat="" aria-pressed="true">Todas</button>
        ${op.categorias.map((c) => `<button type="button" class="chip" data-cat="${c.id}" aria-pressed="false">${c.nome}</button>`).join('')}
      </div>
      <div class="busca-info"><span class="busca-contador" aria-live="polite"></span><button type="button" class="btn btn-fantasma btn-peq busca-limpar-tudo" hidden>Limpar filtros</button></div>
    </div>
    <div class="busca-resultados"></div>`;
  const input = $('.busca-input', raiz), res = $('.busca-resultados', raiz), cont = $('.busca-contador', raiz);
  const btnLimpar = $('.busca-limpar', raiz), btnTudo = $('.busca-limpar-tudo', raiz), atalho = $('.busca-atalho', raiz);

  function filtrar() {
    const termos = normalizar(termo).split(' ').filter((t) => t.length > 1);
    let lista = indice;
    if (cats.size) lista = lista.filter((x) => cats.has(x.it.cat));
    const extra = op.filtroExtra && op.filtroExtra();
    if (extra) lista = lista.filter((x) => extra(x.it));
    if (termos.length) lista = lista.filter((x) => termos.every((t) => x.norm.includes(t)));
    return { lista: lista.map((x) => x.it), termos };
  }

  function render() {
    const { lista, termos } = filtrar();
    const filtrando = !!termo.trim() || cats.size > 0 || !!(op.filtroExtra && op.filtroExtra());
    cont.textContent = `${lista.length} ${lista.length === 1 ? 'resultado' : 'resultados'}${filtrando ? '' : ' no total'}`;
    btnTudo.hidden = !filtrando;
    btnLimpar.hidden = !termo; atalho.hidden = !!termo;
    res.innerHTML = '';
    if (!lista.length) {
      const v = document.createElement('div');
      v.className = 'vazio card';
      v.innerHTML = `${icone('busca', 'vazio-ic')}<h3>Nada encontrado</h3><p>Não encontramos resultados para essa pesquisa. Tente outras palavras ou um destes temas:</p>
        <div class="chips">${(op.sugestoes || []).map((s) => `<button type="button" class="chip" data-sug="${s}">${s}</button>`).join('')}</div>`;
      if (op.aoVazio) {
        const b = document.createElement('a');
        b.className = 'btn btn-primario'; b.style.marginTop = '12px';
        b.href = '#assistente?q=' + encodeURIComponent(termo.slice(0, 200));
        b.innerHTML = `${icone('assistente')} Perguntar ao Assistente do Sono`;
        v.appendChild(b);
      }
      res.appendChild(v);
      return;
    }
    const wrap = document.createElement(op.tagLista || 'div');
    wrap.className = op.classeLista || 'sanfona';
    lista.slice(0, limite).forEach((it, i) => { const n = op.renderItem(it, termos); n.classList.add('item-filtro'); n.style.animationDelay = Math.min(i * 40, 320) + 'ms'; wrap.appendChild(n); });
    res.appendChild(wrap);
    if (lista.length > limite) {
      const vm = document.createElement('div'); vm.className = 'ver-mais';
      vm.innerHTML = `<button type="button" class="btn btn-sec">Ver mais (${lista.length - limite})</button>`;
      vm.firstChild.addEventListener('click', () => { limite += porPagina; render(); });
      res.appendChild(vm);
    }
  }

  const renderDeb = debounce(() => { limite = porPagina; render(); }, 160);
  input.addEventListener('input', () => { termo = input.value; btnLimpar.hidden = !termo; renderDeb(); });
  btnLimpar.addEventListener('click', () => { input.value = ''; termo = ''; render(); input.focus(); });
  btnTudo.addEventListener('click', () => { input.value = ''; termo = ''; cats.clear(); op.aoLimpar?.(); sincChips(); limite = porPagina; render(); });
  function sincChips() {
    $$('[data-cat]', raiz).forEach((c) => {
      const on = c.dataset.cat === '' ? cats.size === 0 : cats.has(c.dataset.cat);
      c.classList.toggle('ativo', on); c.setAttribute('aria-pressed', on);
    });
  }
  $('.busca-chips', raiz).addEventListener('click', (e) => {
    const c = e.target.closest('[data-cat]'); if (!c) return;
    const id = c.dataset.cat;
    if (!id) cats.clear(); else if (cats.has(id)) cats.delete(id); else cats.add(id);
    sincChips(); limite = porPagina; render();
  });
  res.addEventListener('click', (e) => { const s = e.target.closest('[data-sug]'); if (s) { input.value = s.dataset.sug; termo = s.dataset.sug; cats.clear(); sincChips(); render(); } });

  render();
  return {
    atualizar() { render(); },
    abrirItem(id) {
      termo = ''; input.value = ''; cats.clear(); sincChips();
      const idx = op.itens.findIndex((x) => x.id === id);
      if (idx >= 0) limite = Math.max(limite, Math.ceil((idx + 1) / porPagina) * porPagina);
      render();
      const alvo = $(`[data-id="${id}"]`, res);
      if (alvo) {
        alvo.classList.add('aberto', 'destacado');
        alvo.querySelector('.sf-cab')?.setAttribute('aria-expanded', 'true');
        setTimeout(() => alvo.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
        setTimeout(() => alvo.classList.remove('destacado'), 2600);
      }
    },
  };
}

/** Item em sanfona (pergunta/título + conteúdo). */
export function itemSanfona({ id, titulo, corpo, cat, termos, rotuloCat }) {
  const li = document.createElement('div');
  li.className = 'sf-item'; li.dataset.id = id;
  const bid = 'sf-' + id;
  li.innerHTML = `<button class="sf-cab" type="button" aria-expanded="false" aria-controls="${bid}"><span class="sf-tit"></span>${rotuloCat ? `<span class="pilula sf-cat">${rotuloCat}</span>` : ''}<svg class="ico ico-seta" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
    <div class="sf-corpo" id="${bid}" role="region"><div><div class="sf-texto"></div></div></div>`;
  destacar(li.querySelector('.sf-tit'), titulo, termos);
  const box = li.querySelector('.sf-texto');
  corpo(box, termos);
  li.querySelector('.sf-cab').addEventListener('click', (e) => {
    const ab = li.classList.toggle('aberto');
    e.currentTarget.setAttribute('aria-expanded', ab);
  });
  if (termos.length) { li.classList.add('aberto'); li.querySelector('.sf-cab').setAttribute('aria-expanded', 'true'); }
  void cat;
  return li;
}
