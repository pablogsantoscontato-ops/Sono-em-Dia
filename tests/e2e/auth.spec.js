/* Autenticação real no Supabase (login, sessão, logout, proteção de rotas, troca de senha).
   Cadastro e "esqueci a senha" têm a resposta do servidor simulada: o envio real de e-mail
   para endereços de teste não é possível sem um SMTP próprio configurado no projeto. */
import { test, expect } from '@playwright/test';
import { EMAIL, SENHA, entrar, vigiarConsole, clienteComo } from './apoio.js';

test('rotas protegidas mostram a tela de acesso sem sessão', async ({ page }) => {
  const fim = vigiarConsole(page);
  await page.goto('/#estatisticas');
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await expect(page.locator('#sidebar')).toBeHidden();
  await expect(page.locator('#conteudo .pagina')).toHaveCount(0);
  fim();
});

test('senha errada mostra erro claro e não entra', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('E-mail').fill(EMAIL.A);
  await page.getByLabel('Senha', { exact: true }).fill('senha-errada-1');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos.');
  await expect(page.locator('#sidebar')).toBeHidden();
});

test('validação do formulário antes de enviar', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.getByLabel('E-mail').fill('sem-arroba');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('alert')).toContainText('não parece válido');
  await page.getByLabel('E-mail').fill('nova@exemplo.test');
  await page.getByLabel('Senha', { exact: true }).fill('curta');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('alert')).toContainText('8 caracteres');
  await page.getByRole('button', { name: 'Mostrar senha' }).click();
  await expect(page.getByLabel('Senha', { exact: true })).toHaveAttribute('type', 'text');
});

test('login real, sessão persistente ao recarregar e logout', async ({ page }) => {
  const fim = vigiarConsole(page);
  await entrar(page, EMAIL.A);
  await expect(page.locator('#sidebar-rodape')).toContainText(EMAIL.A);
  await page.reload();
  await expect(page.locator('#conteudo .pagina')).toBeVisible();
  await page.getByRole('button', { name: 'Sair da conta' }).click();
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  fim();
});

test('cadastro leva à tela de confirmação de e-mail (resposta simulada)', async ({ page }) => {
  await page.route('**/auth/v1/signup**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', email: 'nova@exemplo.test', identities: [{ id: 'x' }], confirmation_sent_at: new Date().toISOString() }) }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.getByLabel(/Como quer ser chamado/).fill('Nova');
  await page.getByLabel('E-mail').fill('nova@exemplo.test');
  await page.getByLabel('Senha', { exact: true }).fill('SenhaBoa123');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible();
  await expect(page.getByText('nova@exemplo.test')).toBeVisible();
});

test('recuperação de senha confirma o envio (resposta simulada)', async ({ page }) => {
  let corpo = null;
  await page.route('**/auth/v1/recover**', (r) => { corpo = r.request().postDataJSON(); r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); });
  await page.goto('/');
  await page.getByRole('button', { name: 'Esqueci minha senha' }).click();
  await page.getByLabel('E-mail').fill(EMAIL.A);
  await page.getByRole('button', { name: 'Enviar link' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'o link chega' })).toBeVisible();
  expect(corpo.email).toBe(EMAIL.A);
});

test('link de recuperação expirado mostra aviso e volta para pedir outro', async ({ page }) => {
  await page.goto('/?recuperar=1&error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
  await expect(page.getByRole('heading', { name: 'Recuperar senha' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('expirou');
  expect(page.url()).not.toContain('error');
});

test('alterar senha na conta (real) e entrar com a nova', async ({ page }) => {
  const nova = 'SenhaNova456';
  await entrar(page, EMAIL.B);
  await page.evaluate(() => { location.hash = 'config?secao=conta'; });
  await page.getByText('Alterar senha').click();
  await page.getByLabel('Nova senha', { exact: true }).fill(nova);
  await page.getByLabel('Repita a nova senha').fill(nova);
  await page.getByRole('button', { name: 'Salvar nova senha' }).click();
  await expect(page.locator('.aviso').filter({ hasText: 'Senha alterada.' })).toBeVisible();
  // a senha antiga deixa de valer e a nova funciona
  const { createClient } = await import('@supabase/supabase-js');
  const c = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  expect((await c.auth.signInWithPassword({ email: EMAIL.B, password: SENHA })).error).toBeTruthy();
  const ok = await c.auth.signInWithPassword({ email: EMAIL.B, password: nova });
  expect(ok.error).toBeNull();
  await c.auth.updateUser({ password: SENHA }); // devolve a senha de teste
  expect((await clienteComo(EMAIL.B)).user.email).toBe(EMAIL.B);
});
