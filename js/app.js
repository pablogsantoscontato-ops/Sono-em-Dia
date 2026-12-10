/* ==========================================================
   Sono em Dia — inicialização, navegação e casca do aplicativo.
   ========================================================== */
import { PAGINAS, lerRota, ir } from './rotas.js';
import { icone, logo } from './icones.js';
import { $, $$, aplicarPreferenciasVisuais, instalarOndulacao, escalonar, esc } from './ui.js';
import { prefs, salvarPrefs, aoMudar } from './armazenamento.js';
import { destruirTodos } from './graficos.js';
import { iniciarMascote, atualizarMascote } from './mascote.js';
import { deveMostrarBoasVindas, abrirBoasVindas } from './boasVindas.js';

let paginaAtual = null;
let moduloAtual = null;
let navegando = 0;

/* ---------- Navegação lateral (PC) ---------- */
function montarNavegacao() {
  const grupos = {};
  PAGINAS.forEach((p) => (grupos[p.grupo] ||= []).push(p));
  $('#nav-lateral').innerHTML = Object.entries(grupos).map(([g, itens]) => `
    <div class="nav-grupo"><span class="nav-grupo-titulo">${g}</span>
      ${itens.map((p) => `<a class="nav-item" href="#${p.id}" data-pag="${p.id}">${icone(p.icone)}<span>${p.titulo}</span></a>`).join('')}
    </div>`).join('');

  /* Barra inferior (celular): principais + botão de ação + Mais */
  const bi = $('#barra-inferior');
  const item = (p, rot) => `<a class="bn-item" href="#${p.id}" data-pag="${p.id}">${icone(p.icone)}<span>${rot}</span></a>`;
  const P = Object.fromEntries(PAGINAS.map((p) => [p.id, p]));
  bi.innerHTML = `${item(P.dashboard, 'Início')}${item(P.estatisticas, 'Gráficos')}
    <a class="bn-acao" href="#registrar" data-pag="registrar" aria-label="Registrar sono">${icone('plus')}</a>
    ${item(P.calendario, 'Calendário')}
    <button class="bn-item" type="button" id="btn-mais" aria-haspopup="dialog" aria-expanded="false">${icone('grade')}<span>Mais</span></button>`;

  const outras = PAGINAS.filter((p) => !['dashboard', 'estatisticas', 'calendario', 'registrar'].includes(p.id));
  $('#folha-mais').innerHTML = `<div class="folha-alca" aria-hidden="true"></div>
    <div class="folha-cab"><h2>Mais páginas</h2><button class="btn-icone" id="fechar-mais" aria-label="Fechar">${icone('x')}</button></div>
    <div class="folha-grade">${outras.map((p) => `<a class="folha-item" href="#${p.id}" data-pag="${p.id}">${icone(p.icone)}<span>${p.titulo}</span></a>`).join('')}</div>`;

  $('#btn-mais').addEventListener('click', abrirMais);
  $('#fechar-mais').addEventListener('click', fecharMais);
  $('#folha-fundo').addEventListener('click', fecharMais);
  $('#folha-mais').addEventListener('click', (e) => { if (e.target.closest('.folha-item')) fecharMais(); });
}
function abrirMais() {
  const f = $('#folha-mais'), fu = $('#folha-fundo');
  f.hidden = false; fu.hidden = false;
  requestAnimationFrame(() => { f.classList.add('vis'); fu.classList.add('vis'); });
  $('#btn-mais').setAttribute('aria-expanded', 'true');
  setTimeout(() => $('.folha-item', f)?.focus(), 50);
}
function fecharMais() {
  const f = $('#folha-mais'), fu = $('#folha-fundo');
  if (f.hidden) return;
  f.classList.remove('vis'); fu.classList.remove('vis');
  $('#btn-mais').setAttribute('aria-expanded', 'false');
  setTimeout(() => { f.hidden = true; fu.hidden = true; }, 260);
}

/* ---------- Tema claro / escuro ---------- */
function rotuloTema() {
  const escuro = document.documentElement.dataset.tema !== 'claro';
  $('#tema-pc').innerHTML = `${icone(escuro ? 'sol' : 'lua')}<span>${escuro ? 'Claro' : 'Escuro'}</span>`;
  $('#tema-movel').innerHTML = icone(escuro ? 'sol' : 'lua');
  $('#tema-pc').title = $('#tema-movel').title = escuro ? 'Mudar para o modo claro' : 'Mudar para o modo escuro';
}
function alternarTema() {
  const escuro = document.documentElement.dataset.tema !== 'claro';
  salvarPrefs({ tema: escuro ? 'claro' : 'escuro' });
}

/* ---------- Saudação no rodapé da sidebar ---------- */
function rodapeSidebar() {
  const p = prefs();
  $('#sidebar-rodape').innerHTML = `<div class="rodape-user"><span class="avatar">${p.nome ? esc(p.nome[0].toUpperCase()) : icone('usuario')}</span>
    <div><b>${p.nome ? esc(p.nome) : 'Visitante'}</b><small>Dados salvos neste navegador</small></div></div>`;
}

