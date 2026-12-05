import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { Answer, Player, Room, Round } from '../../src/types/game';

type ListenerEntry = {
  type: string;
  filter: Record<string, unknown>;
  cb: (payload: Record<string, unknown>) => void;
};

class MockChannel {
  name: string;
  listeners: ListenerEntry[] = [];
  statusCb: ((status: string) => void | Promise<void>) | null = null;
  presenceMap: Record<string, Array<{ player_token?: string }>> = {};
  track = vi.fn(async () => 'ok');
  send = vi.fn(async () => 'ok');

  constructor(name: string) {
    this.name = name;
  }

  on(type: string, filter: Record<string, unknown>, cb: (payload: Record<string, unknown>) => void) {
    this.listeners.push({ type, filter, cb });
    return this;
  }

  subscribe(cb?: (status: string) => void | Promise<void>) {
    this.statusCb = cb ?? null;
    return this;
  }

  presenceState() {
    return this.presenceMap;
  }

  emitPostgres(table: string, event: string, payload: Record<string, unknown>) {
    for (const l of this.listeners) {
      if (l.type === 'postgres_changes' && l.filter.table === table && l.filter.event === event) {
        l.cb(payload);
      }
    }
  }

  emitPresence(event: string) {
    for (const l of this.listeners) {
      if (l.type === 'presence' && l.filter.event === event) {
        l.cb({});
      }
    }
  }
}

const state = vi.hoisted(() => ({
  configured: true,
  configError: null as string | null,
  channels: [] as MockChannel[],
  removeChannel: vi.fn(),
  roomResponse: { data: null as unknown, error: null as unknown },
  playersResponse: { data: [] as unknown, error: null as unknown },
  roundResponses: [] as Array<{ data: unknown; error: unknown }>,
  answersResponse: { data: [] as unknown, error: null as unknown },
}));

function makeQuery(table: string) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    order: () => chain,
    limit: () => chain,
    maybeSingle: async () => {
      if (table === 'rooms') return state.roomResponse;
      if (table === 'rounds') return state.roundResponses.shift() ?? { data: null, error: null };
      return { data: null, error: null };
    },
    then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => {
      const res =
        table === 'players'
          ? state.playersResponse
          : table === 'answers'
            ? state.answersResponse
            : { data: [], error: null };
      return Promise.resolve(res).then(resolve, reject);
    },
  };
  return chain;
}

const mockClient = {
  from: (table: string) => makeQuery(table),
  channel: (name: string) => {
    const ch = new MockChannel(name);
    state.channels.push(ch);
    return ch;
  },
  removeChannel: (ch: unknown) => state.removeChannel(ch),
};

vi.mock('../../src/lib/supabase', () => ({
  get supabase() {
    return state.configured ? mockClient : null;
  },
  get isSupabaseConfigured() {
    return state.configured;
  },
  get supabaseConfigError() {
    return state.configError;
  },
}));

import { useRoomRealtime } from '../../src/hooks/useRoomRealtime';
import { useRoundRealtime } from '../../src/hooks/useRoundRealtime';

const room1: Room = {
  id: 'room-1',
  code: 'K7X2',
  host_token: 'tok-ana',
  status: 'ANSWERING',
  mode: 'POOL',
  birds_pool: 30,
  total_rounds: 8,
  current_round: 1,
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
  birds_count: 0,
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
  question_id: 10,
  question_text: 'Pergunta 1',
  timer_ends_at: null,
  majority_group_ids: [],
  modifier: 'normal',
  created_at: '2026-01-01T00:00:00Z',
};

const round2: Round = {
  ...round1,
  id: 'r2',
  round_number: 2,
  question_text: 'Pergunta 2',
};

const ans1: Answer = {
  id: 'a1',
  round_id: 'r1',
  player_id: 'p1',
  raw_text: 'Praia',
  group_id: 'g1',
  birds_received: 0,
  is_all_in: false,
  submitted_at: '2026-01-01T00:00:00Z',
};

const ans2: Answer = {
  ...ans1,
  id: 'a2',
  player_id: 'p2',
  raw_text: 'Campo',
  group_id: 'g2',
};

