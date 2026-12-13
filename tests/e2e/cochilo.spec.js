/* Noite e cochilo no mesmo dia, de verdade no Supabase: formulário, calendário, estatísticas e assistente. */
import { test, expect } from '@playwright/test';
import { EMAIL, entrar, vigiarConsole, clienteComo, esperarSalvo } from './apoio.js';

test.describe.configure({ mode: 'serial' });
const DIA = '2026-12-20', HOJE = '2026-12-21';
const AGORA = new Date('2026-12-21T18:00:00-03:00');

async function doDia(data) {
  const { c } = await clienteComo(EMAIL.A);
  const { data: l, error } = await c.from('registros_sono').select('tipo,hora_dormir,hora_acordar,latencia').eq('data_dormir', data).eq('apagado', false).order('hora_dormir');
  if (error) throw error;
  return l;
}
async function falar(page, texto) {
  await page.getByLabel('Escreva sua mensagem').fill(texto);
  await page.getByRole('button', { name: 'Enviar mensagem' }).click();
  await expect(page.locator('.chat-msgs .pontos')).toHaveCount(0);
  await page.waitForTimeout(1100);
}

test.beforeAll(async () => {
  const { c, user } = await clienteComo(EMAIL.A);
  await c.from('registros_sono').delete().eq('user_id', user.id).in('data_dormir', [DIA, HOJE]);
  await c.from('perfis').update({ boas_vindas: true, meta_horas: 8 }).eq('id', user.id);
  await c.from('conversas_assistente').delete().eq('user_id', user.id);
});

test('formulário: noite + cochilo no mesmo dia; segunda noite vira cochilo', async ({ page }) => {
  const fim = vigiarConsole(page);
  await page.clock.install({ time: AGORA });
  await entrar(page, EMAIL.A);
  await page.evaluate(() => { location.hash = 'registrar?novo=1'; });
  await page.locator('#f-dd').fill(DIA);
  await page.locator('#f-hd').fill('00:30');
  await page.locator('#f-ha').fill('07:00');
  await page.getByRole('button', { name: 'Salvar registro' }).click();
  await esperarSalvo(page);

  await page.locator('label', { hasText: 'Cochilo' }).first().click();
  await expect(page.locator('#form-tit')).toContainText('Novo cochilo');
  await page.locator('#f-dd').fill(DIA);
  await page.locator('#f-hd').fill('14:00');
  await page.locator('#f-ha').fill('15:30');
  await expect(page.locator('#previa')).toContainText('Sono total do dia');
  await expect(page.locator('#previa')).toContainText('8h');
  await page.getByRole('button', { name: 'Salvar cochilo' }).click();
  await esperarSalvo(page);
  expect((await doDia(DIA)).map((r) => r.tipo)).toEqual(['noite', 'cochilo']);
  await expect(page.locator('#hist-lista')).toContainText('cochilo');

  // Outra "noite" no mesmo dia: o site oferece salvar como cochilo.
  await page.locator('label', { hasText: 'Noite' }).first().click();
  await page.locator('#f-dd').fill(DIA);
  await page.locator('#f-hd').fill('18:00');
  await page.locator('#f-ha').fill('18:20');
  await page.getByRole('button', { name: 'Salvar registro' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar como cochilo' }).click();
  await esperarSalvo(page);
  expect((await doDia(DIA)).map((r) => r.tipo)).toEqual(['noite', 'cochilo', 'cochilo']);

  // Horário que cruza: recusado, nada novo no banco.
  await page.locator('label', { hasText: 'Cochilo' }).first().click();
  await page.locator('#f-dd').fill(DIA);
  await page.locator('#f-hd').fill('15:00');
  await page.locator('#f-ha').fill('16:00');
  await page.getByRole('button', { name: 'Salvar cochilo' }).click();
  await expect(page.locator('#erros')).toContainText('cruza com o cochilo');
  expect(await doDia(DIA)).toHaveLength(3);
  fim();
});

test('banco recusa duas noites na mesma data, mas aceita cochilos', async () => {
  const { c } = await clienteComo(EMAIL.A);
  const noite = await c.from('registros_sono').insert({ data_dormir: DIA, hora_dormir: '22:00', data_acordar: '2026-12-21', hora_acordar: '23:00' });
  expect(noite.error).not.toBeNull();
  const longo = await c.from('registros_sono').insert({ tipo: 'cochilo', data_dormir: DIA, hora_dormir: '19:00', data_acordar: '2026-12-21', hora_acordar: '05:00' });
  expect(longo.error, 'cochilo de 10h é recusado').not.toBeNull();
});

test('calendário e estatísticas mostram o dia somado', async ({ page }) => {
  const fim = vigiarConsole(page);
  await page.clock.install({ time: AGORA });
  await entrar(page, EMAIL.A);
  await page.evaluate(() => { location.hash = 'calendario?mes=2026-12'; });
  await page.locator(`[data-dia="${DIA}"]`).click();
  const det = page.locator('#cal-detalhe');
  await expect(det).toContainText('Sono no dia');
  await expect(det).toContainText('8h 20min');
  await expect(det).toContainText('Cochilo');
  await page.evaluate(() => { location.hash = 'estatisticas'; });
  await expect(page.locator('#resumo')).toContainText('Cochilos');
  await expect(page.locator('#periodo-txt')).toContainText('2 cochilos');
  await expect(page.locator('#g1 canvas')).toBeVisible();
  fim();
});

test('assistente: "Cochilei das 16:00 às 16:30" salva um cochilo', async ({ page }) => {
  const fim = vigiarConsole(page);
  await page.clock.install({ time: AGORA });
  await entrar(page, EMAIL.A);
  await page.evaluate(() => { location.hash = 'assistente'; });
  const msgs = page.locator('.chat-msgs');
  await falar(page, 'Cochilei das 16:00 às 16:30');
  await expect(msgs).toContainText('Entendi assim: cochilo de 21/12/2026');
  await page.locator('.msg-botoes button', { hasText: 'Salvar' }).last().click();
  await expect(msgs).toContainText('Quanto tempo você levou');
  await page.waitForTimeout(1100);
  await falar(page, '5');
  await page.locator('.msg-botoes button', { hasText: 'Pular' }).last().click();
  await expect(msgs).toContainText('Confira: cochilo');
  await page.locator('.msg-botoes button', { hasText: 'Salvar' }).last().click();
  await expect(msgs).toContainText('Cochilo salvo!');
  await esperarSalvo(page);
  expect(await doDia(HOJE)).toEqual([{ tipo: 'cochilo', hora_dormir: '16:00:00', hora_acordar: '16:30:00', latencia: 5 }]);
  fim();
});
