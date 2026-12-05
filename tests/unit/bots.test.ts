import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Player } from '../../src/types/game';
import { BIRD_LIST } from '../../src/components/birds/BirdAvatar';

const insertSpy = vi.fn();
let mockError: { code?: string; message: string } | null = null;

vi.mock('../../src/lib/supabase', () => ({
  getSupabaseClient: () => ({
    from: () => ({
      insert: (rows: unknown[]) => {
        insertSpy(rows);
        return {
          select: async () =>
            mockError
              ? { data: null, error: mockError }
              : {
                  data: (rows as Record<string, unknown>[]).map((r, i) => ({
                    id: `bot-id-${i + 1}`,
                    all_in_used: false,
                    joined_at: '2026-01-01T00:00:00Z',
                    ...r,
                  })),
                  error: null,
                },
        };
      },
    }),
  }),
}));

import { addTestBotsToRoom, BOT_TOKEN_PREFIX, isBotPlayer, pickBotAnswer } from '../../src/utils/bots';

const mkPlayer = (id: string, name: string, bird: Player['avatar_bird'], token = `tok-${id}`): Player => ({
  id,
  room_id: 'room-1',
  name,
  avatar_bird: bird,
  color: '#4A8FE7',
  birds_count: 0,
  player_token: token,
  is_connected: true,
  all_in_used: false,
  joined_at: '2026-01-01T00:00:00Z',
});

describe('bots.ts — bots de teste solo', () => {
  beforeEach(() => {
    insertSpy.mockReset();
    mockError = null;
  });

  it('identifica corretamente jogadores bot pelo prefixo do token', () => {
    expect(isBotPlayer({ player_token: `${BOT_TOKEN_PREFIX}123` })).toBe(true);
    expect(isBotPlayer({ player_token: 'human-123' })).toBe(false);
    expect(isBotPlayer(null)).toBe(false);
    expect(isBotPlayer(undefined)).toBe(false);
  });

  it('escolhe respostas plausíveis por tema, variação e respeita palavra proibida', () => {
    // Tema pizza: rng < 0.65 escolhe índice 0, rng >= 0.65 varia pelo botIndex
    expect(pickBotAnswer('Qual o melhor sabor de pizza?', null, 0, () => 0.2)).toBe('Calabresa');
    expect(pickBotAnswer('Qual o melhor sabor de pizza?', null, 0, () => 0.9)).toBe('Mussarela');
    expect(pickBotAnswer('Qual o melhor sabor de pizza?', null, 1, () => 0.9)).toBe('Coxinha');

    // Respeita palavra proibida (exclui Calabresa)
    expect(pickBotAnswer('Qual o melhor sabor de pizza?', 'Calabresa', 0, () => 0.1)).toBe('Mussarela');

    // Pergunta sem tópico mapeado usa fallback
    expect(pickBotAnswer('Algo totalmente aleatório', null, 0, () => 0.1)).toBe('Café');
    expect(pickBotAnswer('Algo totalmente aleatório', 'Café', 0, () => 0.1)).toBe('Praia');
  });

  it('adiciona bots com pássaros livres até atingir 3 jogadores e trata erros', async () => {
    const host = mkPlayer('p1', 'Ana', 'bem-te-vi');
    const added = await addTestBotsToRoom('room-1', [host], 3);
    expect(added).toHaveLength(2);
    expect(added[0].player_token.startsWith(BOT_TOKEN_PREFIX)).toBe(true);
    expect(added[0].avatar_bird).not.toBe('bem-te-vi');
    expect(added[1].avatar_bird).not.toBe(added[0].avatar_bird);

    // Quando já há 3+ jogadores não insere ninguém
    const none = await addTestBotsToRoom('room-1', [host, ...added], 3);
    expect(none).toEqual([]);

    // Pula nomes já existentes e trata todos os pássaros ocupados
    const allBirdsPlayers = BIRD_LIST.map((b, i) => mkPlayer(`p-${i}`, `P${i}`, b.id));
    expect(await addTestBotsToRoom('room-1', allBirdsPlayers, 20)).toEqual([]);

    // Erro de colisão de pássaro (23505) retorna mensagem amigável
    mockError = { code: '23505', message: 'duplicate key value violates unique constraint' };
    await expect(addTestBotsToRoom('room-1', [host], 3)).rejects.toThrow(/escolher um desses pássaros/i);

    // Erro genérico do banco lança Error legível
    mockError = { message: 'insert failed' };
    await expect(addTestBotsToRoom('room-1', [host], 3)).rejects.toThrow(/bots de teste/i);
  });
});
