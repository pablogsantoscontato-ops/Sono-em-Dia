/* Interface do chat (reaproveitada pela página Assistente e pelo mascote).
   Todo texto é inserido com textContent: nada digitado vira HTML. */
import { icone, mascote } from '../icones.js';
import { confirmar, aviso } from '../ui.js';
import * as M from './motor.js';

export function criarChat(raiz, { compacto = false, aoLimpar } = {}) {
  raiz.classList.add('chat');
  const idPainel = 'csp-' + Math.random().toString(36).slice(2, 8);
  if (compacto) raiz.classList.add('chat-compacto');
  raiz.innerHTML = `
    <div class="chat-msgs" tabindex="0" role="log" aria-live="polite" aria-label="Conversa com o Assistente do Sono"></div>
    <div class="chat-sug-painel" id="${idPainel}" role="dialog" aria-label="Sugestões" hidden>
      <div class="csp-cab"><b>Sugestões</b><button type="button" class="btn-icone csp-fechar" aria-label="Fechar sugestões">${icone('x')}</button></div>
      <div class="csp-corpo"></div>
    </div>
    <form class="chat-form" autocomplete="off">
      <button class="btn btn-sec chat-sug-btn" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="${idPainel}" title="Sugestões" aria-label="Sugestões">${icone('dicas')}<span>Sugestões</span></button>
      <div class="chat-campo">
        <textarea class="chat-input" rows="1" maxlength="600" placeholder="Ex.: 23:00 às 07:00" aria-label="Escreva sua mensagem"></textarea>
        <span class="chat-contador" aria-live="off">0/${M.LIMITES.MAX_CARACTERES}</span>
      </div>
      <button class="btn btn-primario chat-enviar" type="submit" aria-label="Enviar mensagem">${icone('enviar')}</button>
    </form>
    <p class="chat-aviso-medico">${M.AVISO_MEDICO}</p>`;
  const msgs = raiz.querySelector('.chat-msgs');
  const painel = raiz.querySelector('.chat-sug-painel');
  const btnSug = raiz.querySelector('.chat-sug-btn');
  const form = raiz.querySelector('.chat-form');
  const input = raiz.querySelector('.chat-input');
  const cont = raiz.querySelector('.chat-contador');
  const btn = raiz.querySelector('.chat-enviar');
  let renderizadas = new Set();

  // Um único botão "Sugestões" reúne os tópicos do site; cada tópico abre suas perguntas.
  const corpoSug = painel.querySelector('.csp-corpo');
  M.TOPICOS_SUGESTOES.forEach((tp) => {
    const grupo = document.createElement('details');
    grupo.className = 'csp-topico';
    const sm = document.createElement('summary');
    sm.innerHTML = `${icone(tp.icone)}<span></span>${icone('baixo', 'csp-seta')}`;
    sm.querySelector('span').textContent = tp.titulo;
    grupo.appendChild(sm);
    const lista = document.createElement('div'); lista.className = 'csp-itens';
    tp.itens.forEach((txt) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip chip-sug'; b.textContent = txt;
      b.addEventListener('click', () => { abrirSugestoes(false); input.value = txt; atualizarContador(); enviar(); });
      lista.appendChild(b);
    });
    grupo.appendChild(lista);
    // só um tópico aberto por vez
    grupo.addEventListener('toggle', () => { if (grupo.open) corpoSug.querySelectorAll('details[open]').forEach((d) => { if (d !== grupo) d.open = false; }); });
    corpoSug.appendChild(grupo);
  });
  function abrirSugestoes(abrir = painel.hidden) {
    painel.hidden = !abrir;
    btnSug.setAttribute('aria-expanded', String(abrir));
    btnSug.classList.toggle('ativo', abrir);
    if (abrir) painel.querySelector('summary')?.focus();
  }
  btnSug.addEventListener('click', () => abrirSugestoes());
  painel.querySelector('.csp-fechar').addEventListener('click', () => { abrirSugestoes(false); btnSug.focus(); });
  painel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); abrirSugestoes(false); btnSug.focus(); } });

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
        if (b.tipo === 'sugestoes') {
          bt.className = 'btn btn-opcao';
          bt.disabled = false;
          bt.addEventListener('click', () => abrirSugestoes(true));
        } else bt.addEventListener('click', () => { bx.querySelectorAll('button:not([data-livre])').forEach((x) => (x.disabled = true)); M.clicarBotao(m.id, i); });
        if (b.tipo === 'sugestoes') bt.dataset.livre = '1';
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
        if (m.usado) msgs.querySelector(`[data-id="${m.id}"]`)?.querySelectorAll('.msg-botoes button:not([data-livre])').forEach((b) => (b.disabled = true));
        return;
      }
      msgs.appendChild(bolha(m, evento !== 'inicial'));
      renderizadas.add(m.id);
    });
    if (!est.mensagens.length) {
      const boas = document.createElement('div');
      boas.className = 'chat-boas';
      boas.innerHTML = `${mascote(56)}<h3>Olá! Sou o Assistente do Sono.</h3><p>Pergunte sobre seu sono ou peça para eu fazer algo: mande os horários, como <b>"Dormi às 23:00 e acordei às 07:00"</b>, e eu registro sua noite. Toque em <b>Sugestões</b> para ver tudo o que eu sei fazer. Funciona aqui mesmo, sem internet e sem IA externa.</p>`;
      msgs.querySelector('.chat-boas') || msgs.appendChild(boas);
    } else msgs.querySelector('.chat-boas')?.remove();
    if (est.respondendo) {
      const d = document.createElement('div');
      d.className = 'msg msg-bot digitando';
      d.innerHTML = `<span class="msg-avatar">${mascote(28)}</span><div class="msg-corpo"><span class="pontos" aria-label="O assistente está digitando"><i></i><i></i><i></i></span></div>`;
      msgs.appendChild(d);
    }
    btn.disabled = est.respondendo;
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
      const ok = await confirmar({ titulo: 'Limpar conversa?', texto: 'Isso apaga as mensagens da tela e o histórico salvo na sua conta.', ok: 'Limpar conversa', perigo: true });
      if (ok) { M.limparHistorico(); aviso('Conversa apagada.'); aoLimpar && aoLimpar(); }
    },
    destruir() { des(); },
  };
}