beforeEach(() => {
  state.configured = true;
  state.configError = null;
  state.channels = [];
  state.removeChannel.mockClear();
  state.roomResponse = { data: room1, error: null };
  state.playersResponse = { data: [beto, ana], error: null };
  state.roundResponses = [];
  state.answersResponse = { data: [ans1], error: null };
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useRoomRealtime — 100% de caminhos Realtime, Presence e erros', () => {
  it('trata Supabase não configurado, código vazio, erro no banco e sala não encontrada', async () => {
    // 1. Supabase não configurado
    state.configured = false;
    state.configError = 'Falta env';
    const r1 = renderHook(() => useRoomRealtime({ roomCode: 'K7X2', playerToken: 'tok-ana' }));
    await waitFor(() => expect(r1.result.current.loading).toBe(false));
    expect(r1.result.current.error).toBe('Falta env');

    // fallback sem supabaseConfigError
    state.configError = null;
    const r1b = renderHook(() => useRoomRealtime({ roomCode: 'K7X2', playerToken: 'tok-ana' }));
    await waitFor(() => expect(r1b.result.current.loading).toBe(false));
    expect(r1b.result.current.error).toContain('não configurado');

    // 2. Código vazio
    state.configured = true;
    const r2 = renderHook(() => useRoomRealtime({ roomCode: '   ', playerToken: 'tok-ana' }));
    await waitFor(() => expect(r2.result.current.loading).toBe(false));
    expect(r2.result.current.notFound).toBe(true);

    // 3. Erro na query de rooms
    state.roomResponse = { data: null, error: { message: 'DB offline' } };
    const r3 = renderHook(() => useRoomRealtime({ roomCode: 'K7X2', playerToken: 'tok-ana' }));
    await waitFor(() => expect(r3.result.current.loading).toBe(false));
    expect(r3.result.current.error).toContain('DB offline');

    // 4. Sala não encontrada
    state.roomResponse = { data: null, error: null };
    const r4 = renderHook(() => useRoomRealtime({ roomCode: 'XXXX', playerToken: 'tok-ana' }));
    await waitFor(() => expect(r4.result.current.loading).toBe(false));
    expect(r4.result.current.notFound).toBe(true);
  });

  it('sincroniza sala, jogadores, erro em players, eventos INSERT/UPDATE/DELETE e Presence', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    // Erro ao buscar jogadores na carga inicial
    state.playersResponse = { data: null, error: { message: 'players fail' } };
    const { result, unmount } = renderHook(() =>
      useRoomRealtime({ roomCode: 'k7x2', playerToken: 'tok-ana', trackPresence: true })
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(errSpy).toHaveBeenCalled();

    // Restaura players e dispara SUBSCRIBED nos canais
    state.playersResponse = { data: [beto, ana], error: null };
    const dbChannel = state.channels.find((c) => c.name === 'db-room-room-1')!;
    const presenceChannel = state.channels.find((c) => c.name === 'room:K7X2')!;

    await act(async () => {
      await dbChannel.statusCb?.('SUBSCRIBED');
    });
    expect(result.current.players.map((p) => p.id)).toEqual(['p1', 'p2']);

    // Presence sync / join / leave + track
    presenceChannel.presenceMap = {
      'tok-ana': [{ player_token: 'tok-ana' }],
      'tok-beto': [{ player_token: 'tok-beto' }],
    };
    await act(async () => {
      await presenceChannel.statusCb?.('SUBSCRIBED');
      presenceChannel.emitPresence('sync');
      presenceChannel.emitPresence('join');
      presenceChannel.emitPresence('leave');
    });
    expect(presenceChannel.track).toHaveBeenCalled();
    expect(result.current.onlineTokens.has('tok-beto')).toBe(true);

    // Postgres UPDATE em rooms
    act(() => {
      dbChannel.emitPostgres('rooms', 'UPDATE', { new: { ...room1, status: 'GROUPING' } });
    });
    expect(result.current.room?.status).toBe('GROUPING');

    // Postgres INSERT em players (novo e duplicado) + UPDATE
    const caio: Player = { ...beto, id: 'p3', name: 'Caio', joined_at: '2026-01-01T00:02:00Z' };
    act(() => {
      dbChannel.emitPostgres('players', 'INSERT', { new: caio });
      dbChannel.emitPostgres('players', 'INSERT', { new: { ...caio, name: 'Caio2' } });
      dbChannel.emitPostgres('players', 'UPDATE', { new: { ...caio, birds_count: 3 } });
    });
    expect(result.current.players.find((p) => p.id === 'p3')?.birds_count).toBe(3);

    // Postgres DELETE em players: sem id (refetch), outro room (ignorado), e pertencente à sala
    await act(async () => {
      dbChannel.emitPostgres('players', 'DELETE', { old: {} });
      dbChannel.emitPostgres('players', 'DELETE', { old: { id: 'p-other', room_id: 'other' } });
      dbChannel.emitPostgres('players', 'DELETE', { old: { id: 'p3', room_id: 'room-1' } });
    });
    expect(result.current.players.some((p) => p.id === 'p3')).toBe(false);

    // Postgres DELETE em rooms (outro id ignorado e id da sala limpa tudo)
    act(() => {
      dbChannel.emitPostgres('rooms', 'DELETE', { old: { id: 'room-other' } });
      dbChannel.emitPostgres('rooms', 'DELETE', { old: { id: 'room-1' } });
    });
    expect(result.current.notFound).toBe(true);
    expect(result.current.room).toBeNull();

    unmount();
    expect(state.removeChannel).toHaveBeenCalled();
  });
});

