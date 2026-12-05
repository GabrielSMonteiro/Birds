import fs from 'node:fs';
import path from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { test, expect, startPageCoverage, flushPageCoverage } from './test';

function readSupabaseEnv(): { url: string; anonKey: string } {
  const envPath = path.resolve(process.cwd(), '.env.local');
  const raw = fs.readFileSync(envPath, 'utf-8');
  const map: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      map[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
    }
  }
  return {
    url: map.VITE_SUPABASE_URL,
    anonKey: map.VITE_SUPABASE_ANON_KEY,
  };
}

async function setRoomTotalRounds(
  hostPage: Page,
  roomCode: string,
  totalRounds: number
): Promise<void> {
  const { url, anonKey } = readSupabaseEnv();

  // Sob RLS restritivo, apenas o Host autenticado (JWT da sessão anônima) pode atualizar a sala
  const hostAccessToken = await hostPage.evaluate(() => {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith('sb-') || !key.endsWith('-auth-token')) continue;
      try {
        const parsed = JSON.parse(window.localStorage.getItem(key) ?? '{}') as {
          access_token?: string;
        };
        if (parsed.access_token) return parsed.access_token;
      } catch {
        // ignore
      }
    }
    return null;
  });

  const res = await fetch(`${url}/rest/v1/rooms?code=eq.${encodeURIComponent(roomCode)}`, {
    method: 'PATCH',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${hostAccessToken ?? anonKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ mode: 'ROUNDS', total_rounds: totalRounds }),
  });
  if (!res.ok) {
    throw new Error(`Falha ao configurar total_rounds na sala ${roomCode}: HTTP ${res.status}`);
  }
}

