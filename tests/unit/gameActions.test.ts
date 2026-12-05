import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Answer, Player, Room, Round } from '../../src/types/game';

const mockState = {
  responses: new Map<string, unknown>(),
  errorTables: new Set<string>(),
  rpcHandlers: new Map<string, (args?: Record<string, unknown>) => unknown>(),
  enableRpc: false,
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
  getSupabaseClient: () => {
    const client: Record<string, unknown> = {
      from: (table: string) => createChain(table),
    };
    if (mockState.enableRpc) {
      client.rpc = vi.fn(async (fnName: string, args?: Record<string, unknown>) => {
        const handler = mockState.rpcHandlers.get(fnName);
        if (handler) return handler(args);
        return { data: null, error: { code: 'PGRST202', message: `Could not find the function ${fnName}` } };
      });
    }
    return client;
  },
  supabase: {
    from: (table: string) => createChain(table),
  },
  getCachedAccessToken: () => 'jwt-mock-token',
  supabaseUrl: 'https://demo.supabase.co',
  supabaseAnonKey: 'anon-mock-key',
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
  joinRoomByCodeRpc,
  leaveRoom,
  leaveRoomOnUnload,
  lookupRoomByCode,
  mergeAnswerGroups,
  pickNextRoundModifier,
  reapplyAutoGrouping,
  removeOfflinePlayer,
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
  mockState.rpcHandlers.clear();
  mockState.enableRpc = false;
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

  it('applyPerchTumbleTransfer faz quem caiu descer 1 posição ficando com +1 pássaro acima do jogador debaixo', async () => {
    mockState.responses.set('players:select', [
      { id: ana.id, birds_count: 1 },
      { id: beto.id, birds_count: 4 },
    ]);
    const res1 = await applyPerchTumbleTransfer(ana, beto);
    expect(res1).toEqual({
      fallenBirdsCount: 5,
      belowBirdsCount: 4,
      transferredFromBelow: false,
    });

    // Empate em 0 pássaros: quem caiu vai para 1 e desce atrás do outro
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

  it('RPCs de segurança (lookupRoomByCode, joinRoomByCodeRpc, claimHost e leaveRoom) com fallback pré-migração', async () => {
    mockState.enableRpc = true;

    // 1) lookup_room_by_code via RPC (sem vazar host_token)
    mockState.rpcHandlers.set('lookup_room_by_code', () => ({
      data: [
        {
          id: baseRoom.id,
          code: baseRoom.code,
          status: 'LOBBY',
          mode: 'POOL',
          max_players: 12,
          birds_pool: 50,
          total_rounds: 10,
          current_round: 0,
          timer_seconds: 45,
          special_rounds_enabled: true,
          created_at: baseRoom.created_at,
          players_count: 2,
          taken_birds: ['tucano', 'coruja'],
          is_member: false,
        },
      ],
      error: null,
    }));

    const found = await lookupRoomByCode('k7x2');
    expect(found).not.toBeNull();
    expect(found?.room.host_token).toBe('');
    expect(found?.playersCount).toBe(2);
    expect(found?.takenBirds).toEqual(['tucano', 'coruja']);
    expect(found?.isMember).toBe(false);

    // 2) join_room_by_code sucesso + erro de ave ocupada
    mockState.rpcHandlers.set('join_room_by_code', () => ({
      data: { ok: true, already_in: false, player: beto },
      error: null,
    }));
    const joined = await joinRoomByCodeRpc({
      code: 'k7x2',
      name: 'Beto',
      avatarBird: 'coruja',
      color: '#2E8B57',
    });
    expect(joined).toEqual({ ok: true, player: beto, alreadyIn: false });

    mockState.rpcHandlers.set('join_room_by_code', () => ({
      data: { ok: false, code: 'BIRD_TAKEN', bird_owner: 'Ana', error: 'Ana acabou de pegar esse pássaro.' },
      error: null,
    }));
    const birdTaken = await joinRoomByCodeRpc({
      code: 'k7x2',
      name: 'Beto',
      avatarBird: 'tucano',
      color: '#2E8B57',
    });
    expect(birdTaken).toEqual({
      ok: false,
      code: 'BIRD_TAKEN',
      birdOwner: 'Ana',
      error: 'Ana acabou de pegar esse pássaro.',
    });

    // 3) claim_room_host sucesso e recusa para não-membro
    mockState.rpcHandlers.set('claim_room_host', () => ({ data: { ok: true }, error: null }));
    expect(await claimHost(baseRoom.id, beto.player_token)).toEqual({ ok: true });

    mockState.rpcHandlers.set('claim_room_host', () => ({
      data: { ok: false, error: 'Apenas jogadores da sala podem assumir a liderança.' },
      error: null,
    }));
    expect(await claimHost(baseRoom.id, 'intruso')).toEqual({
      ok: false,
      error: 'Apenas jogadores da sala podem assumir a liderança.',
    });

    // 4) leave_room_safe via RPC
    const leaveSpy = vi.fn(() => ({ data: null, error: null }));
    mockState.rpcHandlers.set('leave_room_safe', leaveSpy);
    await leaveRoom(baseRoom, [ana, beto], ana);
    expect(leaveSpy).toHaveBeenCalledWith({ p_room_id: baseRoom.id });

    // 5) Fallback automático quando RPC ainda não existe (PGRST202 pré-migração)
    mockState.rpcHandlers.clear();
    mockState.responses.set('rooms:select', baseRoom);
    mockState.responses.set('players:select', [ana, beto]);
    const fallbackLookup = await lookupRoomByCode('K7X2', ana.player_token);
    expect(fallbackLookup?.isMember).toBe(true);
    expect(fallbackLookup?.playersCount).toBe(2);

    const fallbackJoin = await joinRoomByCodeRpc({
      code: 'K7X2',
      name: 'Beto',
      avatarBird: 'coruja',
      color: '#2E8B57',
    });
    expect(fallbackJoin.ok).toBe(false);
    if (!fallbackJoin.ok) {
      expect(fallbackJoin.rpcUnavailable).toBe(true);
    }

    // 6) leaveRoomOnUnload envia POST keepalive para leave_room_safe com JWT e removeOfflinePlayer apaga linha
    const fetchSpy = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', fetchSpy);
    expect(leaveRoomOnUnload(baseRoom.id, baseRoom.code)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://demo.supabase.co/rest/v1/rpc/leave_room_safe',
      expect.objectContaining({
        method: 'POST',
        keepalive: true,
        headers: expect.objectContaining({
          apikey: 'anon-mock-key',
          Authorization: 'Bearer jwt-mock-token',
        }),
        body: JSON.stringify({ p_room_id: baseRoom.id }),
      })
    );
    vi.unstubAllGlobals();

    expect(await removeOfflinePlayer(beto.id)).toBe(true);
    mockState.errorTables.add('players:delete');
    expect(await removeOfflinePlayer(beto.id)).toBe(false);
    mockState.errorTables.clear();
  });
});