/* ---------- Roteamento ---------- */
async function navegar() {
  const { id, params } = lerRota();
  const meu = ++navegando;
  const main = $('#conteudo');
  const info = PAGINAS.find((p) => p.id === id);

  if (moduloAtual && moduloAtual.desmontar) { try { moduloAtual.desmontar(); } catch (e) { console.error(e); } }
  destruirTodos();

  $$('[data-pag]').forEach((a) => {
    const ativo = a.dataset.pag === id;
    a.classList.toggle('ativo', ativo);
    if (ativo) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const mais = $('#btn-mais');
  if (mais) mais.classList.toggle('ativo', !['dashboard', 'estatisticas', 'calendario', 'registrar'].includes(id));
  $('#titulo-pc').textContent = info.titulo;
  $('#titulo-movel').textContent = info.titulo;
  document.title = `${info.titulo} · Sono em Dia`;
  fecharMais();

  let mod;
  try { mod = await import(`./paginas/${id}.js`); }
  catch (e) {
    console.error(e);
    main.innerHTML = '<div class="pagina"><div class="card"><h2>Não foi possível abrir esta página.</h2><p>Recarregue o site e tente novamente.</p></div></div>';
    return;
  }
  if (meu !== navegando) return;

  const mudouPagina = paginaAtual !== id;
  main.classList.remove('transicao');
  main.innerHTML = '';
  const raiz = document.createElement('div');
  raiz.className = 'pagina';
  main.appendChild(raiz);
  try { await mod.montar(raiz, params); }
  catch (e) {
    console.error(e);
    raiz.innerHTML = '<div class="card"><h2>Ops, algo deu errado nesta página.</h2><p>O restante do site continua funcionando. Tente recarregar.</p></div>';
  }
  escalonar(raiz);
  if (mudouPagina) {
    void main.offsetWidth; main.classList.add('transicao');
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }
  moduloAtual = mod;
  paginaAtual = id;
  atualizarMascote(id);
}

export function recarregarPagina() { navegar(); }

/* ---------- Atalhos de teclado ---------- */
function atalhos(e) {
  const alvo = e.target;
  const digitando = alvo.closest('input, textarea, select, [contenteditable="true"]');
  if (e.key === 'Escape') fecharMais();
  if (digitando || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); ir('registrar', { novo: Date.now() }); }
  if (e.key === '/') {
    const busca = $('.busca-input');
    if (busca) { e.preventDefault(); busca.focus(); }
  }
}

/* ---------- Início ---------- */
function iniciar() {
  aplicarPreferenciasVisuais();
  $('#logo-pc').innerHTML = logo(36);
  $('#logo-movel').innerHTML = logo(34);
  montarNavegacao();
  rotuloTema();
  rodapeSidebar();
  instalarOndulacao();

  $('#tema-pc').addEventListener('click', alternarTema);
  $('#tema-movel').addEventListener('click', alternarTema);
  $('#pular').addEventListener('click', (e) => { e.preventDefault(); $('#conteudo').focus(); });
  document.addEventListener('keydown', atalhos);
  window.addEventListener('hashchange', navegar);

  /* Páginas de leitura se atualizam sozinhas quando os dados mudam (ex.: noite salva pelo assistente). */
  let tAtualizar = 0;
  aoMudar((tipo) => {
    if ((tipo === 'registros' || tipo === 'metas') && ['dashboard', 'estatisticas', 'calendario', 'metas'].includes(paginaAtual)) {
      clearTimeout(tAtualizar);
      tAtualizar = setTimeout(() => { if (!document.querySelector('.rapido-ok')) navegar(); }, 300);
    }
  });
  aoMudar((tipo) => {
    if (tipo === 'prefs' || tipo === 'tudo') {
      const temaAntes = document.documentElement.dataset.tema;
      aplicarPreferenciasVisuais(); rotuloTema(); rodapeSidebar();
      atualizarMascote(paginaAtual);
      if (temaAntes !== document.documentElement.dataset.tema) navegar(); // redesenha gráficos com as cores do tema
    }
  });
  /* Alterações feitas em outra aba do mesmo navegador */
  window.addEventListener('storage', (e) => { if (e.key && e.key.startsWith('sonoemdia:')) location.reload(); });
  window.matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => { if (prefs().tema === 'sistema') { aplicarPreferenciasVisuais(); rotuloTema(); navegar(); } });

  iniciarMascote();
  navegar().finally(() => {
    const c = $('#carregando');
    c.classList.add('saindo');
    setTimeout(() => c.remove(), 450);
    if (deveMostrarBoasVindas()) setTimeout(abrirBoasVindas, 350);
  });
}

iniciar();
