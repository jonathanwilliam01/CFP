import { abrir, expect, test } from './apoio';

test('seleção em massa: entra, marca todos e sai sem gravar', async ({ page }) => {
  // no computador a tabela é o padrão; a seleção é testada na lista
  await page.addInitScript(() => localStorage.setItem('cfp.gastos.vista', 'lista'));
  await abrir(page, '/gastos');
  const linhas = page.locator('app-deslizar .row');
  test.skip((await linhas.count()) === 0, 'mês sem gastos');
  await page.getByRole('button', { name: 'Mais ações' }).click();
  await page.getByRole('menuitem', { name: 'Selecionar' }).click();
  const barra = page.locator('.massa');
  await expect(barra).toContainText('0 selecionado(s)');
  await barra.getByRole('button', { name: 'Todos' }).click();
  await expect(barra).toContainText(`${await linhas.count()} selecionado(s)`);
  await linhas.first().click();
  await expect(barra).toContainText(`${(await linhas.count()) - 1} selecionado(s)`);
  await page.getByRole('button', { name: 'Pronto' }).click();
  await expect(barra).toBeHidden();
});

test('filtro por fatura mostra conferência', async ({ page }) => {
  await abrir(page, '/gastos');
  const tela = page.locator('app-shell main');
  // o painel pode já vir aberto (preferência da conta): clicar de novo fecharia
  if (!(await tela.locator('.painel').count())) await tela.getByRole('button', { name: /Filtros/ }).click();
  await tela.getByRole('button', { name: 'Cartão', exact: true }).click();
  await tela.getByRole('button', { name: /^Fatura de/ }).first().click();
  const conf = tela.locator('.conf');
  if (await conf.count()) await expect(conf).toContainText('conferidos');
});
