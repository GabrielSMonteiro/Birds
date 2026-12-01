import { test, expect } from './test';

test.describe('Lobby — Baralho Pessoal (CustomDeckModal), Regras e Troca de Pássaro', () => {
  test('cria, edita, importa em lote, remove cards, alterna regras e troca avatar no Lobby', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByLabel('Seu Apelido').fill('DeckHost');
    await page.getByRole('button', { name: 'Tucano', exact: true }).click();
    await page.getByRole('button', { name: /Criar Nova Sala/i }).click();

    await expect(page).toHaveURL(/\/sala\/[A-Z0-9]{4}$/);
    await expect(page.getByText('Assentos do Bando')).toBeVisible();

    try {
      // 1. Abre modal Meus Cards pelo botão do Lobby
      await page.getByRole('button', { name: /Meus Cards \(0\)/i }).click();
      await expect(page.getByText('Nenhum card pessoal ainda')).toBeVisible();

      // Insere {JOGADOR} e adiciona 1 card
      const singleInput = page.getByPlaceholder(/Ex\.: Qual superpoder combinaria/i);
      await singleInput.fill('Qual mania engraçada tem ');
      await page.getByRole('button', { name: /Inserir \{JOGADOR\}/i }).click();
      await expect(singleInput).toHaveValue(/\{JOGADOR\}/);
      await page.getByRole('button', { name: /^Adicionar$/i }).click();
      await expect(page.getByText('Card adicionado ao seu baralho!')).toBeVisible();

      // Testa duplicata
      await singleInput.fill('Qual mania engraçada tem {JOGADOR}');
      await page.getByRole('button', { name: /^Adicionar$/i }).click();
      await expect(page.getByText('Essa pergunta já existe no seu baralho.')).toBeVisible();

      // Alterna para aba Em lote e adiciona 2 cards
      await page.getByRole('button', { name: /Colar vários/i }).click();
      await page
        .getByPlaceholder(/Cole uma pergunta por linha/i)
        .fill('- Melhor pizza da cidade?\n- Pior filme já assistido?');
      await page.getByRole('button', { name: /Adicionar lote/i }).click();
      await expect(page.getByText('2 cards adicionados ao baralho!')).toBeVisible();

      // Edita o primeiro card da lista
      await page.getByRole('button', { name: 'Editar pergunta' }).first().click();
      const editInput = page.locator('form input[type="text"]').first();
      await editInput.fill('Melhor pizza da região?');
      await page.getByRole('button', { name: 'Salvar alteração' }).click();
      await expect(page.getByText('Melhor pizza da região?')).toBeVisible();

      // Remove 1 card
      await page.getByRole('button', { name: 'Remover pergunta' }).last().click();
      await expect(page.getByText('2 perguntas salvas neste dispositivo')).toBeVisible();

      // Testa Copiar Link e Exportar JSON
      await page.getByRole('button', { name: /^Copiar Link$/i }).last().click();
      await page.getByRole('button', { name: /^JSON$/i }).click();
      await expect(page.getByText('Arquivo JSON exportado com sucesso.')).toBeVisible();

      // Fecha modal
      await page.getByRole('button', { name: /^Pronto$/i }).click();
      await expect(page.getByRole('button', { name: /Meus Cards \(2\)/i })).toBeVisible();

      // 2. Alterna modos de baralho e configurações da sala no Lobby
      await page.getByRole('button', { name: /Meus \(2\)/i }).click();
      await page.getByRole('button', { name: /^Misturado$/i }).click();
      await page.getByRole('button', { name: /Padrão \(/i }).click();

      await page.getByRole('button', { name: /Rodadas/i }).click();
      await expect(page.getByText('Total de Rodadas:')).toBeVisible();
      await page.getByRole('button', { name: '10 rodadas' }).click();
      await page.getByRole('button', { name: '45s' }).click();
      await page.getByRole('button', { name: /Bando Clássico/i }).click();

      // 3. Troca de avatar no Lobby (clica no próprio assento -> escolhe Coruja)
      await page.locator('[data-player-seat-id] button').first().click();
      await expect(page.getByText('Trocar de Pássaro')).toBeVisible();
      await page.getByRole('button', { name: /Coruja/i }).click();
      await expect(page.getByText('Trocar de Pássaro')).toHaveCount(0);

      // 4. Testa copiar código da sala
      await page.getByTitle('Clique para copiar o código da sala').click();
    } finally {
      const leaveBtn = page.getByRole('button', { name: 'Sair da sala' });
      if (await leaveBtn.isVisible().catch(() => false)) {
        await leaveBtn.click();
        await expect(page).toHaveURL(/\/$/, { timeout: 10_000 }).catch(() => undefined);
      }
    }
  });
});
