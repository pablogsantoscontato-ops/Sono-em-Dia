/* ==========================================================
   Telas de acesso: entrar, criar conta, confirmar e-mail, recuperar e definir senha.
   Mostradas no lugar do aplicativo enquanto não há sessão (proteção de rotas).
   ========================================================== */
import * as Auth from '../servicos/auth.js';
import { icone, logo } from '../icones.js';
import { $, esc } from '../ui.js';
import { faixaNoiteHTML } from '../componentes/faixaNoite.js';

let raiz = null;
let aoEntrar = () => {};
let emailLembrado = '';
let esperaReenvio = 0;

const campoSenha = (id, rotulo, auto, dica = '') => `
  <div class="campo">
    <label for="${id}">${rotulo}</label>
    <div class="senha-caixa">
      <input id="${id}" name="${id}" type="password" autocomplete="${auto}" required minlength="${auto === 'new-password' ? 8 : 1}" maxlength="72"${dica ? ` aria-describedby="${id}-dica"` : ''}>
      <button type="button" class="senha-ver" data-ver="${id}" aria-label="Mostrar senha" aria-pressed="false">${icone('olho')}</button>
    </div>
    ${dica ? `<p class="campo-dica" id="${id}-dica">${dica}</p>` : ''}
  </div>`;
const campoEmail = (valor = '') => `
  <div class="campo"><label for="a-email">E-mail</label>
    <input id="a-email" name="email" type="email" autocomplete="email" inputmode="email" required value="${esc(valor)}" spellcheck="false" autocapitalize="off"></div>`;

const TELAS = {
  entrar: () => `
    <h1 class="auth-titulo">Entrar</h1>
    <p class="auth-sub">Acompanhe seu sono de qualquer aparelho.</p>
    <form class="auth-form" data-acao="entrar" novalidate>
      ${campoEmail(emailLembrado)}
      ${campoSenha('a-senha', 'Senha', 'current-password')}
      <div class="auth-erro" role="alert" hidden></div>
      <div class="auth-ok" role="status" hidden></div>
      <button class="btn btn-primario btn-bloco" type="submit">Entrar</button>
    </form>
    <div class="auth-links">
      <button type="button" class="link" data-ir="esqueci">Esqueci minha senha</button>
      <p>Ainda não tem conta? <button type="button" class="link" data-ir="cadastrar">Criar conta</button></p>
    </div>`,
  cadastrar: () => `
    <h1 class="auth-titulo">Criar conta</h1>
    <p class="auth-sub">Suas noites ficam salvas na sua conta, não no navegador, com acesso só seu.</p>
    <form class="auth-form" data-acao="cadastrar" novalidate>
      <div class="campo"><label for="a-nome">Como quer ser chamado <span class="opcional">(opcional)</span></label>
        <input id="a-nome" name="nome" autocomplete="given-name" maxlength="40"></div>
      ${campoEmail(emailLembrado)}
      ${campoSenha('a-senha', 'Senha', 'new-password', 'Pelo menos 8 caracteres, com letras e números.')}
      <div class="auth-erro" role="alert" hidden></div>
      <button class="btn btn-primario btn-bloco" type="submit">Criar conta</button>
    </form>
    <div class="auth-links"><p>Já tem conta? <button type="button" class="link" data-ir="entrar">Entrar</button></p></div>`,
  confirmar: () => `
    <div class="auth-icone">${icone('email')}</div>
    <h1 class="auth-titulo">Confirme seu e-mail</h1>
    <p class="auth-sub">Enviamos um link para <b>${esc(emailLembrado)}</b>. Abra a mensagem e toque em <b>Confirmar e-mail</b> para ativar sua conta. Se não encontrar, olhe também no spam.</p>
    <div class="auth-erro" role="alert" hidden></div>
    <div class="auth-ok" role="status" hidden></div>
    <button type="button" class="btn btn-sec btn-bloco" data-acao-btn="reenviar">Reenviar e-mail</button>
    <div class="auth-links"><button type="button" class="link" data-ir="entrar">Voltar para entrar</button></div>`,
  esqueci: () => `
    <h1 class="auth-titulo">Recuperar senha</h1>
    <p class="auth-sub">Informe o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.</p>
    <form class="auth-form" data-acao="esqueci" novalidate>
      ${campoEmail(emailLembrado)}
      <div class="auth-erro" role="alert" hidden></div>
      <div class="auth-ok" role="status" hidden></div>
      <button class="btn btn-primario btn-bloco" type="submit">Enviar link</button>
    </form>
    <div class="auth-links"><button type="button" class="link" data-ir="entrar">Voltar para entrar</button></div>`,
  novaSenha: () => `
    <h1 class="auth-titulo">Crie uma nova senha</h1>
    <p class="auth-sub">Depois de salvar, você já entra no Sono em Dia.</p>
    <form class="auth-form" data-acao="novaSenha" novalidate>
      ${campoSenha('a-senha', 'Nova senha', 'new-password', 'Pelo menos 8 caracteres, com letras e números.')}
      ${campoSenha('a-senha2', 'Repita a nova senha', 'new-password')}
      <div class="auth-erro" role="alert" hidden></div>
      <button class="btn btn-primario btn-bloco" type="submit">Salvar nova senha</button>
    </form>`,
};

