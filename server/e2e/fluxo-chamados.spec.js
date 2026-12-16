import { test, expect } from '@playwright/test';

async function entrar(page, login = 'e2e_solicitante') {
  await page.goto('/inicial.html');
  await page.locator('#nome').fill(login);
  await page.locator('#senha').fill('senha12345');
  await page.locator('#botao').click();
  await expect(page).toHaveURL(/home\.html$/);
}

test('login fictício inválido mostra erro sem sair da tela de entrada', async ({ page }) => {
  await page.goto('/inicial.html');
  await page.locator('#nome').fill('e2e_inexistente');
  await page.locator('#senha').fill('senha-incorreta');
  await page.locator('#botao').click();
  await expect(page.getByRole('alert')).toContainText('Login ou senha incorretos');
  await expect(page).toHaveURL(/inicial\.html$/);
});

test('solicitante abre e consulta chamado; operador autorizado atende e encerra; UI respeita papel', async ({ page }) => {
  const descricao = `Chamado E2E ${Date.now()}`;
  await entrar(page);
  await expect(page.locator('#linkUsuarios')).toBeHidden();
  await page.getByRole('button', { name: 'Incluir' }).click();
  await page.locator('#btnConfirmar').click();
  await expect(page).toHaveURL(/inclusao\.html$/);
  await page.locator('#Nchamado').fill(descricao);
  await page.locator('#Tipo').selectOption('T.I');
  await page.locator('#salvar').click();
  await expect(page).toHaveURL(/home\.html/);

  const linha = page.locator('#chamados tbody tr').first();
  await expect(linha).toContainText('Solicitante E2E');
  await linha.click();
  await expect(page.locator('#areaDetalhes')).toContainText(descricao);
  await expect(page.locator('#detalheAtendimento')).toHaveCount(0);
  await expect(page.locator('#detalheFechar')).toHaveCount(0);

  await page.locator('#alternarMenuPerfil').click();
  await page.locator('#sair').click();
  await expect(page).toHaveURL(/inicial\.html$/);
  await entrar(page, 'e2e_ti');
  const linhaOperador = page.locator('#chamados tbody tr').first();
  await expect(linhaOperador).toContainText('Solicitante E2E');
  await linhaOperador.click();
  await page.locator('#detalheAtendimento').click();
  await expect(page.locator('#detalhesConteudo')).toContainText('Em atendimento');
  await page.locator('#detalheFechar').click();
  await page.locator('#overlayCampoTexto').fill('Resolvido no teste E2E');
  await page.locator('#btnConfirmar').click();
  await expect(page.locator('#detalhesConteudo')).toContainText('Resolvido no teste E2E');
});

test('administração permanece negada ao solicitante comum', async ({ page }) => {
  await entrar(page);
  await page.goto('/usuarios.html');
  await expect(page).toHaveURL(/home\.html$/);
});
