import { describe, expect, it } from 'vitest';
import { calculateMatchAwards } from '../../src/utils/awards';
import { computeLiveTelepathyPairs } from '../../src/utils/liveRivalry';
import {
  computeCurrentMajorityStreaks,
  getPlayerStatusBadges,
} from '../../src/utils/playerMood';
import { LATE_JOIN_GROUP_ID, TIMEOUT_GROUP_ID } from '../../src/utils/grouping';
import type { Answer, Player, Round } from '../../src/types/game';

const mkPlayer = (id: string, name: string, birdsCount: number): Player => ({
  id,
  room_id: 'room-1',
  name,
  avatar_bird: 'coruja',
  color: '#4A8FE7',
  birds_count: birdsCount,
  player_token: `tok-${id}`,
  is_connected: true,
  all_in_used: false,
  joined_at: '2026-01-01T00:00:00Z',
});

const mkRound = (id: string, num: number, majorityGroupIds: string[] = ['g1']): Round => ({
  id,
  room_id: 'room-1',
  round_number: num,
  question_id: num,
  question_text: `Pergunta ${num}`,
  timer_ends_at: null,
  majority_group_ids: majorityGroupIds,
  modifier: 'normal',
  created_at: '2026-01-01T00:00:00Z',
});

const mkAnswer = (
  roundId: string,
  playerId: string,
  rawText: string,
  groupId: string,
  birdsReceived: number
): Answer => ({
  id: `${roundId}-${playerId}`,
  round_id: roundId,
  player_id: playerId,
  raw_text: rawText,
  group_id: groupId,
  birds_received: birdsReceived,
  is_all_in: false,
  submitted_at: '2026-01-01T00:00:00Z',
});

describe('awards.ts — Pódio, Prêmios Individuais e Duplas', () => {
  it('calcula ranking, os 4 prêmios individuais, Almas Gêmeas e Polos Opostos', () => {
    const ana = mkPlayer('p1', 'Ana', 0);
    const beto = mkPlayer('p2', 'Beto', 1);
    const caio = mkPlayer('p3', 'Caio', 5);
    const players = [caio, beto, ana];

    const rounds = [mkRound('r1', 1, ['g1']), mkRound('r2', 2, ['g1']), mkRound('r3', 3, ['g1'])];
    const answers = [
      // r1: Ana e Beto iguais (maioria), Caio solitário
      mkAnswer('r1', 'p1', 'Praia', 'g1', 0),
      mkAnswer('r1', 'p2', 'Praia', 'g1', 0),
      mkAnswer('r1', 'p3', 'Deserto', 'g2', 2),
      // r2: Ana e Beto iguais (maioria), Caio solitário
      mkAnswer('r2', 'p1', 'Café', 'g1', 0),
      mkAnswer('r2', 'p2', 'Café', 'g1', 0),
      mkAnswer('r2', 'p3', 'Suco', 'g3', 2),
      // r3: Ana e Beto iguais (maioria), Caio timeout
      mkAnswer('r3', 'p1', 'Gato', 'g1', 0),
      mkAnswer('r3', 'p2', 'Gato', 'g1', 0),
      mkAnswer('r3', 'p3', '', TIMEOUT_GROUP_ID, 2),
    ];

    const res = calculateMatchAwards(players, rounds, answers);

    expect(res.ranking[0].player.id).toBe('p1');
    expect(res.ranking[0].rank).toBe(1);
    expect(res.hasFirstPlaceTie).toBe(false);
    expect(res.firstPlaceWinners.map((p) => p.id)).toEqual(['p1']);

    const ids = res.awards.map((a) => a.id);
    expect(ids).toContain('leader');
    expect(ids).toContain('pigeon_magnet');
    expect(ids).toContain('free_spirit');
    expect(ids).toContain('hive_mind');

    expect(res.pairAwards.soulmates).not.toBeNull();
    expect(res.pairAwards.soulmates?.matches).toBe(3);
    expect(res.pairAwards.soulmates?.matchRate).toBe(100);

    expect(res.pairAwards.opposites).not.toBeNull();
    expect(res.pairAwards.opposites?.matches).toBe(0);
  });

  it('lida com empate em 1º lugar, lista vazia e late join sem quebrar', () => {
    const empty = calculateMatchAwards([], [], []);
    expect(empty.ranking).toEqual([]);
    expect(empty.pairAwards).toEqual({ soulmates: null, opposites: null });

    const p1 = mkPlayer('p1', 'Ana', 2);
    const p2 = mkPlayer('p2', 'Beto', 2);
    const rounds = [mkRound('r1', 1, [])];
    const answers = [
      mkAnswer('r1', 'p1', LATE_JOIN_GROUP_ID, LATE_JOIN_GROUP_ID, 0),
      mkAnswer('r1', 'p2', 'Sol', 'g1', 1),
    ];

    const tied = calculateMatchAwards([p1, p2], rounds, answers);
    expect(tied.hasFirstPlaceTie).toBe(true);
    expect(tied.firstPlaceWinners).toHaveLength(2);
    expect(tied.pairAwards.soulmates).toBeNull();
    expect(tied.pairAwards.opposites).toBeNull();

    // Fallback sem histórico de rounds (usa answers direto) + desempate por majorityRounds
    const fallbackRes = calculateMatchAwards([p1, p2], [], [
      mkAnswer('r1', 'p1', 'Praia', 'g1', 0),
      mkAnswer('r1', 'p2', 'Marte', 'g2', 2),
      mkAnswer('r2', 'p2', LATE_JOIN_GROUP_ID, LATE_JOIN_GROUP_ID, 0),
    ]);
    expect(fallbackRes.ranking[0].player.id).toBe('p1');
    expect(fallbackRes.ranking[1].uniqueAnswers).toBe(1);
  });
});

