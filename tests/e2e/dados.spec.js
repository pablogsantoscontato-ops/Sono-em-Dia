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

/** Noites vivas daquela data (as apagadas ficam marcadas com apagado = true). */
async function noServidor(data = DATA, { apagadas = false } = {}) {
  const { c } = await clienteComo(EMAIL.B);
  const { data: linhas, error } = await c.from('registros_sono').select('*').eq('data_dormir', data).eq('apagado', apagadas);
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
  // exclusão marcada: a linha fica como apagada (sem observação) para os outros aparelhos
  const apagadas = await noServidor(DATA, { apagadas: true });
  expect(apagadas).toHaveLength(1);
  expect(apagadas[0].obs).toBe('');
  fim();
});

test('outro aparelho recebe só as mudanças (cópia local + exclusão marcada)', async ({ browser }) => {
  const D2 = '2026-12-10';
  const p1 = await (await browser.newContext()).newPage();
  const p2 = await (await browser.newContext()).newPage();
  for (const p of [p1, p2]) { await p.clock.install({ time: new Date('2026-12-12T09:00:00-03:00') }); await entrar(p, EMAIL.B); }
  // aparelho 1 cria a noite
  await p1.evaluate(() => { location.hash = 'registrar?novo=1'; });
  await p1.locator('#f-dd').fill(D2);
  await p1.locator('#f-hd').fill('23:00');
  await p1.locator('#f-ha').fill('07:00');
  await p1.getByRole('button', { name: 'Salvar registro' }).click();
  // "Tudo salvo" já aparece antes do envio (a fila espera um instante): confere no servidor.
  await expect.poll(async () => (await noServidor(D2)).length, { timeout: 20_000 }).toBe(1);
  // aparelho 2 recarrega: a noite chega pela leitura incremental e fica na cópia local
  await p2.reload();
  await p2.evaluate(() => { location.hash = 'registrar'; });
  await expect(p2.locator('#hist-lista')).toContainText('10 de dezembro de 2026');
  const naCopia = await p2.evaluate(async () => {
    const dbs = await indexedDB.databases();
    return dbs.some((d) => d.name.startsWith('sono-em-dia:'));
  });
  expect(naCopia).toBe(true);
  // aparelho 1 exclui; aparelho 2 recarrega e a noite some
  await p1.evaluate(() => { location.hash = 'registrar'; });
  await p1.getByRole('button', { name: 'Excluir registro de 10/12/2026' }).click();
  await p1.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();
  await expect.poll(async () => (await noServidor(D2)).length, { timeout: 20_000 }).toBe(0);
  await p2.reload();
  await p2.evaluate(() => { location.hash = 'registrar'; });
  await expect(p2.locator('#hist-qtd')).toBeVisible(); // histórico já carregou (senão o "não contém" passa cedo demais)
  await expect(p2.locator('main')).not.toContainText('10 de dezembro de 2026');
  // mesma data pode ser registrada de novo depois de apagada
  await p2.evaluate(() => { location.hash = 'registrar?novo=1'; });
  await p2.locator('#f-dd').fill(D2);
  await p2.locator('#f-hd').fill('22:30');
  await p2.locator('#f-ha').fill('06:30');
  await p2.getByRole('button', { name: 'Salvar registro' }).click();
  await esperarSalvo(p2);
  await expect.poll(async () => (await noServidor(D2)).length, { timeout: 20_000 }).toBe(1);
  await p1.context().close(); await p2.context().close();
  const { c } = await clienteComo(EMAIL.B); // deixa a data livre para os próximos testes
  await c.from('registros_sono').delete().eq('data_dormir', D2);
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
