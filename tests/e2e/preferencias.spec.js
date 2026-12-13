/* Apagar todos os dados pelo assistente ("Eu confirmo") e ocultar métricas das Estatísticas. */
import { test, expect } from '@playwright/test';
import { EMAIL, entrar, vigiarConsole, clienteComo, esperarSalvo } from './apoio.js';

const AGORA = new Date('2026-12-14T09:00:00-03:00');

async function vivas(email) {
  const { c } = await clienteComo(email);
  const { count, error } = await c.from('registros_sono').select('id', { count: 'exact', head: true }).eq('apagado', false);
  if (error) throw error;
  return count;
}

async function falar(page, texto) {
  const campo = page.getByLabel('Escreva sua mensagem');
  await campo.fill(texto);
  await page.getByRole('button', { name: 'Enviar mensagem' }).click();
  await expect(page.locator('.chat-msgs .pontos')).toHaveCount(0);
  await page.waitForTimeout(1100); // intervalo mínimo entre mensagens
}

test.describe('apagar todos os dados pelo assistente', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    const { c, user } = await clienteComo(EMAIL.D);
    await c.from('registros_sono').delete().eq('user_id', user.id);
    const noites = ['2026-12-10', '2026-12-11', '2026-12-12'].map((d, i) => ({
      user_id: user.id, data_dormir: d, hora_dormir: '23:00', data_acordar: `2026-12-${11 + i}`, hora_acordar: '07:00',
    }));
    const { error } = await c.from('registros_sono').insert(noites);
    if (error) throw error;
    await c.from('perfis').update({ boas_vindas: true, nome: 'Teste D', meta_horas: 7.5 }).eq('id', user.id);
  });

  test('sem "Eu confirmo" exato nada é apagado; com ele, só a conta logada é apagada', async ({ page }) => {
    const fim = vigiarConsole(page);
    const totalA = await vivas(EMAIL.A);
    expect(await vivas(EMAIL.D)).toBe(3);
    await page.clock.install({ time: AGORA });
    await entrar(page, EMAIL.D);
    await page.evaluate(() => { location.hash = 'assistente'; });
    const msgs = page.locator('.chat-msgs');

    await falar(page, 'Apagar todos os meus dados');
    await expect(msgs).toContainText('digite exatamente "Eu confirmo"');

    await falar(page, 'sim');
    await expect(msgs).toContainText('Não apaguei nada');
    await falar(page, 'eu confirmo'); // sem pedido pendente e em minúsculas: não apaga
    await page.waitForTimeout(2000);
    expect(await vivas(EMAIL.D)).toBe(3);

    await falar(page, 'Apagar todos os meus dados');
    await falar(page, 'Eu confirmo');
    await expect(msgs).toContainText('apaguei todos os seus dados');
    await esperarSalvo(page);
    await expect.poll(() => vivas(EMAIL.D), { timeout: 20_000 }).toBe(0);
    const { c, user } = await clienteComo(EMAIL.D);
    const { data: perfil } = await c.from('perfis').select('nome, meta_horas').eq('id', user.id).single();
    expect(perfil.nome).toBe('');
    expect(Number(perfil.meta_horas)).toBe(8);
    expect(await vivas(EMAIL.A)).toBe(totalA); // outra conta intacta
    fim();
  });
});

test('ocultar e exibir métricas, salvo na conta', async ({ page, browser }) => {
  const fim = vigiarConsole(page);
  const { c, user } = await clienteComo(EMAIL.A);
  await c.from('ajustes').delete().eq('user_id', user.id).eq('chave', 'metricas_ocultas');
  await page.clock.install({ time: AGORA });
  await entrar(page, EMAIL.A);
  await page.evaluate(() => { location.hash = 'estatisticas'; });
  await page.getByRole('button', { name: 'Tudo', exact: true }).click();
  const resumo = page.locator('#resumo');
  await expect(resumo.locator('.tile')).toHaveCount(7);

  await page.getByRole('button', { name: 'Mostrar ou ocultar métricas' }).click();
  const painel = page.locator('#m-painel');
  await painel.getByRole('button', { name: 'Média diária' }).click();
  await painel.getByRole('button', { name: 'Evolução' }).click();
  await expect(resumo.locator('.tile')).toHaveCount(5);
  await expect(resumo).not.toContainText('Média diária');
  await expect(resumo).not.toContainText('Evolução');
  await expect(painel.getByRole('button', { name: 'Média diária' })).toHaveAttribute('aria-pressed', 'false');
  await esperarSalvo(page);
  await expect.poll(async () => (await c.from('ajustes').select('valor').eq('user_id', user.id).eq('chave', 'metricas_ocultas').maybeSingle()).data?.valor, { timeout: 20_000 }).toEqual(['media', 'evolucao']);

  // Outro aparelho (navegador limpo) com a mesma conta: as métricas continuam ocultas.
  const ctx2 = await browser.newContext({ locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const p2 = await ctx2.newPage();
  await p2.clock.install({ time: AGORA });
  await entrar(p2, EMAIL.A);
  await p2.evaluate(() => { location.hash = 'estatisticas'; });
  await p2.getByRole('button', { name: 'Tudo', exact: true }).click();
  await expect(p2.locator('#resumo .tile')).toHaveCount(5);
  await ctx2.close();

  // Exibir de novo
  await painel.getByRole('button', { name: 'Média diária' }).click();
  await painel.getByRole('button', { name: 'Evolução' }).click();
  await expect(resumo.locator('.tile')).toHaveCount(7);
  await esperarSalvo(page);
  await expect.poll(async () => (await c.from('ajustes').select('valor').eq('user_id', user.id).eq('chave', 'metricas_ocultas').maybeSingle()).data?.valor, { timeout: 20_000 }).toEqual([]);
  fim();
});
