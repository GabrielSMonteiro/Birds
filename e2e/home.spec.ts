import { test, expect } from './test';

const ALL_16_BIRDS = [
  'Tucano',
  'Arara',
  'Bem-te-vi',
  'Pombo',
  'Coruja',
  'Flamingo',
  'Pinguim',
  'Beija-flor',
  'Calopsita',
  'Galo',
  'Patinho',
  'Pardal',
  'Papagaio',
  'Pica-pau',
  'Pavão',
  'Corvo',
];

function encodeDeckParam(questions: string[]): string {
  return Buffer.from(JSON.stringify(questions), 'utf-8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

test.describe('Tela Inicial — Voe Junto', () => {
  test('exibe marca Voe Junto, os 16 pássaros em aquarela e removeu Telão/Baralho/Pílula', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page).toHaveTitle(/Voe Junto/i);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Voe');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Junto');

    // Confirma que elementos removidos não aparecem mais na Home
    await expect(page.getByText(/Modo Telão/i)).toHaveCount(0);
    await expect(page.getByText(/Baralho da partida/i)).toHaveCount(0);
    await expect(page.getByText(/Maioria:/i)).toHaveCount(0);

    // Confirma os 16 pássaros clicáveis e imagens carregadas
    for (const name of ALL_16_BIRDS) {
      const btn = page.getByRole('button', { name, exact: true });
      await expect(btn).toBeVisible();
    }

    const brokenImages = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('img'));
      return imgs
        .filter((img) => !img.complete || img.naturalWidth === 0)
        .map((img) => img.getAttribute('src'));
    });
    expect(brokenImages).toEqual([]);
  });

  test('rota antiga /telao/:code redireciona para a Home', async ({ page }) => {
    await page.goto('/telao/ABCD');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Voe');
  });

  test('toca os 16 cantos com balãozinho, alterna som, alterna 4 temas e abre modais', async ({
    page,
  }) => {
    await page.goto('/');

    // Testa o canto procedural de TODOS os 16 pássaros no retrato grande
    const expectedCalls: Record<string, string> = {
      Tucano: 'Tróc-tróc!',
      Arara: 'Crá-crá!',
      'Bem-te-vi': 'Bem-te-vi!',
      Pombo: 'Pruu-pruu!',
      Coruja: 'Uhu-uhuu!',
      Flamingo: 'Gón-gón!',
      Pinguim: 'Guá-guá!',
      'Beija-flor': 'Zumm-piu!',
      Calopsita: 'Fiu-fiu!',
      Galo: 'Cocoricó!',
      Patinho: 'Quá-quá!',
      Pardal: 'Piu-piu!',
      Papagaio: 'Loro!',
      'Pica-pau': 'Tóc-tóc!',
      Pavão: 'Pi-óóó!',
      Corvo: 'Cráá-cráá!',
    };

    for (const name of ALL_16_BIRDS) {
      await page.getByRole('button', { name, exact: true }).click();
      const portrait = page.getByTitle(`Clique para ouvir ${name}`);
      await portrait.click();
      await expect(portrait.getByText(expectedCalls[name])).toBeVisible();
    }

    // Alterna silenciar / ativar som
    await page.getByRole('button', { name: 'Silenciar sons do jogo' }).click();
    await expect(page.getByRole('button', { name: 'Ativar sons do jogo' })).toBeVisible();
    await page.getByRole('button', { name: 'Ativar sons do jogo' }).click();
    await expect(page.getByRole('button', { name: 'Silenciar sons do jogo' })).toBeVisible();

    // Alterna os 4 temas e valida data-theme no <html>
    const themeTests: { label: string; expected: string }[] = [
      { label: 'Tema Rosa Chá', expected: 'pink' },
      { label: 'Tema Verde Piquenique', expected: 'green' },
      { label: 'Tema Noite Estrelada', expected: 'night' },
      { label: 'Tema Azul Céu', expected: 'blue' },
    ];
    for (const t of themeTests) {
      await page.getByRole('button', { name: t.label }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', t.expected);
    }

    // Abre e fecha Como Jogar
    await page.getByRole('button', { name: 'Como jogar' }).click();
    await expect(page.getByRole('dialog')).toContainText('Como Jogar');
    await page.getByRole('button', { name: 'Fechar instruções' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Abre e fecha Diário de Voo
    await page.getByRole('button', { name: 'Diário de Voo' }).click();
    await expect(page.getByRole('dialog')).toContainText('Diário de Voo');
    await page.getByRole('button', { name: 'Fechar Diário de Voo' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('importa baralho compartilhado via parâmetro ?deck=... e limpa URL', async ({
    page,
  }) => {
    const param = encodeDeckParam([
      'Qual comida {JOGADOR} nunca recusa?',
      'Qual filme todo mundo já viu?',
    ]);
    await page.goto(`/?deck=${param}`);

    await expect(page.getByRole('dialog')).toContainText('Baralho Compartilhado');
    await expect(page.getByText('Qual comida {JOGADOR} nunca recusa?')).toBeVisible();

    // URL já foi limpa
    expect(page.url()).not.toContain('deck=');

    await page.getByRole('button', { name: /Importar \(2\)/i }).click();
    await expect(page.getByText(/2 cards importados/i)).toBeVisible();

    const storedCount = await page.evaluate(() => {
      const raw = localStorage.getItem('segue_o_bando_custom_questions');
      return raw ? JSON.parse(raw).length : 0;
    });
    expect(storedCount).toBe(2);
  });
});
