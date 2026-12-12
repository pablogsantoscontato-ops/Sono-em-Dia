/* Interface do chat (reaproveitada pela página Assistente e pelo mascote).
   Todo texto é inserido com textContent: nada digitado vira HTML. */
import { icone, mascote } from '../icones.js';
import { confirmar, aviso } from '../ui.js';
import * as M from './motor.js';

export function criarChat(raiz, { compacto = false, aoLimpar } = {}) {
  raiz.classList.add('chat');
  if (compacto) raiz.classList.add('chat-compacto');
  raiz.innerHTML = `
    <div class="chat-msgs" tabindex="0" role="log" aria-live="polite" aria-label="Conversa com o Assistente do Sono"></div>
    <div class="chat-sugestoes" aria-label="Sugestões de perguntas"></div>
    <form class="chat-form" autocomplete="off">
      <div class="chat-campo">
        <textarea class="chat-input" rows="1" maxlength="600" placeholder="Pergunte sobre seu sono…" aria-label="Escreva sua mensagem"></textarea>
        <span class="chat-contador" aria-live="off">0/${M.LIMITES.MAX_CARACTERES}</span>
      </div>
      <button class="btn btn-primario chat-enviar" type="submit" aria-label="Enviar mensagem">${icone('enviar')}</button>
    </form>
    <p class="chat-aviso-medico">${M.AVISO_MEDICO}</p>`;
  const msgs = raiz.querySelector('.chat-msgs');
  const sug = raiz.querySelector('.chat-sugestoes');
  const form = raiz.querySelector('.chat-form');
  const input = raiz.querySelector('.chat-input');
  const cont = raiz.querySelector('.chat-contador');
  const btn = raiz.querySelector('.chat-enviar');
  let renderizadas = new Set();

  M.SUGESTOES.forEach((s) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip chip-sug'; b.textContent = s;
    b.addEventListener('click', () => { input.value = s; atualizarContador(); enviar(); });
    sug.appendChild(b);
  });

  function bolha(m, nova) {
    const el = document.createElement('div');
    el.className = `msg msg-${m.de === 'user' ? 'user' : 'bot'}${nova ? ' msg-nova' : ''}`;
    el.dataset.id = m.id;
    if (m.de !== 'user') {
      const av = document.createElement('span'); av.className = 'msg-avatar'; av.innerHTML = mascote(28); el.appendChild(av);
    }
    const corpo = document.createElement('div'); corpo.className = 'msg-corpo';
    const p = document.createElement('p'); p.textContent = m.texto; corpo.appendChild(p);
    if (m.botoes) {
      const bx = document.createElement('div'); bx.className = 'msg-botoes';
      m.botoes.forEach((b, i) => {
        const bt = document.createElement('button');
        bt.type = 'button';
        bt.className = 'btn ' + (b.tipo === 'sim' ? 'btn-sim' : b.tipo === 'nao' ? 'btn-nao' : 'btn-opcao');
        bt.textContent = b.rotulo;
        bt.disabled = !!m.usado;
        bt.addEventListener('click', () => { bx.querySelectorAll('button').forEach((x) => (x.disabled = true)); M.clicarBotao(m.id, i); });
        bx.appendChild(bt);
      });
      corpo.appendChild(bx);
    }
    el.appendChild(corpo);
    return el;
  }

  function render(evento) {
    const est = M.getEstado();
    const visiveis = est.mensagens.slice(-M.LIMITES.MAX_NA_TELA);
    if (evento === 'limpo' || evento === 'inicial') { msgs.innerHTML = ''; renderizadas = new Set(); }
    // remove as que saíram da janela visível
    const ids = new Set(visiveis.map((m) => m.id));
    [...msgs.querySelectorAll('.msg')].forEach((el) => { if (!ids.has(el.dataset.id)) { el.remove(); renderizadas.delete(el.dataset.id); } });
    msgs.querySelector('.digitando')?.remove();
    visiveis.forEach((m) => {
      if (renderizadas.has(m.id)) {
        if (m.usado) msgs.querySelector(`[data-id="${m.id}"]`)?.querySelectorAll('.msg-botoes button').forEach((b) => (b.disabled = true));
        return;
      }
      msgs.appendChild(bolha(m, evento !== 'inicial'));
      renderizadas.add(m.id);
    });
    if (!est.mensagens.length) {
      const boas = document.createElement('div');
      boas.className = 'chat-boas';
      boas.innerHTML = `${mascote(56)}<h3>Olá! Sou o Assistente do Sono.</h3><p>Pergunte sobre seu sono ou peça para eu fazer algo: <b>"dormi às 23h e acordei às 7h"</b> registra sua noite. Funciona aqui mesmo, sem internet e sem IA externa.</p>`;
      msgs.querySelector('.chat-boas') || msgs.appendChild(boas);
    } else msgs.querySelector('.chat-boas')?.remove();
    if (est.respondendo) {
      const d = document.createElement('div');
      d.className = 'msg msg-bot digitando';
      d.innerHTML = `<span class="msg-avatar">${mascote(28)}</span><div class="msg-corpo"><span class="pontos" aria-label="O assistente está digitando"><i></i><i></i><i></i></span></div>`;
      msgs.appendChild(d);
    }
    btn.disabled = est.respondendo;
    sug.hidden = est.mensagens.length > 2;
    msgs.scrollTop = msgs.scrollHeight;
  }

  function atualizarContador() {
    const n = input.value.length;
    cont.textContent = `${n}/${M.LIMITES.MAX_CARACTERES}`;
    cont.classList.toggle('excedeu', n > M.LIMITES.MAX_CARACTERES);
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
  }

  function enviar() {
    const r = M.enviar(input.value);
    if (!r.ok) { if (!r.silencioso) aviso(r.motivo, 'info'); return; }
    input.value = ''; atualizarContador();
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); enviar(); });
  input.addEventListener('input', atualizarContador);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } });

  const des = M.assinar(render);
  render('inicial');

  return {
    focar() { input.focus(); },
    preencher(t) { input.value = t; atualizarContador(); input.focus(); },
    async limpar() {
      const ok = await confirmar({ titulo: 'Limpar conversa?', texto: 'Isso apaga as mensagens da tela e o histórico salvo na sua conta.', ok: 'Limpar chat', perigo: true });
      if (ok) { M.limparHistorico(); aviso('Conversa apagada.'); aoLimpar && aoLimpar(); }
    },
    destruir() { des(); },
  };
}
