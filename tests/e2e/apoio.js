/* Funções compartilhadas pelos testes de ponta a ponta. */
import { expect } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

export const SENHA = process.env.E2E_SENHA;
export const EMAIL = { A: process.env.E2E_EMAIL_A, B: process.env.E2E_EMAIL_B, C: process.env.E2E_EMAIL_C, D: process.env.E2E_EMAIL_D };

/** Registra erros de console e de página; o teste falha se houver algum. */
export function vigiarConsole(page) {
  const erros = [];
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  page.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  return () => expect(erros, 'console sem erros').toEqual([]);
}

export async function entrar(page, email, { tema } = {}) {
  if (tema) await page.addInitScript((t) => localStorage.setItem('sonoemdia:prefs', JSON.stringify({ tema: t })), tema);
  await page.goto('/');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.locator('#conteudo .pagina')).toBeVisible();
}

/** Cliente Supabase "de fora" (como outra pessoa usando a API), logado com a conta indicada. */
export async function clienteComo(email) {
  const c = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await c.auth.signInWithPassword({ email, password: SENHA });
  if (error) throw error;
  return { c, user: data.user };
}

export async function esperarSalvo(page) {
  await expect(page.locator('#sync-pc .sr-only, #sync-movel .sr-only').first()).toHaveText(/Tudo salvo|salvos na sua conta/, { timeout: 20_000 });
}
