/* Autenticação (Supabase Auth): cadastro, login, logout, confirmação de e-mail e nova senha.
   Todas as mensagens de erro são traduzidas para português aqui, num lugar só. */
import { supabase } from './supabase.js';
import { urlRetorno } from '../config/ambiente.js';

const TRADUCOES = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/email not confirmed/i, 'Confirme seu e-mail antes de entrar. Procure a mensagem do Sono em Dia na sua caixa de entrada (e no spam).'],
  [/user already registered|already been registered/i, 'Já existe uma conta com este e-mail. Entre ou recupere a senha.'],
  [/password should be at least|password is too short/i, 'A senha precisa ter pelo menos 8 caracteres.'],
  [/weak.?password|password is known to be weak|pwned/i, 'Essa senha é fácil de adivinhar. Escolha outra.'],
  [/same.?password|should be different from the old/i, 'A nova senha precisa ser diferente da atual.'],
  [/rate limit|too many requests|security purposes/i, 'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.'],
  [/email address .* is invalid|invalid email|unable to validate email/i, 'Este e-mail não parece válido.'],
  [/email address not authorized|not authorized/i, 'O envio de e-mails do servidor ainda não está liberado para este endereço. Avise o responsável pelo site.'],
  [/error sending|smtp/i, 'Não foi possível enviar o e-mail agora. Tente de novo em alguns minutos.'],
  [/signups? not allowed|signup is disabled/i, 'Novos cadastros estão desativados no momento.'],
  [/auth session missing|session.*expired|invalid refresh token|jwt expired/i, 'Sua sessão expirou. Entre novamente.'],
  [/code verifier|both auth code and code verifier|invalid flow state|otp_expired|link is invalid or has expired/i, 'Este link já foi usado ou expirou. Peça um novo.'],
  [/failed to fetch|networkerror|network request failed|load failed/i, 'Sem conexão com o servidor. Verifique sua internet.'],
];
export function traduzirErro(e) {
  const msg = String((e && (e.message || e.error_description || e.msg)) || e || '');
  for (const [re, txt] of TRADUCOES) if (re.test(msg)) return txt;
  return 'Algo não saiu como esperado. Tente de novo.';
}

const resultado = (data, error) => (error ? { ok: false, erro: traduzirErro(error), bruto: error } : { ok: true, data });

export async function sessaoAtual() {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function cadastrar({ nome, email, senha }) {
  const { data, error } = await supabase.auth.signUp({
    email, password: senha,
    options: { data: { nome: (nome || '').slice(0, 40) }, emailRedirectTo: urlRetorno() },
  });
  if (error) return resultado(null, error);
  // Com confirmação ativa, o Supabase devolve usuário sem identidades quando o e-mail já existe.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { ok: false, erro: 'Já existe uma conta com este e-mail. Entre ou recupere a senha.' };
  }
  return { ok: true, data, precisaConfirmar: !data.session };
}

export async function entrar({ email, senha }) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha });
  return resultado(data, error);
}

export async function reenviarConfirmacao(email) {
  const { data, error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: urlRetorno() } });
  return resultado(data, error);
}

export async function pedirNovaSenha(email) {
  const { data, error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: urlRetorno() + '?recuperar=1' });
  return resultado(data, error);
}

export async function definirSenha(senha) {
  const { data, error } = await supabase.auth.updateUser({ password: senha });
  return resultado(data, error);
}

export async function trocarEmail(email) {
  const { data, error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: urlRetorno() });
  return resultado(data, error);
}

export async function sair() {
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  return resultado(null, error);
}

export function aoMudarSessao(fn) {
  const { data } = supabase.auth.onAuthStateChange((evento, sessao) => fn(evento, sessao));
  return () => data.subscription.unsubscribe();
}

/** Lê erros devolvidos na URL por links de e-mail (ex.: link expirado) e limpa a URL. */
export function erroNaUrl() {
  const q = new URLSearchParams(location.search);
  const h = new URLSearchParams(location.hash.replace(/^#/, '').split('?').pop());
  const cod = q.get('error_code') || h.get('error_code') || q.get('error') || h.get('error');
  const desc = q.get('error_description') || h.get('error_description') || '';
  return cod ? traduzirErro(cod + ' ' + desc) : null;
}
export function limparUrl() {
  if (!location.search && !/error|access_token/.test(location.hash)) return;
  const limpa = location.pathname + (location.hash && !/error|access_token|code=/.test(location.hash) ? location.hash : '');
  history.replaceState(null, '', limpa);
}
export const veioDeRecuperacao = () => new URLSearchParams(location.search).has('recuperar');
export const veioDeConfirmacao = () => new URLSearchParams(location.search).has('code') && !veioDeRecuperacao();

/** Regras simples de senha, mostradas antes de enviar. */
export function validarSenha(s) {
  if (!s || s.length < 8) return 'Use pelo menos 8 caracteres.';
  if (s.length > 72) return 'Use no máximo 72 caracteres.';
  if (!/[A-Za-zÀ-ÿ]/.test(s) || !/\d/.test(s)) return 'Misture letras e números.';
  return null;
}
export const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || '').trim());
