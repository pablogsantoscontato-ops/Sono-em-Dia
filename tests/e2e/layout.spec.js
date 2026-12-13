/* Layout responsivo, temas e contraste (WCAG 2.2 AA via axe) em vários aparelhos emulados. */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { EMAIL, entrar, vigiarConsole } from './apoio.js';

const PAGINAS = ['dashboard', 'registrar', 'estatisticas', 'calendario', 'metas', 'planejador', 'assistente', 'perguntas', 'dicas', 'ajuda', 'sobre', 'config'];

for (const tema of ['escuro', 'claro']) {
  test(`tela de acesso — tema ${tema}`, async ({ page }, info) => {
    await page.addInitScript((t) => localStorage.setItem('sonoemdia:prefs', JSON.stringify({ tema: t })), tema);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
    await page.screenshot({ path: `test-results/telas/${info.project.name}-acesso-${tema}.png` });
  });

  test(`todas as páginas — tema ${tema}`, async ({ page }, info) => {
    const fim = vigiarConsole(page);
    await page.clock.install({ time: new Date('2027-02-28T10:00:00-03:00') });
    await entrar(page, EMAIL.A, { tema });
    for (const pg of PAGINAS) {
      await page.evaluate((h) => { location.hash = h; }, pg);
      await expect(page.locator('#conteudo .pagina')).toBeVisible();
      await page.waitForTimeout(700);
      // rola até o fim para desenhar os gráficos sob demanda
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); });
      await page.waitForTimeout(500);
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(sobra, `${pg}: rolagem lateral`).toBeLessThanOrEqual(0);
      const fora = await page.evaluate(() => [...document.querySelectorAll('#conteudo *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && getComputedStyle(e).position !== 'fixed' && !e.closest('.segmentos, .busca-chips, .chat-sugestoes, .tabela-rolagem, .cal-ano-rolagem'); }).map((e) => e.className || e.tagName).slice(0, 5));
      expect(fora, `${pg}: elementos fora da tela`).toEqual([]);
      const axe = await new AxeBuilder({ page }).include('#conteudo').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(axe.violations.map((v) => `${pg} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
      if (['dashboard', 'estatisticas', 'registrar', 'config'].includes(pg)) await page.screenshot({ path: `test-results/telas/${info.project.name}-${pg}-${tema}.png`, fullPage: true });
    }
    const axeCasca = await new AxeBuilder({ page }).exclude('#conteudo').exclude('#mascote-raiz').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(axeCasca.violations.map((v) => `casca ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([]);
    fim();
  });
}
