/* ==========================================================
   Sono em Dia — inicialização, navegação e casca do aplicativo.
   ========================================================== */
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/instrument-sans';
import { PAGINAS, lerRota, ir } from './rotas.js';
import { icone, logo } from './icones.js';
import { $, $$, aplicarPreferenciasVisuais, instalarOndulacao, escalonar, esc, aviso, confirmar } from './ui.js';
import { prefs, salvarPrefs, aoMudar, carregarDados, aoRecusarServidor, usuarioAtual, limparCopiaLocal } from './armazenamento.js';
import { destruirTodos } from './graficos.js';
import { configurado } from './config/ambiente.js';
import * as Auth from './servicos/auth.js';
import * as Sync from './servicos/sincronizacao.js';
import { mostrarAuth, esconderAuth } from './auth/telaAuth.js';
import { montarStatusSync } from './componentes/statusSync.js';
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
  const u = usuarioAtual() || {};
  const nome = p.nome || (u.email || '').split('@')[0];
  $('#sidebar-rodape').innerHTML = `<a class="rodape-user" href="#config?secao=conta" title="Abrir sua conta">
      <span class="avatar">${nome ? esc(nome[0].toUpperCase()) : icone('usuario')}</span>
      <span class="rodape-txt"><b>${esc(nome || 'Sua conta')}</b><small>${esc(u.email || '')}</small></span></a>
    <div class="rodape-linha"><span id="sync-pc"></span>
      <button type="button" class="btn-icone btn-sair" id="sair-pc" aria-label="Sair da conta" title="Sair da conta">${icone('sair')}</button></div>`;
  $('#sair-pc').addEventListener('click', sairDaConta);
  if (pararSyncPc) pararSyncPc();
  pararSyncPc = montarStatusSync($('#sync-pc'));
}
let pararSyncPc = null;

/** Sai da conta neste aparelho, garantindo antes que nada fique sem enviar. */
export async function sairDaConta() {
  if (Sync.temPendencias()) {
    aviso('Enviando suas últimas alterações…', 'info', 2000);
    const ok = await Sync.esvaziar();
    if (!ok && !(await confirmar({ titulo: 'Sair sem enviar tudo?', texto: 'Algumas alterações ainda não chegaram ao servidor, provavelmente por falta de internet. Se sair agora, elas serão perdidas.', ok: 'Sair mesmo assim', cancelar: 'Continuar conectado', perigo: true }))) return;
    Sync.descartarFila();
  }
  saindo = true;
  await limparCopiaLocal(); // a cópia das noites neste aparelho sai junto com a sessão
  await Auth.sair();
  location.replace(location.pathname);
}
let saindo = false;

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
    main.innerHTML = '<div class="pagina"><div class="card"><h2>Esta página não abriu</h2><p>Verifique sua internet e recarregue o site.</p></div></div>';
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
    raiz.innerHTML = '<div class="card"><h2>Esta página não abriu</h2><p>O restante do site continua funcionando. Recarregue a página para tentar de novo.</p></div>';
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

/* ---------- Início do aplicativo (depois do login e da leitura dos dados) ---------- */
function iniciarApp() {
  document.body.classList.remove('modo-auth');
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
    if ((tipo === 'registros' || tipo === 'metas' || tipo === 'tudo') && ['dashboard', 'estatisticas', 'calendario', 'metas'].includes(paginaAtual)) {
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
  /* Tema trocado em outra aba do mesmo navegador */
  window.addEventListener('storage', (e) => { if (e.key === 'sonoemdia:prefs') { aplicarPreferenciasVisuais(); rotuloTema(); } });
  /* Servidor recusou uma alteração: os dados foram relidos da conta. */
  aoRecusarServidor(() => aviso('O servidor não aceitou uma alteração. Recarregamos seus dados da conta.', 'erro', 5000));
  /* Fechar a aba com envios pendentes: o navegador pergunta (a fila também fica guardada no aparelho). */
  window.addEventListener('beforeunload', (e) => { if (!saindo && Sync.temPendencias() && navigator.onLine) { e.preventDefault(); e.returnValue = ''; } });
  montarStatusSync($('#sync-movel'), { compacto: true });
  window.matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => { if (prefs().tema === 'sistema') { aplicarPreferenciasVisuais(); rotuloTema(); navegar(); } });

  iniciarMascote();
  return navegar().finally(() => {
    esconderCarregando();
    preCarregarPaginas();
    if (deveMostrarBoasVindas()) setTimeout(abrirBoasVindas, 350);
  });
}

