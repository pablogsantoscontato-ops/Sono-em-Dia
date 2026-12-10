/* Assistente flutuante (mascote no canto da tela).
   Nunca abre sozinho, não envia mensagens e não tem alertas.
   O painel só é criado na primeira vez que a pessoa abre. */
import { mascote, icone } from './icones.js';
import { prefs, salvarPrefs } from './armazenamento.js';
import { confirmar, aviso, $ } from './ui.js';

let botao = null, painel = null, chat = null, aberto = false, paginaAtual = '';

export function iniciarMascote() {
  const raiz = $('#mascote-raiz');
  botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'mascote-btn';
  botao.setAttribute('aria-label', 'Abrir o Assistente do Sono');
  botao.setAttribute('aria-expanded', 'false');
  botao.innerHTML = mascote(52);
  botao.addEventListener('click', abrir);
  raiz.appendChild(botao);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && aberto) { e.preventDefault(); fechar(); } });
}

export function atualizarMascote(pagina) {
  paginaAtual = pagina || paginaAtual;
  const visivel = prefs().mascote && paginaAtual !== 'assistente';
  if (!visivel && aberto) fechar(true);
  if (botao) botao.hidden = !visivel;
}

async function criarPainel() {
  const { criarChat } = await import('./chatbot/chat-ui.js');
  painel = document.createElement('section');
  painel.className = 'mascote-painel';
  painel.setAttribute('role', 'dialog');
  painel.setAttribute('aria-label', 'Assistente do Sono');
  painel.innerHTML = `<header class="mp-cab">
      <span class="mp-av">${mascote(30)}</span>
      <div class="mp-tit"><b>Assistente do Sono</b><small>Local · sem internet</small></div>
      <button type="button" class="btn-icone" data-a="cheia" title="Tela cheia" aria-label="Abrir em tela cheia" aria-pressed="false">${icone('expandir')}</button>
      <div class="mp-menu-wrap">
        <button type="button" class="btn-icone" data-a="menu" title="Mais opções" aria-label="Mais opções" aria-haspopup="menu" aria-expanded="false">${icone('pontos')}</button>
        <div class="mp-menu" role="menu" hidden>
          <button type="button" role="menuitem" data-a="limpar">${icone('vassoura')} Limpar conversa</button>
          <a role="menuitem" href="#assistente" data-a="pagina">${icone('assistente')} Abrir na página do assistente</a>
          <button type="button" role="menuitem" data-a="ocultar">${icone('olhoFechado')} Ocultar o mascote</button>
        </div>
      </div>
      <button type="button" class="btn-icone" data-a="min" title="Minimizar (Esc)" aria-label="Minimizar">${icone('minimizar')}</button>
    </header><div class="mp-corpo"></div>`;
  $('#mascote-raiz').appendChild(painel);
  chat = criarChat(painel.querySelector('.mp-corpo'), { compacto: true });
  painel.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    const menu = painel.querySelector('.mp-menu'), btnMenu = painel.querySelector('[data-a="menu"]');
    if (a !== 'menu') { menu.hidden = true; btnMenu.setAttribute('aria-expanded', 'false'); }
    if (a === 'menu') { menu.hidden = !menu.hidden; btnMenu.setAttribute('aria-expanded', String(!menu.hidden)); if (!menu.hidden) menu.querySelector('[role=menuitem]').focus(); }
    if (a === 'cheia') telaCheia(!painel.classList.contains('cheia'));
    if (a === 'pagina') fechar(true);
    if (a === 'min') fechar();
    if (a === 'limpar') chat.limpar();
    if (a === 'ocultar') {
      const ok = await confirmar({ titulo: 'Ocultar o assistente?', texto: 'O mascote some do canto da tela. Você pode reativá-lo em Configurações ou na página Assistente do Sono. Sua conversa não será apagada.', ok: 'Ocultar' });
      if (ok) { salvarPrefs({ mascote: false }); aviso('Assistente ocultado. Reative em Configurações.', 'info'); }
    }
  });
  document.addEventListener('click', (e) => {
    if (!painel.contains(e.target)) { painel.querySelector('.mp-menu').hidden = true; painel.querySelector('[data-a="menu"]').setAttribute('aria-expanded', 'false'); }
  });
  if (window.visualViewport) {
    const ajustar = () => {
      if (!aberto || window.innerWidth >= 768) { painel.style.removeProperty('--vv'); return; }
      painel.style.setProperty('--vv', window.visualViewport.height + 'px');
    };
    window.visualViewport.addEventListener('resize', ajustar);
  }
}

async function abrir() {
  if (!painel) await criarPainel();
  aberto = true;
  painel.classList.add('vis');
  botao.classList.add('aberto');
  botao.setAttribute('aria-expanded', 'true');
  if (window.visualViewport && window.innerWidth < 768) painel.style.setProperty('--vv', window.visualViewport.height + 'px');
  setTimeout(() => chat.focar(), 120);
}

function telaCheia(on) {
  painel.classList.toggle('cheia', on);
  document.documentElement.classList.toggle('chat-cheio', on);
  const b = painel.querySelector('[data-a="cheia"]');
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', on ? 'Sair da tela cheia' : 'Abrir em tela cheia');
  b.title = on ? 'Sair da tela cheia' : 'Tela cheia';
  b.innerHTML = icone(on ? 'reduzir' : 'expandir');
  setTimeout(() => chat.focar(), 60);
}

function fechar(silencioso) {
  if (!painel) return;
  if (painel.classList.contains('cheia')) telaCheia(false);
  aberto = false;
  painel.classList.remove('vis');
  botao.classList.remove('aberto');
  botao.setAttribute('aria-expanded', 'false');
  if (!silencioso && !botao.hidden) botao.focus();
}
