/* Persistência online real: criar, editar, excluir, metas, sincronização e falta de internet. */
import { test, expect } from '@playwright/test';
import { EMAIL, entrar, vigiarConsole, clienteComo, esperarSalvo } from './apoio.js';

test.describe.configure({ mode: 'serial' });
const DATA = '2026-12-11';

test.beforeAll(async () => {
  const { c, user } = await clienteComo(EMAIL.B);
  await c.from('registros_sono').delete().eq('user_id', user.id);
  await c.from('perfis').update({ boas_vindas: true, meta_horas: 8 }).eq('id', user.id);
});

async function noServidor(data = DATA) {
  const { c } = await clienteComo(EMAIL.B);
  const { data: linhas, error } = await c.from('registros_sono').select('*').eq('data_dormir', data);
  if (error) throw error;
  return linhas;
}

test('criar registro salva no Supabase e mostra "Tudo salvo"', async ({ page }) => {
  const fim = vigiarConsole(page);
  await page.clock.install({ time: new Date('2026-12-12T09:00:00-03:00') });
  await entrar(page, EMAIL.B);
  await page.evaluate(() => { location.hash = 'registrar?novo=1'; });
  await page.locator('#f-dd').fill(DATA);
  await page.locator('#f-hd').fill('23:15');
  await page.locator('#f-ha').fill('07:05');
  await page.locator('#f-lat').fill('10');
  await page.getByRole('button', { name: 'Salvar registro' }).click();
  await esperarSalvo(page);
  const l = await noServidor();
  expect(l).toHaveLength(1);
  expect(l[0].hora_dormir).toBe('23:15:00');
  expect(l[0].latencia).toBe(10);
  // continua lá depois de recarregar (fonte = banco)
  await page.reload();
  await page.evaluate(() => { location.hash = 'registrar'; });
  await expect(page.locator('#hist-lista')).toContainText('11 de dezembro de 2026');
  fim();
});

test('editar e excluir registro refletem no banco', async ({ page }) => {
  const fim = vigiarConsole(page);
  await page.clock.install({ time: new Date('2026-12-12T09:00:00-03:00') });
  await entrar(page, EMAIL.B);
  await page.evaluate(() => { location.hash = 'registrar'; });
  await page.getByRole('button', { name: 'Editar registro de 11/12/2026' }).click();
  await page.locator('#f-ha').fill('08:00');
  await page.locator('#form-reg [type=submit]').click();
  await esperarSalvo(page);
  expect((await noServidor())[0].hora_acordar).toBe('08:00:00');
  await page.getByRole('button', { name: 'Excluir registro de 11/12/2026' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(page.locator('.aviso').filter({ hasText: 'Registro excluído' })).toBeVisible();
  await esperarSalvo(page);
  expect(await noServidor()).toHaveLength(0);
  fim();
});

test('metas e nome vão para o perfil da conta', async ({ page }) => {
  await entrar(page, EMAIL.B);
  await page.evaluate(() => { location.hash = 'config'; });
  await page.locator('#c-nome').fill('Bruno E2E');
  await page.locator('#c-nome').blur();
  await esperarSalvo(page);
  const { c, user } = await clienteComo(EMAIL.B);
  const { data } = await c.from('perfis').select('nome').eq('id', user.id).single();
  expect(data.nome).toBe('Bruno E2E');
});

test('sem internet: alteração fica guardada e é enviada quando a conexão volta', async ({ page, context }) => {
  await page.clock.install({ time: new Date('2026-12-12T09:00:00-03:00') });
  await entrar(page, EMAIL.B);
  await page.waitForLoadState('networkidle'); // páginas pré-carregadas em segundo plano
  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.evaluate(() => { location.hash = 'registrar?novo=1'; });
  await page.locator('#f-dd').fill('2026-12-10');
  await page.locator('#f-hd').fill('22:40');
  await page.locator('#f-ha').fill('06:30');
  await page.getByRole('button', { name: 'Salvar registro' }).click();
  await expect(page.locator('#sync-pc .sr-only')).toHaveText(/Sem internet\. 1 alteração guardada/);
  // a fila sobrevive a fechar a aba: está no aparelho
  const fila = await page.evaluate(() => Object.keys(localStorage).find((k) => k.startsWith('sonoemdia:fila:')));
  expect(fila).toBeTruthy();
  expect(await noServidor('2026-12-10')).toHaveLength(0);
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await esperarSalvo(page);
  expect(await noServidor('2026-12-10')).toHaveLength(1);
});

test('servidor fora do ar: tenta de novo sem perder a alteração', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-12T09:00:00-03:00') });
  await entrar(page, EMAIL.B);
  let falhas = 0;
  await page.route('**/rest/v1/registros_sono**', (r) => (r.request().method() !== 'GET' && falhas++ < 2 ? r.fulfill({ status: 503, body: 'indisponível' }) : r.continue()));
  await page.evaluate(() => { location.hash = 'registrar'; });
  await page.getByRole('button', { name: 'Excluir registro de 10/12/2026' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(page.locator('#sync-pc .sr-only')).toHaveText(/aguardando o servidor/);
  await esperarSalvo(page);
  expect(falhas).toBeGreaterThanOrEqual(2);
  expect(await noServidor('2026-12-10')).toHaveLength(0);
});
