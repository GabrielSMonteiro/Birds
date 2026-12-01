import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearFlightDiaryStats,
  getDiaryMedals,
  getFlightDiaryStats,
  getLuckyBird,
  recordFinishedMatch,
} from '../../src/utils/playerStats';
import {
  generateRoomCode,
  getOrCreatePlayerToken,
  getSavedBird,
  getSavedNickname,
  getSavedPlayerToken,
  normalizeRoomCode,
  savePlayerBird,
  savePlayerNickname,
} from '../../src/utils/session';
import type { Answer, Player, Round } from '../../src/types/game';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
  });
});

describe('playerStats.ts — Diário de Voo, medalhas e pássaro da sorte', () => {
  it('registra partida de forma idempotente, calcula medalhas e pássaro da sorte', () => {
    expect(getFlightDiaryStats().matchesPlayed).toBe(0);
    expect(getLuckyBird(getFlightDiaryStats())).toBeNull();

    const me: Player = {
      id: 'p1',
      room_id: 'room-1',
      name: 'Ana',
      avatar_bird: 'papagaio',
      color: '#2E8B57',
      birds_count: 0,
      player_token: 'tok-1',
      is_connected: true,
      all_in_used: true,
      joined_at: '2026-01-01T00:00:00Z',
    };

    const rounds: Round[] = [1, 2, 3].map((n) => ({
      id: `r${n}`,
      room_id: 'room-1',
      round_number: n,
      question_id: n,
      question_text: `Q${n}`,
      timer_ends_at: null,
      majority_group_ids: ['g1'],
      modifier: 'normal',
      created_at: '2026-01-01T00:00:00Z',
    }));

    const answers: Answer[] = rounds.map((r, i) => ({
      id: `a${i}`,
      round_id: r.id,
      player_id: 'p1',
      raw_text: 'Praia',
      group_id: 'g1',
      birds_received: 0,
      is_all_in: i === 1,
      submitted_at: '2026-01-01T00:00:00Z',
    }));

    const after = recordFinishedMatch({
      roomId: 'room-1',
      roomCode: 'ABCD',
      currentPlayer: me,
      rank: 1,
      won: true,
      totalPlayers: 4,
      historyRounds: rounds,
      historyAnswers: answers,
    });

    expect(after.matchesPlayed).toBe(1);
    expect(after.wins).toBe(1);
    expect(after.bestMajorityStreak).toBe(3);
    expect(after.allInWins).toBe(1);
    expect(after.zeroBirdMatches).toBe(1);

    // Idempotência: mesma partida não duplica
    const duplicate = recordFinishedMatch({
      roomId: 'room-1',
      roomCode: 'ABCD',
      currentPlayer: me,
      rank: 1,
      won: true,
      totalPlayers: 4,
      historyRounds: rounds,
      historyAnswers: answers,
    });
    expect(duplicate.matchesPlayed).toBe(1);

    expect(getLuckyBird(after)).toEqual({ birdId: 'papagaio', wins: 1, plays: 1 });

    const medals = getDiaryMedals(after);
    expect(medals.find((m) => m.id === 'first_flight')?.unlocked).toBe(true);
    expect(medals.find((m) => m.id === 'flock_leader')?.unlocked).toBe(true);
    expect(medals.find((m) => m.id === 'hive_mind')?.unlocked).toBe(true);
    expect(medals.find((m) => m.id === 'bold_bet')?.unlocked).toBe(true);
    expect(medals.find((m) => m.id === 'untouchable')?.unlocked).toBe(true);
    expect(medals.find((m) => m.id === 'veteran')?.unlocked).toBe(false);

    clearFlightDiaryStats();
    expect(getFlightDiaryStats().matchesPlayed).toBe(0);
  });

  it('usa pássaro mais jogado como pássaro da sorte quando ainda não há vitórias', () => {
    const me: Player = {
      id: 'p1',
      room_id: 'room-2',
      name: 'Beto',
      avatar_bird: 'corvo',
      color: '#475569',
      birds_count: 4,
      player_token: 'tok-2',
      is_connected: true,
      all_in_used: false,
      joined_at: '2026-01-01T00:00:00Z',
    };
    const stats = recordFinishedMatch({
      roomId: 'room-2',
      roomCode: 'WXYZ',
      currentPlayer: me,
      rank: 3,
      won: false,
      totalPlayers: 4,
      historyRounds: [],
      historyAnswers: [],
    });
    expect(getLuckyBird(stats)).toEqual({ birdId: 'corvo', wins: 0, plays: 1 });
  });
});

describe('session.ts — token, código de sala, apelido e pássaro', () => {
  it('cria e recupera token, normaliza código sem caracteres ambíguos e persiste perfil', () => {
    expect(getSavedPlayerToken()).toBeNull();
    const token = getOrCreatePlayerToken();
    expect(token.length).toBeGreaterThan(5);
    expect(getSavedPlayerToken()).toBe(token);
    expect(getOrCreatePlayerToken()).toBe(token);

    const code = generateRoomCode(4);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
    expect(normalizeRoomCode(' k7-x2!! ')).toBe('K7X2');

    expect(getSavedNickname()).toBe('');
    savePlayerNickname('  Gabriel  ');
    expect(getSavedNickname()).toBe('Gabriel');

    expect(getSavedBird()).toBe('tucano');
    savePlayerBird('pavao');
    expect(getSavedBird()).toBe('pavao');
  });
});
