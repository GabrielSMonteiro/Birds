import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Answer, Player, Room, Round } from '../../src/types/game';

const mockState = {
  responses: new Map<string, unknown>(),
  errorTables: new Set<string>(),
};

function createChain(table: string) {
  let action = 'select';
  const chain: Record<string, unknown> = {
    select: vi.fn(() => {
      if (action === 'select') action = 'select';
      return chain;
    }),
    insert: vi.fn(() => {
      action = 'insert';
      return chain;
    }),
    upsert: vi.fn(() => {
      action = 'upsert';
      return chain;
    }),
    update: vi.fn(() => {
      action = 'update';
      return chain;
    }),
    delete: vi.fn(() => {
      action = 'delete';
      return chain;
    }),
    eq: vi.fn(() => chain),
    in: vi.fn(() => chain),
    order: vi.fn(() => chain),
    single: vi.fn(async () => resolveResult(table, action, true)),
    maybeSingle: vi.fn(async () => resolveResult(table, action, true)),
    then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
      Promise.resolve(resolveResult(table, action, false)).then(resolve, reject),
  };
  return chain;
}

function resolveResult(table: string, action: string, isSingle: boolean) {
  if (mockState.errorTables.has(`${table}:${action}`) || mockState.errorTables.has(table)) {
    return { data: null, error: { message: `Mock error on ${table}:${action}` } };
  }
  const key = `${table}:${action}`;
  if (mockState.responses.has(key)) {
    return { data: mockState.responses.get(key), error: null };
  }
  if (mockState.responses.has(table)) {
    return { data: mockState.responses.get(table), error: null };
  }
  return { data: isSingle ? { id: `${table}-1` } : [], error: null };
}

vi.mock('../../src/lib/supabase', () => ({
  getSupabaseClient: () => ({
    from: (table: string) => createChain(table),
  }),
  supabase: {
    from: (table: string) => createChain(table),
  },
  isSupabaseConfigured: true,
  supabaseConfigError: null,
}));

import {
  advanceToGrouping,
  applyPerchTumbleTransfer,
  claimHost,
  clearRoomLocalSession,
  confirmGroupingAndScore,
  fetchMatchHistory,
  finishGame,
  leaveRoom,
  mergeAnswerGroups,
  pickNextRoundModifier,
  reapplyAutoGrouping,
  returnToLobby,
  splitAnswerFromGroup,
  startGame,
  startNextRound,
  startSuddenDeathRound,
  submitAnswer,
  swapRoundQuestion,
} from '../../src/services/gameActions';
import { pushSecretHatQuestion } from '../../src/utils/secretHat';

const baseRoom: Room = {
  id: 'room-1',
  code: 'K7X2',
  host_token: 'tok-ana',
  status: 'LOBBY',
  mode: 'POOL',
  birds_pool: 30,
  total_rounds: 8,
  current_round: 0,
  timer_seconds: 30,
  max_players: 12,
  used_question_ids: [],
  special_rounds_enabled: true,
  created_at: '2026-01-01T00:00:00Z',
};

const ana: Player = {
  id: 'p1',
  room_id: 'room-1',
  name: 'Ana',
  avatar_bird: 'tucano',
  color: '#4A8FE7',
  birds_count: 2,
  player_token: 'tok-ana',
  is_connected: true,
  all_in_used: false,
  joined_at: '2026-01-01T00:00:00Z',
};

const beto: Player = {
  id: 'p2',
  room_id: 'room-1',
  name: 'Beto',
  avatar_bird: 'coruja',
  color: '#2E8B57',
  birds_count: 1,
  player_token: 'tok-beto',
  is_connected: true,
  all_in_used: false,
  joined_at: '2026-01-01T00:01:00Z',
};

const round1: Round = {
  id: 'r1',
  room_id: 'room-1',
  round_number: 1,
  question_id: 1,
  question_text: 'Qual sabor de pizza é o melhor?',
  timer_ends_at: null,
  majority_group_ids: [],
  modifier: 'normal',
  created_at: '2026-01-01T00:00:00Z',
};

beforeEach(() => {
  mockState.responses.clear();
  mockState.errorTables.clear();
  localStorage.clear();
  sessionStorage.clear();
});

