import { test, expect } from './test';

test.describe('Layout Responsivo (Desktop 1366x768 e Mobile 360x740)', () => {
  test('Home cabe inteira em 1366x768 sem rolagem vertical nem horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const metrics = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      scrollH: document.documentElement.scrollHeight,
      clientH: document.documentElement.clientHeight,
    }));

    expect(metrics.scrollW).toBeLessThanOrEqual(metrics.clientW + 1);
    expect(metrics.scrollH).toBeLessThanOrEqual(metrics.clientH + 4);
  });

  test('Home e Lobby em 360x740 (mobile) sem overflow, sem sobreposição e sem corte no botão Sair', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');

    // Home sem overflow horizontal
    const homeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(homeOverflow).toBeLessThanOrEqual(1);

    // Preenche apelido, escolhe Pavão e cria sala para validar o header do Lobby em 360px
    await page.getByLabel('Seu Apelido').fill('MobileTest');
    await page.getByRole('button', { name: 'Pavão', exact: true }).click();
    await page.getByRole('button', { name: /Criar Nova Sala/i }).click();

    await expect(page).toHaveURL(/\/sala\/[A-Z0-9]{4}$/);
    await expect(page.getByText('Assentos do Bando')).toBeVisible();

    try {
      // Zero overflow horizontal no Lobby mobile
      const lobbyOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(lobbyOverflow).toBeLessThanOrEqual(1);

      // Botão do Código da Sala, Copiar Link, WhatsApp e Sair
      const codeBtn = page.getByTitle('Clique para copiar o código da sala');
      const copyLinkBtn = page.getByRole('button', { name: /Copiar Link/i });
      const whatsappLink = page.getByRole('link', { name: /WhatsApp/i });
      const leaveBtn = page.getByRole('button', { name: 'Sair da sala' });

      await expect(codeBtn).toBeVisible();
      await expect(copyLinkBtn).toBeVisible();
      await expect(whatsappLink).toBeVisible();
      await expect(leaveBtn).toBeVisible();

      const codeBox = await codeBtn.boundingBox();
      const copyBox = await copyLinkBtn.boundingBox();
      const waBox = await whatsappLink.boundingBox();
      const leaveBox = await leaveBtn.boundingBox();

      expect(codeBox).not.toBeNull();
      expect(copyBox).not.toBeNull();
      expect(waBox).not.toBeNull();
      expect(leaveBox).not.toBeNull();

      // Sem interseção entre código e Copiar Link
      const intersects =
        codeBox!.x < copyBox!.x + copyBox!.width &&
        codeBox!.x + codeBox!.width > copyBox!.x &&
        codeBox!.y < copyBox!.y + copyBox!.height &&
        codeBox!.y + codeBox!.height > copyBox!.y;
      expect(intersects).toBe(false);

      // Botões WhatsApp e Sair totalmente dentro dos 360px
      expect(waBox!.x + waBox!.width).toBeLessThanOrEqual(360);
      expect(leaveBox!.x).toBeGreaterThanOrEqual(0);
      expect(leaveBox!.x + leaveBox!.width).toBeLessThanOrEqual(360);
    } finally {
      // Sai da sala para apagar a sala de teste do banco automaticamente
      const leaveBtn = page.getByRole('button', { name: 'Sair da sala' });
      if (await leaveBtn.isVisible().catch(() => false)) {
        await leaveBtn.click();
        await expect(page).toHaveURL(/\/$/, { timeout: 10_000 }).catch(() => undefined);
      }
    }
  });
});