describe('useRoundRealtime — 100% de caminhos de rounds e answers', () => {
  it('lida com room null, LOBBY rodada 0, fallback de rodada, erro em answers e todos os eventos Realtime', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    // 1. room null
    const { result, rerender, unmount } = renderHook(
      ({ room }) => useRoundRealtime(room),
      { initialProps: { room: null as Room | null } }
    );
    expect(result.current.currentRound).toBeNull();

    // 2. LOBBY rodada 0
    rerender({ room: { ...room1, status: 'LOBBY', current_round: 0 } });
    await waitFor(() => expect(result.current.loadingRound).toBe(false));
    expect(result.current.currentRound).toBeNull();

    // 3. Rodada 1 não encontrada na 1ª query -> fallback encontra na 2ª query, mas answers falha
    state.roundResponses = [
      { data: null, error: null },
      { data: round1, error: null },
    ];
    state.answersResponse = { data: null, error: { message: 'answers fail' } };
    rerender({ room: room1 });
    await waitFor(() => expect(result.current.currentRound?.id).toBe('r1'));
    expect(errSpy).toHaveBeenCalled();

    // 4. Nenhuma rodada encontrada no banco (limpa answers)
    state.roundResponses = [
      { data: null, error: null },
      { data: null, error: null },
    ];
    await act(async () => {
      await result.current.refetchRound();
    });
    expect(result.current.currentRound).toBeNull();
    expect(result.current.answers).toEqual([]);

    // 5. Carga direta da rodada 1 com respostas
    state.roundResponses = [{ data: round1, error: null }];
    state.answersResponse = { data: [ans1], error: null };
    await act(async () => {
      await result.current.refetchRound();
    });
    expect(result.current.currentRound?.id).toBe('r1');
    expect(result.current.answers).toHaveLength(1);

    const roundsChannel = [...state.channels].reverse().find((c) => c.name === 'db-rounds-room-1')!;
    const answersChannel = [...state.channels].reverse().find((c) => c.name === 'db-answers-r1')!;

    // answersChannel SUBSCRIBED (refetch) antes dos eventos INSERT/UPDATE/DELETE
    await act(async () => {
      await answersChannel.statusCb?.('SUBSCRIBED');
    });
    await act(async () => {
      answersChannel.emitPostgres('answers', 'INSERT', { new: ans2 });
      answersChannel.emitPostgres('answers', 'INSERT', { new: { ...ans2, raw_text: 'Campo 2' } });
      answersChannel.emitPostgres('answers', 'UPDATE', { new: { ...ans2, raw_text: 'Campo 3' } });
      answersChannel.emitPostgres('answers', 'UPDATE', {
        new: { ...ans2, id: 'a3', player_id: 'p3', raw_text: 'Sol' },
      });
    });
    expect(result.current.answers).toHaveLength(3);

    await act(async () => {
      answersChannel.emitPostgres('answers', 'DELETE', { old: {} });
      answersChannel.emitPostgres('answers', 'DELETE', { old: { id: 'other', round_id: 'other' } });
      answersChannel.emitPostgres('answers', 'DELETE', { old: { id: 'a1', round_id: 'r1' } });
    });

    // roundsChannel UPDATE (mesmo id e id diferente) + INSERT (nova rodada e rodada antiga ignorada)
    act(() => {
      roundsChannel.emitPostgres('rounds', 'UPDATE', { new: { ...round1, question_text: 'Editada' } });
      roundsChannel.emitPostgres('rounds', 'UPDATE', { new: { ...round2, question_text: 'Outra' } });
    });
    expect(result.current.currentRound?.question_text).toBe('Editada');

    act(() => {
      roundsChannel.emitPostgres('rounds', 'INSERT', { new: round2 });
      roundsChannel.emitPostgres('rounds', 'INSERT', { new: round1 });
    });
    expect(result.current.currentRound?.id).toBe('r2');

    // Supabase null durante fetchAnswersForRound (guarda)
    state.configured = false;
    await act(async () => {
      await result.current.refetchRound();
    });
    expect(result.current.currentRound).toBeNull();

    unmount();
    expect(state.removeChannel).toHaveBeenCalled();
  });

  it('useRoundRealtime aguarda enabled=true antes de buscar/assinar (entrada tardia pós-RLS)', async () => {
    state.roundResponses = [{ data: round1, error: null }];
    state.answersResponse = { data: [ans1], error: null };

    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => useRoundRealtime(room1, enabled),
      { initialProps: { enabled: false } }
    );

    // Enquanto ainda não é membro, não busca nem abre canais
    expect(result.current.currentRound).toBeNull();
    expect(state.channels).toHaveLength(0);

    // Assim que entra na sala (enabled=true), carrega rodada ativa e respostas automaticamente
    rerender({ enabled: true });

    await waitFor(() => {
      expect(result.current.currentRound?.id).toBe('r1');
      expect(result.current.answers).toHaveLength(1);
    });
    expect(state.channels.some((c) => c.name === 'db-rounds-room-1')).toBe(true);
  });
});
