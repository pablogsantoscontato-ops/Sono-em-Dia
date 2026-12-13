/* Endereço e chave do Supabase do Sono em Dia, direto no código (como no Proficiency Study):
   o site publica sem configurar nada no GitHub.
   A chave abaixo é PUBLICÁVEL (feita para ficar no site). Quem protege os dados são as regras
   do banco (RLS): cada pessoa só lê e altera as próprias linhas. Nunca coloque aqui a service_role.
   Um arquivo .env com VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY ainda pode trocar o projeto (ex.: testes). */
const PADRAO_URL = 'https://ncjwtnffsfuqltyquchi.supabase.co';
const PADRAO_CHAVE = 'sb_publishable_DeyFU9p2t_42i4CuuteQ9w_lKgHJutH';
const env = import.meta.env || {};
export const SUPABASE_URL = (env.VITE_SUPABASE_URL || PADRAO_URL).trim();
export const SUPABASE_CHAVE = (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || PADRAO_CHAVE).trim();
export const configurado = /^https:\/\/.+/.test(SUPABASE_URL) && SUPABASE_CHAVE.length > 20;

/** Endereço para onde os links de e-mail (confirmação e nova senha) devem voltar. */
export function urlRetorno() {
  if (typeof location === 'undefined') return '';
  return location.origin + location.pathname;
}
