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
      <button type="button" class="btn-icone" data-a="limpar" title="Limpar conversa" aria-label="Limpar conversa">${icone('vassoura')}</button>
      <button type="button" class="btn-icone" data-a="ocultar" title="Ocultar assistente" aria-label="Ocultar assistente">${icone('olhoFechado')}</button>
      <button type="button" class="btn-icone" data-a="min" title="Minimizar (Esc)" aria-label="Minimizar">${icone('minimizar')}</button>
    </header><div class="mp-corpo"></div>`;
  $('#mascote-raiz').appendChild(painel);
  chat = criarChat(painel.querySelector('.mp-corpo'), { compacto: true });
  painel.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'min') fechar();
    if (a === 'limpar') chat.limpar();
    if (a === 'ocultar') {
      const ok = await confirmar({ titulo: 'Ocultar o assistente?', texto: 'O mascote some do canto da tela. Você pode reativá-lo em Configurações ou na página Assistente do Sono. Sua conversa não será apagada.', ok: 'Ocultar' });
      if (ok) { salvarPrefs({ mascote: false }); aviso('Assistente ocultado. Reative em Configurações.', 'info'); }
    }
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

function fechar(silencioso) {
  if (!painel) return;
  aberto = false;
  painel.classList.remove('vis');
  botao.classList.remove('aberto');
  botao.setAttribute('aria-expanded', 'false');
  if (!silencioso && !botao.hidden) botao.focus();
}
