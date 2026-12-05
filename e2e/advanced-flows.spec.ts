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

async function supabaseRest(
  hostPage: Page,
  tableQuery: string,
  method: 'GET' | 'PATCH',
  body?: Record<string, unknown>
): Promise<unknown> {
  const { url, anonKey } = readSupabaseEnv();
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

  const res = await fetch(`${url}/rest/v1/${tableQuery}`, {
    method,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${hostAccessToken ?? anonKey}`,
      'Content-Type': 'application/json',
      Prefer: method === 'PATCH' ? 'return=minimal' : 'return=representation',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    throw new Error(`Supabase REST ${method} ${tableQuery} failed: HTTP ${res.status}`);
  }
  return method === 'GET' ? res.json() : null;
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

test.describe('Fluxos Avançados (Offline, Pacotes, JSON, Kick, Bico Calado, Agrupamento Manual, Morte Súbita e Revanche)', () => {
  test('OfflineBanner, Pacotes de Perguntas e importação de JSON no CustomDeckModal', async ({
    page,
    context,
  }) => {
    // 1. OfflineBanner on/off
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Voe');
    await context.setOffline(true);
    await expect(page.getByText(/Sem internet\. Tentando reconectar ao bando/i)).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByText(/Sem internet\. Tentando reconectar ao bando/i)).toHaveCount(0);

    // 2. Simula pacotes salvos de versão anterior (exercita migração de data/questions.ts no browser)
    await page.evaluate(() => {
      localStorage.setItem('segue_o_bando_active_packs', JSON.stringify(['classico']));
      localStorage.removeItem('segue_o_bando_known_packs');
    });

    // Cria sala para testar Pacotes de Perguntas + Importação JSON no CustomDeckModal
    await page.getByLabel('Seu Apelido').fill('PackHost');
    await page.getByRole('button', { name: /Criar Nova Sala/i }).click();
    await expect(page).toHaveURL(/\/sala\/[A-Z0-9]{4}$/);

    try {
      // Expande e alterna Pacotes Temáticos (inclui novos pacotes migrados + alternância)
      await page.getByRole('button', { name: /Pacotes ativos:/i }).click();
      await page.getByRole('button', { name: /Família/i }).click();
      await page.getByRole('button', { name: /Família/i }).click();
      // Recarrega para exercitar leitura de pacotes já conhecidos no localStorage
      await page.reload();
      await expect(page.getByRole('button', { name: /Pacotes ativos:/i })).toBeVisible();

      // Abre Meus Cards e importa um arquivo .json
      await page.getByRole('button', { name: /Meus Cards/i }).click();
      const jsonPayload = JSON.stringify([
        { id: 'custom_imp1', text: 'Qual sobremesa nunca falha?', category: 'Comida' },
      ]);
      await page.locator('input[type="file"]').setInputFiles({
        name: 'cards.json',
        mimeType: 'application/json',
        buffer: Buffer.from(jsonPayload, 'utf-8'),
      });
      await expect(page.getByText('1 card importado!')).toBeVisible();
      await page.getByRole('button', { name: /^Pronto$/i }).click();
    } finally {
      await safeLeaveRoom(page);
    }
  });

  test('Kick no Lobby, Bico Calado, Editar Resposta, Juntar/Separar/Reagrupar, Bolinha/Flor, Morte Súbita, Revanche e Diário', async ({
    browser,
  }) => {
    test.setTimeout(150_000);

    const hostCtx: BrowserContext = await browser.newContext({
      viewport: { width: 1366, height: 768 },
    });
    const guestCtx: BrowserContext = await browser.newContext({
      viewport: { width: 1280, height: 768 },
    });

    const hostPage = await hostCtx.newPage();
    const guestPage = await guestCtx.newPage();
    await startPageCoverage(hostPage, guestPage);

    try {
      // 1. Ana cria sala e Beto entra
      await hostPage.goto('/');
      await hostPage.getByLabel('Seu Apelido').fill('Ana');
      await hostPage.getByRole('button', { name: 'Coruja', exact: true }).click();
      await hostPage.getByRole('button', { name: /Criar Nova Sala/i }).click();

      await expect(hostPage).toHaveURL(/\/sala\/([A-Z0-9]{4})$/);
      const roomCode = hostPage.url().match(/\/sala\/([A-Z0-9]{4})$/)![1];
      await expect(hostPage.getByText('Assentos do Bando')).toBeVisible();

      await guestPage.goto(`/sala/${roomCode}`);
      await guestPage.getByLabel('Seu Apelido').fill('Beto');
      await guestPage.getByRole('button', { name: /Entrar no Lobby/i }).click();
      await expect(hostPage.getByText('2 / 12')).toBeVisible();

      // 2. Host expulsa Beto no Lobby (testa onKick) e Beto entra novamente
      await hostPage.getByRole('button', { name: 'Remover Beto da sala' }).click();
      await expect(hostPage.getByText('1 / 12')).toBeVisible();

      await guestPage.goto(`/sala/${roomCode}`);
      await guestPage.getByLabel('Seu Apelido').fill('Beto');
      await guestPage.getByRole('button', { name: /Entrar no Lobby/i }).click();
      await expect(hostPage.getByText('2 / 12')).toBeVisible();

      // Configura sala para 1 rodada (ROUNDS) para forçar empate 1x1 e acionar Morte Súbita!
      await supabaseRest(hostPage, `rooms?code=eq.${encodeURIComponent(roomCode)}`, 'PATCH', {
        mode: 'ROUNDS',
        total_rounds: 1,
      });

      // 3. Inicia Rodada 1 e aplica modificador Bico Calado (forbidden_word = 'Chocolate')
      await hostPage.getByRole('button', { name: /Começar Partida/i }).click();
      await expect(hostPage.getByPlaceholder('Escreva sua resposta aqui...')).toBeVisible();
      await expect(guestPage.getByPlaceholder('Escreva sua resposta aqui...')).toBeVisible();

      const rooms = (await supabaseRest(
        hostPage,
        `rooms?code=eq.${encodeURIComponent(roomCode)}&select=id`,
        'GET'
      )) as { id: string }[];
      const roomId = rooms[0].id;
      await supabaseRest(
        hostPage,
        `rounds?room_id=eq.${encodeURIComponent(roomId)}&round_number=eq.1`,
        'PATCH',
        { modifier: 'forbidden_word', forbidden_word: 'Chocolate' }
      );

      // Valida bloqueio do Bico Calado
      await expect(hostPage.getByText(/Bico Calado/i)).toBeVisible({ timeout: 10_000 });
      const hostInput = hostPage.getByPlaceholder('Escreva sua resposta aqui...');
      await hostInput.fill('Chocolate');
      await expect(hostPage.getByText(/está proibida nesta rodada/i)).toBeVisible();
      await expect(hostPage.getByRole('button', { name: /Travar Resposta/i })).toBeDisabled();

      // Escreve resposta válida, trava, clica em Editar, altera e trava novamente
      await hostInput.fill('Morango');
      await hostPage.getByRole('button', { name: /Travar Resposta/i }).click();
      await expect(hostPage.getByText('Resposta na mesa')).toBeVisible();
      await hostPage.getByRole('button', { name: 'Editar', exact: true }).click();
      await hostPage.getByPlaceholder('Escreva sua resposta aqui...').fill('Baunilha');
      await hostPage.getByRole('button', { name: /Travar Resposta/i }).click();

      // Beto responde diferente ("Menta") -> gera Caos (+1 cada = empate 1 x 1!)
      await guestPage.getByPlaceholder('Escreva sua resposta aqui...').fill('Menta');
      await guestPage.getByRole('button', { name: /Travar Resposta/i }).click();

      // 4. GROUPING: testa Juntar manual, Separar manual, Reagrupar automático + Bolinha de papel & Florzinha
      await expect(hostPage.getByRole('button', { name: /Soltar os Pássaros/i })).toBeVisible({
        timeout: 12_000,
      });

      // Juntar manualmente os 2 galhos e depois separar e reagrupar
      await hostPage.getByRole('button', { name: 'Juntar' }).first().click();
      await hostPage.getByRole('button', { name: /Menta/i }).click();
      await expect(hostPage.getByRole('button', { name: 'Separar' }).first()).toBeVisible();
      await hostPage.getByRole('button', { name: 'Separar' }).first().click();
      await hostPage.getByRole('button', { name: 'Reagrupar automático' }).click();

      // Testa arremesso de Bolinha de papel no Beto + reação do Convidado
      await hostPage.getByTitle('Selecionar Bolinha de papel').click();
      await hostPage.locator('[data-player-seat-id]').last().click();
      await guestPage.getByRole('button', { name: 'Haha', exact: true }).first().click();

      // Solta os pássaros -> Caos (1 vs 1 empatados em total_rounds = 1!)
      await hostPage.getByRole('button', { name: /Soltar os Pássaros/i }).click();

      // 5. BIRDS_FLYING: arremessa Florzinha no Beto e clica "Desempatar (Morte Súbita!)"
      const suddenDeathBtn = hostPage.getByRole('button', { name: /Desempatar \(Morte Súbita!\)/i });
      await expect(suddenDeathBtn).toBeVisible({ timeout: 15_000 });
      await expect(suddenDeathBtn).toBeEnabled({ timeout: 15_000 });
      const flowerBtn = hostPage.getByTitle('Selecionar Florzinha');
      if (await flowerBtn.isEnabled().catch(() => false)) {
        await flowerBtn.click();
        await hostPage.locator('[data-player-seat-id]').last().click();
      }
      await suddenDeathBtn.click();

      // 6. Rodada de Morte Súbita (Round 2): ambos respondem "Praia"
      await expect(hostPage.getByPlaceholder('Escreva sua resposta aqui...')).toBeVisible({
        timeout: 12_000,
      });
      await hostPage.getByPlaceholder('Escreva sua resposta aqui...').fill('Praia');
      await hostPage.getByRole('button', { name: /Travar Resposta/i }).click();
      await guestPage.getByPlaceholder('Escreva sua resposta aqui...').fill('Praia');
      await guestPage.getByRole('button', { name: /Travar Resposta/i }).click();

      await expect(hostPage.getByRole('button', { name: /Soltar os Pássaros/i })).toBeVisible({
        timeout: 12_000,
      });
      await hostPage.getByRole('button', { name: /Soltar os Pássaros/i }).click();

      const podiumBtn = hostPage.getByRole('button', { name: /Ver Pódio Final/i });
      await expect(podiumBtn).toBeVisible({ timeout: 15_000 });
      await expect(podiumBtn).toBeEnabled({ timeout: 15_000 });
      await podiumBtn.click();

      // 7. FINISHED: clica em "Jogar Novamente" (Revanche!)
      await expect(hostPage.getByText('Classificação Completa')).toBeVisible({ timeout: 15_000 });
      await hostPage.getByRole('button', { name: /Jogar Novamente/i }).click();
      await expect(hostPage.getByPlaceholder('Escreva sua resposta aqui...')).toBeVisible({
        timeout: 12_000,
      });

      // 8. Sai da sala e confere Diário de Voo populado + limpar histórico
      await safeLeaveRoom(guestPage);
      await safeLeaveRoom(hostPage);

      await expect(hostPage).toHaveURL(/\/$/);
      await hostPage.getByRole('button', { name: 'Diário de Voo' }).click();
      await expect(hostPage.getByRole('dialog')).toContainText('Últimas Partidas');
      await hostPage.getByRole('button', { name: /Limpar histórico/i }).click();
      await hostPage.getByRole('button', { name: 'Sim', exact: true }).click();
      await hostPage.getByRole('button', { name: 'Fechar Diário de Voo' }).click();
    } finally {
      await safeLeaveRoom(guestPage);
      await safeLeaveRoom(hostPage);
      await flushPageCoverage(hostPage, guestPage);
      await hostCtx.close().catch(() => undefined);
      await guestCtx.close().catch(() => undefined);
    }
  });

  test('Modo teste solo: adiciona bots no lobby, bots respondem automaticamente e sala é limpa ao sair', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.goto('/');
    await page.getByLabel('Seu Apelido').fill('Solo');
    await page.getByRole('button', { name: 'Pombo', exact: true }).click();
    await page.getByRole('button', { name: /Criar Nova Sala/i }).click();

    await expect(page).toHaveURL(/\/sala\/([A-Z0-9]{4})$/);
    await expect(page.getByText('1 / 12')).toBeVisible();

    try {
      await page.getByRole('button', { name: /Testar sozinho \(adicionar bots\)/i }).click();
      await expect(page.getByText('3 / 12')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText('Pio (Bot)')).toBeVisible();
      await expect(page.getByText('Zuzu (Bot)')).toBeVisible();

      await page.getByRole('button', { name: /Começar Partida/i }).click();
      await expect(page.getByPlaceholder('Escreva sua resposta aqui...')).toBeVisible({
        timeout: 12_000,
      });

      await page.getByPlaceholder('Escreva sua resposta aqui...').fill('Café');
      await page.getByRole('button', { name: /Travar Resposta/i }).click();

      // Bots respondem automaticamente após o humano e a rodada avança para GROUPING
      await expect(page.getByRole('button', { name: /Soltar os Pássaros/i })).toBeVisible({
        timeout: 15_000,
      });
    } finally {
      // Ao sair sendo o único humano, leaveRoom apaga a sala inteira (mesmo com bots)
      await safeLeaveRoom(page);
      await expect(page).toHaveURL(/\/$/, { timeout: 10_000 }).catch(() => undefined);
    }
  });
});