/** Mostra a tela de acesso. `inicial` pode trazer um aviso (ex.: link expirado). */
export function mostrarAuth({ tela = 'entrar', aviso = '', avisoTipo = 'erro', onEntrar } = {}) {
  if (onEntrar) aoEntrar = onEntrar;
  document.body.classList.add('modo-auth');
  if (!raiz) {
    raiz = document.createElement('div');
    raiz.className = 'auth';
    raiz.id = 'auth';
    raiz.innerHTML = `
      <aside class="auth-arte" aria-hidden="true">
        <div class="auth-marca">${logo(40)}<span>Sono em Dia</span></div>
        <div class="auth-noites">${noitesExemplo()}</div>
        <p class="auth-lema">Cada faixa é uma noite: quando você deitou, quando acordou e quanto dormiu.</p>
      </aside>
      <main class="auth-painel" id="auth-painel" tabindex="-1">
        <div class="auth-marca auth-marca-movel">${logo(34)}<span>Sono em Dia</span></div>
        <div class="auth-cartao" id="auth-cartao"></div>
        <p class="auth-rodape">Ferramenta de acompanhamento pessoal. Não substitui orientação médica.</p>
      </main>`;
    document.body.appendChild(raiz);
    raiz.addEventListener('click', clique);
    raiz.addEventListener('submit', enviar);
  }
  ir(tela);
  if (aviso) mensagem(aviso, avisoTipo);
}

export function esconderAuth() {
  document.body.classList.remove('modo-auth');
  if (raiz) { raiz.remove(); raiz = null; }
}

function noitesExemplo() {
  // Uma semana ilustrativa (apenas decoração da tela de acesso).
  const n = [['23:10', '06:50'], ['23:40', '07:05'], ['22:55', '06:40'], ['00:20', '07:30'], ['23:05', '06:55'], ['00:50', '09:10'], ['23:30', '08:20']];
  const dias = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
  return n.map(([d, a], i) => `<div class="auth-noite"><span>${dias[i]}</span>${faixaNoiteHTML({ dormir: d, acordar: a, metaDormir: '23:00', metaAcordar: '07:00', compacta: true })}</div>`).join('');
}

function ir(tela) {
  const c = $('#auth-cartao', raiz);
  c.dataset.tela = tela;
  c.innerHTML = TELAS[tela]();
  c.classList.remove('troca'); void c.offsetWidth; c.classList.add('troca');
  document.title = { entrar: 'Entrar', cadastrar: 'Criar conta', confirmar: 'Confirme seu e-mail', esqueci: 'Recuperar senha', novaSenha: 'Nova senha' }[tela] + ' · Sono em Dia';
  const foco = c.querySelector('input:not([value=""]) ~ * input, input[value=""], input:not([value])') || c.querySelector('input') || c.querySelector('button');
  setTimeout(() => { const vazio = [...c.querySelectorAll('input')].find((i) => !i.value); (vazio || foco)?.focus(); }, 30);
}

function mensagem(texto, tipo = 'erro') {
  const c = $('#auth-cartao', raiz);
  const er = c.querySelector('.auth-erro'), ok = c.querySelector('.auth-ok');
  if (er) er.hidden = true; if (ok) ok.hidden = true;
  const alvo = tipo === 'ok' ? ok : er;
  if (!alvo) return;
  alvo.textContent = texto; alvo.hidden = false;
}

function ocupado(form, sim, texto) {
  const b = form.querySelector('[type="submit"], [data-acao-btn]');
  if (!b) return;
  if (sim) { b.dataset.rotulo = b.textContent; b.textContent = texto; b.disabled = true; b.setAttribute('aria-busy', 'true'); }
  else { b.textContent = b.dataset.rotulo || b.textContent; b.disabled = false; b.removeAttribute('aria-busy'); }
}

