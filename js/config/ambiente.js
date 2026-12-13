/* Configuração lida das variáveis de ambiente (arquivo .env, ou variáveis do GitHub Actions no deploy).
   Somente a chave PUBLICÁVEL do Supabase vai para o navegador; a segurança dos dados vem das políticas RLS. */
const env = import.meta.env || {};
export const SUPABASE_URL = (env.VITE_SUPABASE_URL || '').trim();
export const SUPABASE_CHAVE = (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim();
export const configurado = /^https:\/\/.+/.test(SUPABASE_URL) && SUPABASE_CHAVE.length > 20;

/** Endereço para onde os links de e-mail (confirmação e nova senha) devem voltar. */
export function urlRetorno() {
  if (typeof location === 'undefined') return '';
  return location.origin + location.pathname;
}
