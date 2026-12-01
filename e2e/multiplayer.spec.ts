import type { BrowserContext, Page } from '@playwright/test';
import { test, expect, startPageCoverage, flushPageCoverage } from './test';

async function safeLeaveRoom(page: Page): Promise<void> {
  try {
    if (!page.url().includes('/sala/')) return;
    const leaveBtn = page.getByRole('button', { name: 'Sair da sala' });
    if (!(await leaveBtn.isVisible().catch(() => false))) return;
    await leaveBtn.click();

    // Se estiver em fase ativa, confirma no modal
    const confirmBtn = page.getByRole('dialog').getByRole('button', { name: /^Sair$/i });
    const hasConfirm = await confirmBtn
      .waitFor({ state: 'visible', timeout: 800 })
      .then(() => true)
      .catch(() => false);
    if (hasConfirm) {
      await confirmBtn.click();
    }

    await page.waitForURL(/\/$/, { timeout: 8_000 }).catch(() => undefined);
  } catch {
    // ignore cleanup errors
  }
}

test.describe('Fluxo Multiplayer Real (Lobby, Cartola {JOGADOR}, Saída + Toast e Rodada Completa)', () => {
  test('Host + 2 Convidados: Cartola Secreta, saída no Lobby com toast, saída em ANSWERING sem travar e revoada', async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const hostCtx: BrowserContext = await browser.newContext({
      viewport: { width: 1366, height: 768 },
    });
    const guest1Ctx: BrowserContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const guest2Ctx: BrowserContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });

    const hostPage = await hostCtx.newPage();
    const guest1Page = await guest1Ctx.newPage();
    const guest2Page = await guest2Ctx.newPage();
    await startPageCoverage(hostPage, guest1Page, guest2Page);

    try {
      // 1. Host (Ana) cria a sala com Corvo
      await hostPage.goto('/');
      await hostPage.getByLabel('Seu Apelido').fill('Ana');
      await hostPage.getByRole('button', { name: 'Corvo', exact: true }).click();
      await hostPage.getByRole('button', { name: /Criar Nova Sala/i }).click();

      await expect(hostPage).toHaveURL(/\/sala\/([A-Z0-9]{4})$/);
      const roomCode = hostPage.url().match(/\/sala\/([A-Z0-9]{4})$/)![1];
      await expect(hostPage.getByText('Assentos do Bando')).toBeVisible();

      // 2. Convidado 1 (Beto) entra via código pela Home
      await guest1Page.goto('/');
      await guest1Page.getByLabel('Seu Apelido').fill('Beto');
      await guest1Page.getByRole('button', { name: 'Papagaio', exact: true }).click();
      await guest1Page.getByLabel('Código da sala').fill(roomCode);
      await guest1Page.getByRole('button', { name: /Entrar/i }).click();

      await expect(guest1Page).toHaveURL(new RegExp(`/sala/${roomCode}$`));
      await guest1Page.getByRole('button', { name: /Entrar no Lobby/i }).click();
      await expect(guest1Page.getByText('Assentos do Bando')).toBeVisible();

      // 3. Convidado 2 (Caio) entra por link direto na sala
      await guest2Page.goto(`/sala/${roomCode}`);
      await guest2Page.getByLabel('Seu Apelido').fill('Caio');
      await guest2Page.getByRole('button', { name: /Entrar no Lobby/i }).click();
      await expect(guest2Page.getByText('Assentos do Bando')).toBeVisible();

      // Todos veem 3 / 12 no Lobby
      await expect(hostPage.getByText('3 / 12')).toBeVisible();
      await expect(guest1Page.getByText('3 / 12')).toBeVisible();

      // 4. Convidado Beto envia pergunta na Cartola Secreta com {JOGADOR}
      await guest1Page
        .getByPlaceholder(/Ex\.: Quem sobreviveria/i)
        .fill('Qual superpoder combina com {JOGADOR}?');
      await guest1Page.getByRole('button', { name: /Enviar \(0\/2\)/i }).click();
      await expect(guest1Page.getByText(/Pergunta colocada na cartola/i)).toBeVisible();

      // Host vê a contagem na aba Cartola (1)
      await expect(hostPage.getByRole('tab', { name: /Cartola \(1\)/i })).toBeVisible();

      // 5. Caio sai no Lobby (saída direta sem confirmação) -> Ana e Beto veem toast e contagem cai para 2 / 12
      await guest2Page.getByRole('button', { name: 'Sair da sala' }).click();
      await expect(guest2Page).toHaveURL(/\/$/);
      await expect(hostPage.getByText('Caio saiu da sala')).toBeVisible();
      await expect(guest1Page.getByText('Caio saiu da sala')).toBeVisible();
      await expect(hostPage.getByText('2 / 12')).toBeVisible();

      // 6. Caio volta para testar saída durante ANSWERING
      await guest2Page.goto(`/sala/${roomCode}`);
      await guest2Page.getByLabel('Seu Apelido').fill('Caio');
      await guest2Page.getByRole('button', { name: /Entrar no Lobby/i }).click();
      await expect(hostPage.getByText('3 / 12')).toBeVisible();

      // 7. Host inicia a partida
      await hostPage.getByRole('button', { name: /Começar Partida/i }).click();

      // Todos entram em ANSWERING e a pergunta da Cartola Secreta resolveu {JOGADOR} para um nome real
      await expect(hostPage.getByText(/Qual superpoder combina com (Ana|Beto|Caio)\?/)).toBeVisible();
      await expect(guest1Page.getByText(/Qual superpoder combina com (Ana|Beto|Caio)\?/)).toBeVisible();
      await expect(hostPage.getByText('{JOGADOR}')).toHaveCount(0);

      // 8. Ana e Beto respondem "Voar"
      await hostPage.getByPlaceholder('Escreva sua resposta aqui...').fill('Voar');
      await hostPage.getByRole('button', { name: /Travar Resposta/i }).click();
      await expect(hostPage.getByText('Resposta na mesa')).toBeVisible();

      await guest1Page.getByPlaceholder('Escreva sua resposta aqui...').fill('Voar');
      await guest1Page.getByRole('button', { name: /Travar Resposta/i }).click();
      await expect(guest1Page.getByText('Resposta na mesa')).toBeVisible();

      // 9. Caio sai no meio de ANSWERING -> exige confirmação -> confirma -> rodada avança automaticamente para GROUPING!
      await guest2Page.getByRole('button', { name: 'Sair da sala' }).click();
      await expect(guest2Page.getByRole('dialog')).toContainText(
        'Seu pássaro será removido da partida.'
      );
      await guest2Page.getByRole('dialog').getByRole('button', { name: /^Sair$/i }).click();
      await expect(guest2Page).toHaveURL(/\/$/);

      // Ana e Beto avançam automaticamente para a Mesa de Julgamento (GROUPING) sem travar!
      await expect(hostPage.getByRole('button', { name: /Soltar os Pássaros/i })).toBeVisible({
        timeout: 12_000,
      });
      // Autor secreto revelado na Mesa de Julgamento
      await expect(hostPage.getByText('Pergunta enviada por Beto')).toBeVisible();

      // 10. Host solta os pássaros -> BIRDS_FLYING (Harmonia Total!)
      await hostPage.getByRole('button', { name: /Soltar os Pássaros/i }).click();
      await expect(hostPage.getByText(/Harmonia Total/i)).toBeVisible({ timeout: 12_000 });
      await expect(guest1Page.getByText(/Harmonia Total/i)).toBeVisible({ timeout: 12_000 });

      // Confirma zero overflow horizontal em BIRDS_FLYING no mobile (guest1 = 390px)
      const flyingOverflow = await guest1Page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(flyingOverflow).toBeLessThanOrEqual(1);

      await expect(hostPage.getByRole('button', { name: /Próxima Rodada/i })).toBeVisible();
    } finally {
      // Limpa todos os jogadores para remover a sala de teste do Supabase
      await safeLeaveRoom(guest2Page);
      await safeLeaveRoom(guest1Page);
      await safeLeaveRoom(hostPage);
      await flushPageCoverage(hostPage, guest1Page, guest2Page);
      await hostCtx.close().catch(() => undefined);
      await guest1Ctx.close().catch(() => undefined);
      await guest2Ctx.close().catch(() => undefined);
    }
  });
});
