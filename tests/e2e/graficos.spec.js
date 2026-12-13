/* Gráficos com 30 anos de noites (10.958 registros reais no banco da conta de teste C). */
import { test, expect } from '@playwright/test';
import { EMAIL, entrar, vigiarConsole } from './apoio.js';

const HOJE_FUTURO = new Date('2056-12-10T09:00:00-03:00');
const PERIODOS = ['7 dias', '30 dias', '90 dias', '6 meses', '1 ano', '5 anos', '10 anos', 'Tudo'];

async function prepararLongTasks(page) {
  await page.addInitScript(() => {
    window.__longas = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__longas.push(e.duration))).observe({ type: 'longtask', buffered: true });
  });
}

async function abrirEstatisticas(page) {
  await page.evaluate(() => { location.hash = 'estatisticas'; });
  await page.locator('#g1').scrollIntoViewIfNeeded(); // o gráfico só é desenhado quando aparece na tela
  await expect(page.locator('#g1 canvas')).toBeVisible();
}

test('carrega 30 anos e mostra todos os períodos sem travar', async ({ page }) => {
  const fim = vigiarConsole(page);
  await page.clock.install({ time: HOJE_FUTURO });
  await prepararLongTasks(page);
  const t0 = Date.now();
  await entrar(page, EMAIL.C);
  const tCarga = Date.now() - t0;
  test.info().annotations.push({ type: 'tempo de login + leitura de 10.958 noites', description: `${tCarga} ms` });
  expect(tCarga).toBeLessThan(20_000);
  await abrirEstatisticas(page);
  const larg = await page.locator('#g1').evaluate((e) => e.clientWidth);
  for (const p of PERIODOS) {
    await page.getByRole('button', { name: p, exact: true }).click();
    await page.waitForTimeout(450);
    const pontos = Number(await page.locator('#g1').getAttribute('data-pontos'));
    const modo = await page.locator('#modo-txt').textContent();
    test.info().annotations.push({ type: `período ${p}`, description: `${pontos} barras · ${modo}` });
    expect(pontos).toBeGreaterThan(0);
    expect(pontos).toBeLessThanOrEqual(Math.max(24, Math.floor(larg / 7)));
    // canvas nunca maior que a caixa (sem cortes nem rolagem lateral)
    const caixa = await page.locator('#g1').boundingBox(); const cv = await page.locator('#g1 canvas').boundingBox();
    expect(cv.width).toBeLessThanOrEqual(caixa.width + 1);
  }
  expect(await page.locator('#modo-txt').textContent()).toBe('Média por ano');
  expect(await page.locator('#periodo-txt').textContent()).toContain('10958 noites registradas');
  const longas = await page.evaluate(() => window.__longas);
  test.info().annotations.push({ type: 'tarefas longas (>50ms)', description: `${longas.length}; maior ${Math.round(Math.max(0, ...longas))} ms` });
  expect(Math.max(0, ...longas)).toBeLessThan(1500);
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(sobra).toBeLessThanOrEqual(0);
  fim();
});

test('zoom por clique: ano → meses → semanas, e voltar', async ({ page }) => {
  await page.clock.install({ time: HOJE_FUTURO });
  await entrar(page, EMAIL.C);
  await abrirEstatisticas(page);
  await page.getByRole('button', { name: 'Tudo', exact: true }).click();
  await expect(page.locator('#modo-txt')).toHaveText('Média por ano');
  await page.locator('#g1').scrollIntoViewIfNeeded();
  const box = await page.locator('#g1 canvas').boundingBox();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.75);
  await expect(page.locator('#zoom-barra')).toBeVisible();
  await expect(page.locator('#modo-txt')).not.toHaveText('Média por ano');
  await page.getByRole('button', { name: 'Voltar ao período anterior' }).click();
  await expect(page.locator('#zoom-barra')).toBeHidden();
  await expect(page.locator('#modo-txt')).toHaveText('Média por ano');
});

test('navegação entre períodos (‹ ›) em 1 ano', async ({ page }) => {
  await page.clock.install({ time: HOJE_FUTURO });
  await entrar(page, EMAIL.C);
  await abrirEstatisticas(page);
  await page.getByRole('button', { name: '1 ano', exact: true }).click();
  await expect(page.locator('#periodo-txt')).toContainText('366 dias');
  const antes = await page.locator('#periodo-txt').textContent();
  await expect(page.getByRole('button', { name: 'Próximo período' })).toBeDisabled();
  await page.getByRole('button', { name: 'Período anterior' }).click();
  await expect(page.locator('#periodo-txt')).not.toHaveText(antes);
  await expect(page.locator('#periodo-txt')).toContainText('2055');
  await page.getByRole('button', { name: 'Próximo período' }).click();
  await expect(page.locator('#periodo-txt')).toHaveText(antes);
});

test('sem vazamento de memória ao trocar de página 20 vezes', async ({ page }) => {
  await page.clock.install({ time: HOJE_FUTURO });
  await entrar(page, EMAIL.C);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = await cdp.send('Performance.getMetrics'); return m.metrics.find((x) => x.name === 'JSHeapUsedSize').value; };
  await abrirEstatisticas(page);
  await page.getByRole('button', { name: 'Tudo', exact: true }).click();
  await page.evaluate(() => { location.hash = 'dashboard'; });
  await page.waitForTimeout(600);
  const base = await heap();
  for (let i = 0; i < 10; i++) {
    await abrirEstatisticas(page);
    await page.evaluate(() => { location.hash = 'dashboard'; });
    await expect(page.locator('.heroi')).toBeVisible();
  }
  await page.waitForTimeout(600);
  const final = await heap();
  test.info().annotations.push({ type: 'heap JS', description: `${(base / 1e6).toFixed(1)} MB → ${(final / 1e6).toFixed(1)} MB` });
  expect(final).toBeLessThan(base * 1.25);
  expect(await page.locator('canvas').count()).toBeLessThanOrEqual(2);
});

test('celular em pé e deitado: gráficos se ajustam à largura', async ({ page }) => {
  await page.clock.install({ time: HOJE_FUTURO });
  await page.setViewportSize({ width: 390, height: 844 });
  await entrar(page, EMAIL.C);
  await abrirEstatisticas(page);
  await page.getByRole('button', { name: '90 dias', exact: true }).click();
  await page.waitForTimeout(500);
  const emPe = Number(await page.locator('#g1').getAttribute('data-pontos'));
  expect(emPe).toBeLessThanOrEqual(Math.floor(390 / 7));
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(900);
  const deitado = Number(await page.locator('#g1').getAttribute('data-pontos'));
  test.info().annotations.push({ type: '90 dias', description: `em pé: ${emPe} barras · deitado: ${deitado} barras` });
  expect(deitado).toBeGreaterThanOrEqual(emPe);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
