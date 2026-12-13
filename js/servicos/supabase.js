/* Cliente Supabase único para todo o site. */
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_CHAVE, configurado } from '../config/ambiente.js';

export const supabase = configurado
  ? createClient(SUPABASE_URL, SUPABASE_CHAVE, {
      auth: {
        flowType: 'pkce',          // links de e-mail voltam com ?code= (não conflita com as rotas em #)
        persistSession: true,      // sessão continua ao fechar e abrir o navegador
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'sonoemdia-auth',
      },
    })
  : null;
