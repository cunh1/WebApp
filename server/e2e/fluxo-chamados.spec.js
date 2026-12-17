import { test, expect } from '@playwright/test';

test('login é utilizável em diferentes tamanhos e oferece estado de senha visível', async ({ page }) => {
  await page.goto('/inicial.html');
  await page.getByRole('button', { name: 'Mostrar senha' }).click();
  await expect(page.locator('#senha')).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Ocultar senha' }).click();
  await expect(page.locator('#senha')).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Ativar tema escuro' }).click();

  for (const viewport of [{ width: 320, height: 640 }, { width: 375, height: 812 }, { width: 640, height: 900 }, { width: 768, height: 1024 }, { width: 1365, height: 768 }]) {
    await page.setViewportSize(viewport);
    const layout = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      login: document.querySelector('#nome').getBoundingClientRect(),
      panel: document.querySelector('.login-panel').getBoundingClientRect(),
      theme: document.documentElement.dataset.theme,
    }));
    expect(layout.overflow, `overflow horizontal em ${viewport.width}px`).toBe(false);
    expect(layout.login.width).toBeGreaterThan(0);
    expect(layout.login.left).toBeGreaterThanOrEqual(layout.panel.left);
    expect(layout.login.right).toBeLessThanOrEqual(layout.panel.right + 1);
    expect(layout.theme).toBe('dark');
  }
  await page.locator('#nome').fill('e2e_solicitante');
  await page.locator('#senha').fill('senha12345');
  await page.locator('#formLogin').evaluate((form) => form.requestSubmit());
  await expect(page).toHaveURL(/home\.html$/);
  await page.goto('/conta.html');
  await expect(page.locator('#listaSessoes')).toContainText('Este dispositivo');
  for (const viewport of [{ width: 320, height: 640 }, { width: 375, height: 812 }, { width: 768, height: 1024 }, { width: 1365, height: 768 }]) {
    await page.setViewportSize(viewport);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `área da conta com overflow em ${viewport.width}px`).toBe(true);
  }
});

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