/* Depois que o Início aparece, baixa as demais páginas em segundo plano:
   assim o site continua navegável mesmo se a internet cair depois. */
function preCarregarPaginas() {
  const ocioso = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
  ocioso(() => {
    PAGINAS.forEach((p) => import(`./paginas/${p.id}.js`).catch(() => {}));
    import('./graficos.js').then((g) => g.carregarChart()).catch(() => {});
    import('./chatbot/chat-ui.js').catch(() => {});
  });
}

/* ---------- Tela de carregamento ---------- */
function esconderCarregando() {
  const c = $('#carregando');
  if (!c) return;
  c.classList.add('saindo');
  setTimeout(() => c.remove(), 450);
}
function textoCarregando(txt) {
  const t = $('#carregando-txt');
  if (t) t.textContent = txt;
}

/* ---------- Sessão: proteção de rotas ---------- */
let appIniciado = false;
async function entrarNoApp(sessao, mensagem = '') {
  if (appIniciado) return;
  esconderAuth();
  if (!$('#carregando')) document.body.insertAdjacentHTML('beforeend', '<div id="carregando" class="carregando"><p id="carregando-txt" role="status"></p></div>');
  $('#carregando').classList.remove('saindo');
  textoCarregando('Carregando suas noites…');
  try {
    await carregarDados(sessao.user, (feito, total) => textoCarregando(`Carregando suas noites… ${Math.round((feito / total) * 100)}%`));
  } catch (e) {
    console.error(e);
    $('#carregando').innerHTML = `<div class="carregando-erro" role="alert"><h1>Não foi possível carregar seus dados</h1>
      <p>${e.temporario ? 'Sem resposta do servidor. Verifique sua internet e tente de novo.' : 'O servidor recusou a leitura. Tente entrar novamente.'}</p>
      <div class="linha-btn"><button class="btn btn-primario" id="tentar">Tentar de novo</button><button class="btn btn-fantasma" id="sair-erro">Sair da conta</button></div></div>`;
    $('#tentar').onclick = () => location.reload();
    $('#sair-erro').onclick = async () => { await Auth.sair(); location.replace(location.pathname); };
    return;
  }
  appIniciado = true;
  await iniciarApp();
  if (mensagem) aviso(mensagem);
}

async function inicializar() {
  aplicarPreferenciasVisuais();
  if (!configurado) {
    $('#carregando').innerHTML = `<div class="carregando-erro" role="alert"><h1>Configuração incompleta</h1>
      <p>Defina <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> (veja o arquivo <code>.env.example</code>).</p></div>`;
    return;
  }
  const erroUrl = Auth.erroNaUrl();
  const recuperacao = Auth.veioDeRecuperacao();
  const confirmacao = Auth.veioDeConfirmacao();
  let modoRecuperacao = recuperacao;
  Auth.aoMudarSessao((evento) => {
    if (evento === 'PASSWORD_RECOVERY' && !appIniciado) { modoRecuperacao = true; esconderCarregando(); mostrarAuth({ tela: 'novaSenha', onEntrar: entrarNoApp }); }
    if (evento === 'SIGNED_OUT' && appIniciado && !saindo) location.replace(location.pathname); // sessão encerrada em outra aba
  });
  const sessao = await Auth.sessaoAtual(); // também conclui links de e-mail (?code=)
  Auth.limparUrl();
  if (sessao && modoRecuperacao) { esconderCarregando(); mostrarAuth({ tela: 'novaSenha', onEntrar: entrarNoApp }); return; }
  if (!sessao) {
    esconderCarregando();
    const aviso = erroUrl || (recuperacao ? 'Este link de recuperação já foi usado ou expirou. Peça um novo.' : confirmacao ? 'E-mail confirmado. Entre com seu e-mail e senha.' : '');
    mostrarAuth({ tela: recuperacao ? 'esqueci' : 'entrar', aviso, avisoTipo: confirmacao && !erroUrl ? 'ok' : 'erro', onEntrar: entrarNoApp });
    return;
  }
  await entrarNoApp(sessao, confirmacao ? 'E-mail confirmado. Boas-vindas ao Sono em Dia!' : '');
}

inicializar();
