import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearFlightDiaryStats,
  getDiaryMedals,
  getFlightDiaryStats,
  getLuckyBird,
  recordFinishedMatch,
  subscribeFlightDiary,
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

    // Cobre subscribeFlightDiary, quebra de streak, timeout, ordenação multi-pássaro e erros de storage
    const onDiaryChange = vi.fn();
    const unsub = subscribeFlightDiary(onDiaryChange);

    const p2: Player = { ...me, id: 'p2', avatar_bird: 'tucano', birds_count: 2 };
    const roundsMix: Round[] = [
      { id: 'rm1', room_id: 'room-3', round_number: 1, question_id: 1, question_text: 'Q1', timer_ends_at: null, majority_group_ids: ['g1'], modifier: 'normal', created_at: '2026-01-01T00:00:00Z' },
      { id: 'rm2', room_id: 'room-3', round_number: 2, question_id: 2, question_text: 'Q2', timer_ends_at: null, majority_group_ids: ['g1'], modifier: 'normal', created_at: '2026-01-01T00:00:00Z' },
      { id: 'rm3', room_id: 'room-3', round_number: 3, question_id: 3, question_text: 'Q3', timer_ends_at: null, majority_group_ids: ['g1'], modifier: 'normal', created_at: '2026-01-01T00:00:00Z' },
    ];
    const answersMix: Answer[] = [
      { id: 'am1', round_id: 'rm1', player_id: 'p2', raw_text: 'A', group_id: 'g1', birds_received: 0, is_all_in: false, submitted_at: '2026-01-01T00:00:00Z' },
      { id: 'am2', round_id: 'rm2', player_id: 'p2', raw_text: 'B', group_id: 'g2', birds_received: 2, is_all_in: false, submitted_at: '2026-01-01T00:00:00Z' },
    ];
    recordFinishedMatch({
      roomId: 'room-3',
      roomCode: 'MIX1',
      currentPlayer: p2,
      rank: 4,
      won: false,
      totalPlayers: 4,
      historyRounds: roundsMix,
      historyAnswers: answersMix,
    });
    expect(onDiaryChange).toHaveBeenCalled();
    unsub();

    // Multi-bird sorting em getLuckyBird (birdWins e birdPlays)
    expect(
      getLuckyBird({
        ...getFlightDiaryStats(),
        birdWins: { corvo: 1, papagaio: 3 },
        birdPlays: { corvo: 2 },
      })
    ).toEqual({ birdId: 'papagaio', wins: 3, plays: 3 });
    expect(
      getLuckyBird({
        ...getFlightDiaryStats(),
        birdWins: {},
        birdPlays: { corvo: 1, tucano: 4 },
      })
    ).toEqual({ birdId: 'tucano', wins: 0, plays: 4 });

    // JSON inválido e parcial no localStorage
    localStorage.setItem('segue_o_bando_flight_diary_v1', '{broken');
    expect(getFlightDiaryStats().matchesPlayed).toBe(0);
    localStorage.setItem('segue_o_bando_flight_diary_v1', JSON.stringify({ matchesPlayed: 2 }));
    expect(getFlightDiaryStats().matchesPlayed).toBe(2);

    // Storage lançando erro e undefined
    const origLocal = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: () => {
          throw new Error('err');
        },
        setItem: () => {
          throw new Error('quota');
        },
      },
      configurable: true,
    });
    expect(getFlightDiaryStats().matchesPlayed).toBe(0);
    clearFlightDiaryStats();

    Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true });
    expect(getFlightDiaryStats().matchesPlayed).toBe(0);
    Object.defineProperty(globalThis, 'localStorage', { value: origLocal, configurable: true });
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