async function safeLeaveRoom(page: Page): Promise<void> {
  try {
    if (!page.url().includes('/sala/')) return;
    const leaveBtn = page.getByRole('button', { name: 'Sair da sala' });
    if (!(await leaveBtn.isVisible().catch(() => false))) return;
    await leaveBtn.click();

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

test.describe('Partida Completa até Pódio Final, Telepatia (3 rodadas), Foto PNG, Carimbos, Reações e Transferência de Host', () => {
  test('joga 3 rodadas completas (Maioria/Único, Aposto Tudo!, Telepatia ao vivo, Arremesso, Reação, Pódio, Foto, Voltar ao Lobby e Troca de Host)', async ({
    browser,
  }) => {
    test.setTimeout(150_000);

    const hostCtx: BrowserContext = await browser.newContext({
      viewport: { width: 1366, height: 768 },
    });
    const guest1Ctx: BrowserContext = await browser.newContext({
      viewport: { width: 1280, height: 768 },
    });
    const guest2Ctx: BrowserContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });

    const hostPage = await hostCtx.newPage();
    const guest1Page = await guest1Ctx.newPage();
    const guest2Page = await guest2Ctx.newPage();
    await startPageCoverage(hostPage, guest1Page, guest2Page);

    try {
      // 1. Ana cria sala
      await hostPage.goto('/');
      await hostPage.getByLabel('Seu Apelido').fill('Ana');
      await hostPage.getByRole('button', { name: 'Flamingo', exact: true }).click();
      await hostPage.getByRole('button', { name: /Criar Nova Sala/i }).click();

      await expect(hostPage).toHaveURL(/\/sala\/([A-Z0-9]{4})$/);
      const roomCode = hostPage.url().match(/\/sala\/([A-Z0-9]{4})$/)![1];
      await expect(hostPage.getByText('Assentos do Bando')).toBeVisible();
      await expect(hostPage.getByRole('link', { name: /WhatsApp/i })).toHaveAttribute(
        'href',
        /wa\.me/
      );

      // Configura modo ROUNDS com 3 rodadas para completar a partida e acionar Telepatia ao vivo (streak 3)
      await hostPage.getByRole('button', { name: /Rodadas/i }).click();
      await setRoomTotalRounds(hostPage, roomCode, 3);

      // 2. Beto e Caio entram por link direto
      await guest1Page.goto(`/sala/${roomCode}`);
      await guest1Page.getByLabel('Seu Apelido').fill('Beto');
      await guest1Page.getByRole('button', { name: /Entrar no Lobby/i }).click();
      await expect(guest1Page.getByText('Assentos do Bando')).toBeVisible();

      await guest2Page.goto(`/sala/${roomCode}`);
      await guest2Page.getByLabel('Seu Apelido').fill('Caio');
      await guest2Page.getByRole('button', { name: /Entrar no Lobby/i }).click();
      await expect(guest2Page.getByText('Assentos do Bando')).toBeVisible();
      await expect(hostPage.getByText('3 / 12')).toBeVisible();

      // 3. Interações sociais no Lobby: Canto + Arremesso de Tomate em Beto
      await hostPage.getByTitle(/Cantar \(/i).click();
      await hostPage.getByTitle('Selecionar Tomate').click();
      await expect(hostPage.getByText('Toque num amigo!')).toBeVisible();
      await hostPage.locator('[data-player-seat-id]').nth(1).click();

      // 4. Inicia Rodada 1 e testa "Trocar carta" antes de responder
      await hostPage.getByRole('button', { name: /Começar Partida/i }).click();
      await expect(hostPage.getByPlaceholder('Escreva sua resposta aqui...')).toBeVisible();
      await expect(guest1Page.getByPlaceholder('Escreva sua resposta aqui...')).toBeVisible();
      await expect(guest2Page.getByPlaceholder('Escreva sua resposta aqui...')).toBeVisible();

      const swapBtn = hostPage.getByRole('button', { name: /Trocar carta/i });
      await expect(swapBtn).toBeVisible();
      await swapBtn.click();
      await expect(swapBtn).toBeHidden({ timeout: 8_000 });

      // Rodada 1: Ana e Beto respondem "Estrela" (maioria = 0), Caio responde "Cacto" (único = +2)
      await hostPage.getByPlaceholder('Escreva sua resposta aqui...').fill('Estrela');
      await hostPage.getByRole('button', { name: /Travar Resposta/i }).click();

      await guest1Page.getByPlaceholder('Escreva sua resposta aqui...').fill('Estrela');
      await guest1Page.getByRole('button', { name: /Travar Resposta/i }).click();

      await guest2Page.getByPlaceholder('Escreva sua resposta aqui...').fill('Cacto');
      await guest2Page.getByRole('button', { name: /Travar Resposta/i }).click();

      // GROUPING: Ana protesta, reage "Haha", taca tomate e solta os pássaros
      await expect(hostPage.getByRole('button', { name: /Soltar os Pássaros/i })).toBeVisible({
        timeout: 12_000,
      });
      await hostPage.getByRole('button', { name: 'Haha', exact: true }).first().click();
      await hostPage.getByRole('button', { name: 'Protestar!' }).first().click();
      await hostPage.getByRole('button', { name: /Tacar tomate em Caio/i }).click();
      await hostPage.getByRole('button', { name: /Soltar os Pássaros/i }).click();

      // BIRDS_FLYING Rodada 1: envia reação "ÓBVIO", aguarda voo concluir e clica Próxima Rodada
      const nextRoundBtn = hostPage.getByRole('button', { name: /Próxima Rodada/i });
      await expect(nextRoundBtn).toBeVisible({ timeout: 15_000 });
      await hostPage.getByRole('button', { name: /^ÓBVIO$/i }).click();
      await expect(nextRoundBtn).toBeEnabled({ timeout: 15_000 });
      await nextRoundBtn.click();

      // 5. Rodada 2: Caio ativa "Aposto Tudo!" e todos respondem "Café" (Ana & Beto seguem em sintonia -> streak 2)
      await expect(hostPage.getByPlaceholder('Escreva sua resposta aqui...')).toBeVisible({
        timeout: 12_000,
      });
      await expect(guest1Page.getByPlaceholder('Escreva sua resposta aqui...')).toBeVisible({
        timeout: 12_000,
      });
      await expect(guest2Page.getByPlaceholder('Escreva sua resposta aqui...')).toBeVisible({
        timeout: 12_000,
      });

      await guest2Page.getByRole('button', { name: /Aposto Tudo!/i }).click();
      await guest2Page.getByPlaceholder('Escreva sua resposta aqui...').fill('Nuvem');
      await guest2Page.getByRole('button', { name: /Travar com Aposto Tudo!/i }).click();

      await hostPage.getByPlaceholder('Escreva sua resposta aqui...').fill('Nuvem');
      await hostPage.getByRole('button', { name: /Travar Resposta/i }).click();

      await guest1Page.getByPlaceholder('Escreva sua resposta aqui...').fill('Nuvem');
      await guest1Page.getByRole('button', { name: /Travar Resposta/i }).click();

      // GROUPING Rodada 2 -> Soltar os Pássaros
      await expect(hostPage.getByRole('button', { name: /Soltar os Pássaros/i })).toBeVisible({
        timeout: 12_000,
      });
      await hostPage.getByRole('button', { name: /Soltar os Pássaros/i }).click();

      // BIRDS_FLYING Rodada 2 -> Próxima Rodada (Rodada 3)
      const nextRoundBtn2 = hostPage.getByRole('button', { name: /Próxima Rodada/i });
      await expect(nextRoundBtn2).toBeVisible({ timeout: 15_000 });
      await expect(nextRoundBtn2).toBeEnabled({ timeout: 15_000 });
      await nextRoundBtn2.click();

      // 5.5 Rodada 3: Ana & Beto respondem "Cometa" (3ª rodada seguida -> Telepatia!), Caio responde "Pedra"
      await expect(hostPage.getByPlaceholder('Escreva sua resposta aqui...')).toBeVisible({
        timeout: 12_000,
      });
      await expect(guest1Page.getByPlaceholder('Escreva sua resposta aqui...')).toBeVisible({
        timeout: 12_000,
      });
      await expect(guest2Page.getByPlaceholder('Escreva sua resposta aqui...')).toBeVisible({
        timeout: 12_000,
      });

      await hostPage.getByPlaceholder('Escreva sua resposta aqui...').fill('Cometa');
      await hostPage.getByRole('button', { name: /Travar Resposta/i }).click();

      await guest1Page.getByPlaceholder('Escreva sua resposta aqui...').fill('Cometa');
      await guest1Page.getByRole('button', { name: /Travar Resposta/i }).click();

      await guest2Page.getByPlaceholder('Escreva sua resposta aqui...').fill('Pedra');
      await guest2Page.getByRole('button', { name: /Travar Resposta/i }).click();

      await expect(hostPage.getByRole('button', { name: /Soltar os Pássaros/i })).toBeVisible({
        timeout: 12_000,
      });
      await hostPage.getByRole('button', { name: /Soltar os Pássaros/i }).click();

      // BIRDS_FLYING Rodada 3 -> Telepatia ao vivo (liveRivalry.ts) + Ver Pódio Final!
      await expect(hostPage.getByText(/Telepatia/i)).toBeVisible({ timeout: 15_000 });
      const podiumBtn = hostPage.getByRole('button', { name: /Ver Pódio Final/i });
      await expect(podiumBtn).toBeVisible({ timeout: 15_000 });
      await expect(podiumBtn).toBeEnabled({ timeout: 15_000 });
      await podiumBtn.click();

      // 6. FINISHED: Pódio Final, Carimbos em Aquarela, Prêmios e Foto PNG (podiumCard.ts)
      await expect(hostPage.getByText('Classificação Completa')).toBeVisible({ timeout: 15_000 });
      await expect(guest1Page.getByText('Classificação Completa')).toBeVisible({ timeout: 15_000 });

      // Aplica um carimbo artesanal e uma palavra manuscrita no pódio
      const firstStampBtn = hostPage.locator('button[title^="Carimbar com "]').first();
      await firstStampBtn.click();
      await expect(hostPage.getByText('Toque no pódio!')).toBeVisible();
      await hostPage.locator('[data-player-seat-id]').first().click();

      await hostPage.getByRole('button', { name: /^Palavra$/i }).click();
      await hostPage.getByLabel('Palavra para carimbar no pódio').fill('LENDÁRIO');
      await expect(hostPage.getByText('Toque no pódio!')).toBeVisible();
      await hostPage.locator('[data-player-seat-id]').nth(1).click();
      await expect(hostPage.getByText('LENDÁRIO')).toBeVisible();

      // Gera e salva Foto do Pódio em Canvas (executa podiumCard.ts inteiro!)
      const savePhotoBtn = hostPage.getByRole('button', { name: /Salvar Foto do Pódio/i });
      await expect(savePhotoBtn).toBeEnabled({ timeout: 10_000 });
      await savePhotoBtn.click();
      await expect(hostPage.getByText('Foto salva!')).toBeVisible({ timeout: 15_000 });

      // 7. Volta ao Lobby (returnToLobby)
      await hostPage.getByRole('button', { name: /Voltar ao Lobby/i }).click();
      await expect(hostPage.getByText('Assentos do Bando')).toBeVisible({ timeout: 12_000 });
      await expect(guest1Page.getByText('Assentos do Bando')).toBeVisible({ timeout: 12_000 });

      // 8. Transferência de Host: Ana sai -> Beto vira Host e vê Começar Partida!
      await hostPage.getByRole('button', { name: 'Sair da sala' }).click();
      await expect(hostPage).toHaveURL(/\/$/);
      await expect(guest1Page.getByText('Ana saiu da sala')).toBeVisible({ timeout: 8_000 });
      await expect(guest1Page.getByRole('button', { name: /Começar Partida/i })).toBeVisible({
        timeout: 10_000,
      });
    } finally {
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