describe('gameActions.ts — lógica de serviço e fluxos Supabase', () => {
  it('pickNextRoundModifier cobre todas as regras (desabilitado, rodada 1, morte súbita, streak e sorteio)', () => {
    expect(
      pickNextRoundModifier({
        nextRoundNumber: 1,
        specialRoundsEnabled: true,
        lastModifier: 'normal',
        normalStreak: 0,
      })
    ).toEqual({ modifier: 'normal', nextNormalStreak: 1 });

    expect(
      pickNextRoundModifier({
        nextRoundNumber: 3,
        specialRoundsEnabled: true,
        lastModifier: 'golden_nest',
        normalStreak: 0,
      })
    ).toEqual({ modifier: 'normal', nextNormalStreak: 1 });

    expect(
      pickNextRoundModifier({
        nextRoundNumber: 2,
        specialRoundsEnabled: true,
        lastModifier: 'normal',
        normalStreak: 1,
        rng: () => 0.9,
      })
    ).toEqual({ modifier: 'normal', nextNormalStreak: 2 });

    expect(
      pickNextRoundModifier({
        nextRoundNumber: 4,
        specialRoundsEnabled: true,
        lastModifier: 'normal',
        normalStreak: 3,
        rng: () => 0,
      })
    ).toEqual({ modifier: 'golden_nest', nextNormalStreak: 0 });
  });

  it('startGame, startNextRound (com Cartola Secreta e {JOGADOR}) e startSuddenDeathRound', async () => {
    mockState.responses.set('rounds:insert', round1);
    mockState.responses.set('rooms:update', { ...baseRoom, status: 'ANSWERING', current_round: 1 });
    mockState.responses.set('players:select', [ana, beto]);

    pushSecretHatQuestion(baseRoom.code, {
      id: 'sh1',
      text: 'Qual sabor de pizza {JOGADOR} ama?',
      authorId: beto.id,
      authorName: beto.name,
    });

    const started = await startGame({ ...baseRoom, birds_pool: 0 }, [ana, beto]);
    expect(started.room.status).toBe('ANSWERING');

    // Próxima rodada com modificador especial garantido (forçando streak 3)
    sessionStorage.setItem(
      `segue_o_bando_special_tracker_${baseRoom.id}`,
      JSON.stringify({ lastModifier: 'normal', normalStreak: 3 })
    );
    const next = await startNextRound({ ...baseRoom, current_round: 1 }, [ana, beto]);
    expect(next.round.id).toBe('r1');

    // Morte súbita
    const sd = await startSuddenDeathRound({ ...baseRoom, current_round: 2 }, [ana, beto]);
    expect(sd.round.id).toBe('r1');

    // Erros em startGame
    mockState.errorTables.add('rounds:delete');
    await expect(startGame(baseRoom, [ana, beto])).rejects.toThrow();
  });

  it('submitAnswer, advanceToGrouping, mergeAnswerGroups, splitAnswerFromGroup e reapplyAutoGrouping', async () => {
    const ans: Answer = {
      id: 'a1',
      round_id: 'r1',
      player_id: ana.id,
      raw_text: 'Calabresa',
      group_id: 'grp_1',
      birds_received: 0,
      is_all_in: true,
      submitted_at: '2026-01-01T00:00:00Z',
    };
    mockState.responses.set('answers:upsert', ans);
    const saved = await submitAnswer('r1', ana.id, 'Calabresa', true);
    expect(saved.id).toBe('a1');

    mockState.responses.set('answers:select', [ans]);
    await advanceToGrouping(baseRoom.id, 'r1');

    await mergeAnswerGroups('r1', ['a1', 'a2'], 'grp_target');
    const newGrp = await splitAnswerFromGroup('a1');
    expect(newGrp.startsWith('grp_')).toBe(true);

    await reapplyAutoGrouping('r1', [ans]);

    // Erro em submitAnswer
    mockState.errorTables.add('answers:upsert');
    await expect(submitAnswer('r1', ana.id, 'Erro')).rejects.toThrow();
  });

  it('confirmGroupingAndScore, finishGame, fetchMatchHistory, claimHost, returnToLobby e leaveRoom', async () => {
    const answers: Answer[] = [
      {
        id: 'a1',
        round_id: 'r1',
        player_id: ana.id,
        raw_text: 'Praia',
        group_id: 'g1',
        birds_received: 0,
        is_all_in: true,
        submitted_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 'a2',
        round_id: 'r1',
        player_id: beto.id,
        raw_text: 'Montanha',
        group_id: 'g2',
        birds_received: 0,
        is_all_in: false,
        submitted_at: '2026-01-01T00:00:00Z',
      },
    ];
    mockState.responses.set('answers:select', answers);
    mockState.responses.set('players:select', [ana, beto]);
    mockState.responses.set('rounds:select', [round1]);
    mockState.responses.set('rooms:select', { ...baseRoom, status: 'GROUPING' });

    const result = await confirmGroupingAndScore(baseRoom, round1, [ana, beto], answers);
    expect(result.scoreSummary.isChaos).toBe(true);
    expect(result.applied).toBe(true);

    // Idempotência: se sala não está mais em GROUPING, retorna applied: false
    mockState.responses.set('rooms:select', { ...baseRoom, status: 'BIRDS_FLYING' });
    const skipped = await confirmGroupingAndScore(baseRoom, round1, [ana, beto], answers);
    expect(skipped.applied).toBe(false);

    await finishGame(baseRoom.id);
    const history = await fetchMatchHistory(baseRoom.id);
    expect(history.rounds).toHaveLength(1);
    expect(history.answers).toHaveLength(2);

    // Sem rounds retorna vazio
    mockState.responses.set('rounds:select', []);
    expect(await fetchMatchHistory(baseRoom.id)).toEqual({ rounds: [], answers: [] });

    // claimHost sucesso e erro
    expect(await claimHost(baseRoom.id, beto.player_token)).toEqual({ ok: true });
    mockState.errorTables.add('rooms:update');
    const failedClaim = await claimHost(baseRoom.id, beto.player_token);
    expect(failedClaim.ok).toBe(false);
    mockState.errorTables.clear();

    // returnToLobby sucesso e erro
    await returnToLobby(baseRoom.id);
    mockState.errorTables.add('rooms:update');
    await expect(returnToLobby(baseRoom.id)).rejects.toThrow();
    mockState.errorTables.clear();

    // leaveRoom: Host transfere liderança para Beto
    mockState.responses.set('players:select', [ana, beto]);
    await leaveRoom(baseRoom, [ana, beto], ana);

    // leaveRoom: Último jogador apaga sala inteira
    mockState.responses.set('players:select', [beto]);
    await leaveRoom(baseRoom, [beto], beto);

    // clearRoomLocalSession limpa chaves
    clearRoomLocalSession(baseRoom.id, baseRoom.code);
  });

  it('swapRoundQuestion sorteia nova carta, trata forbidden_word e erros de banco', async () => {
    mockState.responses.set('rounds:update', { ...round1, question_id: 99, question_text: 'Nova carta' });
    mockState.responses.set('rooms:update', { ...baseRoom, used_question_ids: [1, 99] });

    const swapped = await swapRoundQuestion(baseRoom, round1, [ana, beto]);
    expect(swapped.round.question_id).toBe(99);
    expect(swapped.room.used_question_ids).toContain(99);

    // Modificador forbidden_word e fast_wind
    const fwRound: Round = { ...round1, modifier: 'forbidden_word', forbidden_word: 'Sol' };
    const swappedFw = await swapRoundQuestion(baseRoom, fwRound, [ana, beto]);
    expect(swappedFw.round.id).toBe(round1.id);

    const fastRound: Round = { ...round1, modifier: 'fast_wind' };
    const swappedFast = await swapRoundQuestion({ ...baseRoom, timer_seconds: 0 }, fastRound);
    expect(swappedFast.round.id).toBe(round1.id);

    // Erro ao atualizar rounds
    mockState.errorTables.add('rounds:update');
    await expect(swapRoundQuestion(baseRoom, round1, [ana, beto])).rejects.toThrow(/trocar a carta/i);
    mockState.errorTables.clear();

    // Erro ao atualizar rooms
    mockState.errorTables.add('rooms:update');
    await expect(swapRoundQuestion(baseRoom, round1, [ana, beto])).rejects.toThrow(/baralho da sala/i);
    mockState.errorTables.clear();
  });

  it('applyPerchTumbleTransfer transfere 1 pássaro do jogador abaixo ou adiciona +1 no empate em 0', async () => {
    mockState.responses.set('players:select', [
      { id: ana.id, birds_count: 1 },
      { id: beto.id, birds_count: 2 },
    ]);
    const res1 = await applyPerchTumbleTransfer(ana, beto);
    expect(res1).toEqual({
      fallenBirdsCount: 2,
      belowBirdsCount: 1,
      transferredFromBelow: true,
    });

    // Empate em 0 pássaros: adiciona +1 em quem caiu sem negativar quem estava abaixo
    mockState.responses.set('players:select', [
      { id: ana.id, birds_count: 0 },
      { id: beto.id, birds_count: 0 },
    ]);
    const resZero = await applyPerchTumbleTransfer(ana, beto);
    expect(resZero).toEqual({
      fallenBirdsCount: 1,
      belowBirdsCount: 0,
      transferredFromBelow: false,
    });

    // Erro de banco
    mockState.errorTables.add('players:select');
    await expect(applyPerchTumbleTransfer(ana, beto)).rejects.toThrow(/placar dos poleiros/i);
    mockState.errorTables.clear();
  });
});