function marcarInvalido(input, msg) {
  input.setAttribute('aria-invalid', 'true');
  input.focus();
  mensagem(msg);
  input.addEventListener('input', () => input.removeAttribute('aria-invalid'), { once: true });
}

async function clique(e) {
  const irPara = e.target.closest('[data-ir]');
  if (irPara) { const email = $('#a-email', raiz)?.value; if (email) emailLembrado = email.trim(); ir(irPara.dataset.ir); return; }
  const ver = e.target.closest('[data-ver]');
  if (ver) {
    const inp = $('#' + ver.dataset.ver, raiz);
    const mostrar = inp.type === 'password';
    inp.type = mostrar ? 'text' : 'password';
    ver.setAttribute('aria-pressed', String(mostrar));
    ver.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
    ver.innerHTML = icone(mostrar ? 'olhoFechado' : 'olho');
    return;
  }
  const btn = e.target.closest('[data-acao-btn="reenviar"]');
  if (btn) {
    if (Date.now() < esperaReenvio) { mensagem(`Aguarde ${Math.ceil((esperaReenvio - Date.now()) / 1000)} segundos para reenviar.`); return; }
    btn.disabled = true; const rot = btn.textContent; btn.textContent = 'Enviando…';
    const r = await Auth.reenviarConfirmacao(emailLembrado);
    btn.disabled = false; btn.textContent = rot;
    if (r.ok) { esperaReenvio = Date.now() + 60000; mensagem('E-mail reenviado. Pode levar alguns minutos para chegar.', 'ok'); }
    else mensagem(r.erro);
  }
}

async function enviar(e) {
  e.preventDefault();
  const form = e.target;
  const acao = form.dataset.acao;
  const email = form.querySelector('#a-email');
  const senha = form.querySelector('#a-senha');
  if (email) {
    email.value = email.value.trim();
    if (!email.value) return marcarInvalido(email, 'Informe seu e-mail.');
    if (!Auth.emailValido(email.value)) return marcarInvalido(email, 'Este e-mail não parece válido. Confira se tem @ e o domínio, como nome@exemplo.com.');
    emailLembrado = email.value;
  }

  if (acao === 'entrar') {
    if (!senha.value) return marcarInvalido(senha, 'Informe sua senha.');
    ocupado(form, true, 'Entrando…');
    const r = await Auth.entrar({ email: email.value, senha: senha.value });
    ocupado(form, false);
    if (!r.ok) {
      if (/confirme seu e-mail/i.test(r.erro)) { ir('confirmar'); mensagem(r.erro); return; }
      mensagem(r.erro); senha.select(); return;
    }
    aoEntrar(r.data.session);
  }

  if (acao === 'cadastrar') {
    const prob = Auth.validarSenha(senha.value);
    if (prob) return marcarInvalido(senha, prob);
    ocupado(form, true, 'Criando conta…');
    const r = await Auth.cadastrar({ nome: form.querySelector('#a-nome').value.trim(), email: email.value, senha: senha.value });
    ocupado(form, false);
    if (!r.ok) { mensagem(r.erro); return; }
    if (r.precisaConfirmar) { esperaReenvio = Date.now() + 60000; ir('confirmar'); }
    else aoEntrar(r.data.session);
  }

  if (acao === 'esqueci') {
    ocupado(form, true, 'Enviando…');
    const r = await Auth.pedirNovaSenha(email.value);
    ocupado(form, false);
    if (!r.ok) { mensagem(r.erro); return; }
    mensagem('Se houver uma conta com esse e-mail, o link chega em alguns minutos. Confira também o spam.', 'ok');
  }

  if (acao === 'novaSenha') {
    const s2 = form.querySelector('#a-senha2');
    const prob = Auth.validarSenha(senha.value);
    if (prob) return marcarInvalido(senha, prob);
    if (senha.value !== s2.value) return marcarInvalido(s2, 'As duas senhas estão diferentes.');
    ocupado(form, true, 'Salvando…');
    const r = await Auth.definirSenha(senha.value);
    ocupado(form, false);
    if (!r.ok) { mensagem(r.erro); return; }
    const sessao = await Auth.sessaoAtual();
    aoEntrar(sessao, 'Nova senha salva.');
  }
}