describe('liveRivalry.ts — Telepatia ao vivo', () => {
  it('detecta pares com 3+ rodadas seguidas no mesmo galho válido e ordena por streak', () => {
    const p1 = mkPlayer('p1', 'Ana', 0);
    const p2 = mkPlayer('p2', 'Beto', 0);
    const p3 = mkPlayer('p3', 'Caio', 0);
    const p4 = mkPlayer('p4', 'Duda', 0);
    const rounds = [mkRound('r1', 1), mkRound('r2', 2), mkRound('r3', 3), mkRound('r4', 4)];
    const answers = [
      // r1: p1+p2 iguais, p3+p4 diferentes
      mkAnswer('r1', 'p1', 'A', 'g1', 0),
      mkAnswer('r1', 'p2', 'A', 'g1', 0),
      mkAnswer('r1', 'p3', 'X', 'g2', 2),
      mkAnswer('r1', 'p4', 'Y', 'g3', 2),
      // r2..r4: p1+p2 (streak 4) e p3+p4 (streak 3)
      mkAnswer('r2', 'p1', 'B', 'g1', 0),
      mkAnswer('r2', 'p2', 'B', 'g1', 0),
      mkAnswer('r2', 'p3', 'Z', 'g2', 0),
      mkAnswer('r2', 'p4', 'Z', 'g2', 0),
      mkAnswer('r3', 'p1', 'C', 'g1', 0),
      mkAnswer('r3', 'p2', 'C', 'g1', 0),
      mkAnswer('r3', 'p3', 'W', 'g2', 0),
      mkAnswer('r3', 'p4', 'W', 'g2', 0),
      mkAnswer('r4', 'p1', 'D', 'g1', 0),
      mkAnswer('r4', 'p2', 'D', 'g1', 0),
      mkAnswer('r4', 'p3', 'K', 'g2', 0),
      mkAnswer('r4', 'p4', 'K', 'g2', 0),
    ];

    expect(computeLiveTelepathyPairs([p1], rounds, answers)).toEqual([]);
    const pairs = computeLiveTelepathyPairs([p1, p2, p3, p4], rounds, answers, 3);
    expect(pairs).toHaveLength(2);
    expect(pairs[0].streak).toBe(4);
    expect(pairs[1].streak).toBe(3);

    // Rodada sem respostas (break) + resposta inválida (timeout ignorado)
    const emptyRound = mkRound('r5', 5);
    const withEmpty = computeLiveTelepathyPairs(
      [p1, p2],
      [...rounds, emptyRound],
      [...answers, mkAnswer('r5', 'p1', '', TIMEOUT_GROUP_ID, 2)],
      3
    );
    expect(withEmpty).toEqual([]);
  });
});

describe('playerMood.ts — sequências na maioria e selos de humor', () => {
  it('calcula streak ignorando late_join e rodadas não pontuadas e gera selos', () => {
    expect(computeCurrentMajorityStreaks([], [], [])).toEqual({});
    const p1 = mkPlayer('p1', 'Ana', 0);
    const p2 = mkPlayer('p2', 'Beto', 4);
    const rounds = [
      mkRound('r1', 1, ['g1']),
      mkRound('r2', 2, ['g1']),
      mkRound('r3', 3, []), // pontuada via birds_received !== 0
      mkRound('r4', 4, []), // não pontuada
    ];
    const answers = [
      mkAnswer('r1', 'p1', 'A', 'g1', 0),
      mkAnswer('r1', 'p2', 'X', 'g2', 2),
      mkAnswer('r2', 'p1', 'B', 'g1', 0),
      mkAnswer('r2', 'p2', LATE_JOIN_GROUP_ID, LATE_JOIN_GROUP_ID, 0),
      mkAnswer('r3', 'p1', 'C', 'g1', -1),
      mkAnswer('r3', 'p2', 'Y', 'g3', 2),
    ];

    const streaks = computeCurrentMajorityStreaks([p1, p2], rounds, answers);
    expect(streaks.p1).toBe(3);
    expect(streaks.p2).toBe(0);

    const badges = getPlayerStatusBadges([p1, p2], streaks);
    expect(badges.p1).toEqual({ isLeader: true, isLastPlace: false, hasHotStreak: true, streak: 3 });
    expect(badges.p2).toEqual({ isLeader: false, isLastPlace: true, hasHotStreak: false, streak: 0 });
    expect(getPlayerStatusBadges([p1, p2])).toMatchObject({ p1: { streak: 0 } });
    expect(getPlayerStatusBadges([])).toEqual({});
  });
});
