import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { pushSecretHatQuestion } from '../../src/utils/secretHat';

type BroadcastEntry = {
  event: string;
  cb: (msg: { payload?: Record<string, unknown> }) => void;
};

class MockBroadcastChannel {
  name: string;
  listeners: BroadcastEntry[] = [];
  statusCb: ((status: string) => void) | null = null;
  send = vi.fn(async () => 'ok');

  constructor(name: string) {
    this.name = name;
  }

  on(_type: string, filter: { event: string }, cb: (msg: { payload?: Record<string, unknown> }) => void) {
    this.listeners.push({ event: filter.event, cb });
    return this;
  }

  subscribe(cb?: (status: string) => void) {
    this.statusCb = cb ?? null;
    return this;
  }

  emit(event: string, payload?: Record<string, unknown>) {
    for (const l of this.listeners) {
      if (l.event === event) {
        l.cb({ payload });
      }
    }
  }
}

const state = vi.hoisted(() => ({
  channels: [] as MockBroadcastChannel[],
  removeChannel: vi.fn(),
}));

const mockClient = {
  channel: (name: string) => {
    const ch = new MockBroadcastChannel(name);
    state.channels.push(ch);
    return ch;
  },
  removeChannel: (ch: unknown) => state.removeChannel(ch),
};

vi.mock('../../src/lib/supabase', () => ({
  get supabase() {
    return mockClient;
  },
}));

import { useRoomReactions } from '../../src/hooks/useRoomReactions';

beforeEach(() => {
  vi.useFakeTimers();
  state.channels = [];
  state.removeChannel.mockClear();
  sessionStorage.clear();
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useRoomReactions — 100% de eventos Broadcast, throttles, dedup, cartola e carimbos', () => {
  it('cobre todos os broadcasts recebidos (válidos, duplicados e malformados), timers e limpeza no unmount', async () => {
    // Pré-popula cartola para testar inicialização do Host + fallback sem crypto.randomUUID
    pushSecretHatQuestion('K7X2', {
      id: 'init-1',
      text: 'Pergunta inicial na cartola?',
      authorId: 'p2',
      authorName: 'Beto',
    });

    const onPlayerLeft = vi.fn();
    const { result, rerender, unmount } = renderHook(
      ({ enabled, roundKey, isHost }) =>
        useRoomReactions({
          roomCode: 'K7X2',
          enabled,
          roundKey,
          playerId: 'p1',
          playerName: 'Ana',
          avatarBird: 'papagaio',
          isHost,
          playersCount: 2,
          onPlayerLeft,
        }),
      { initialProps: { enabled: false, roundKey: 'r1', isHost: true } }
    );

    expect(result.current.secretPool.count).toBe(1);

    // Habilita canal como Host
    rerender({ enabled: true, roundKey: 'r1', isHost: true });
    const ch = state.channels[state.channels.length - 1];

    // Timer de sync inicial (450ms)
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(ch.send).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'sync_secret_pool' })
    );

    // 1. reaction: inválido, válido, duplicado e expiração
    act(() => {
      ch.emit('reaction', undefined);
      ch.emit('reaction', { id: 'rx1', reactionKey: 'obvio', playerName: 'Beto', avatarBird: 'corvo' });
      ch.emit('reaction', { id: 'rx1', reactionKey: 'obvio', playerName: 'Beto', avatarBird: 'corvo' });
    });
    expect(result.current.floatingReactions).toHaveLength(1);
    act(() => {
      vi.advanceTimersByTime(2300);
    });
    expect(result.current.floatingReactions).toHaveLength(0);

    // 2. bird_call: inválido, conhecido, duplicado, birdId fora da allowlist (bloqueado), troca válida (cancela prevTimer) e expiração
    act(() => {
      ch.emit('bird_call', { id: 'bad' });
      ch.emit('bird_call', { id: 'bc1', playerId: 'p2', birdId: 'tucano' });
      ch.emit('bird_call', { id: 'bc1', playerId: 'p2', birdId: 'tucano' });
      ch.emit('bird_call', { id: 'bc-evil', playerId: 'p2', birdId: '../../etc/passwd' });
    });
    expect(result.current.activeBirdCalls[0].label).toBe('Tróc-tróc!');
    act(() => {
      ch.emit('bird_call', { id: 'bc2', playerId: 'p2', birdId: 'pardal' });
    });
    expect(result.current.activeBirdCalls[0].label).toBe('Piu-piu!');
    act(() => {
      vi.advanceTimersByTime(1700);
    });
    expect(result.current.activeBirdCalls).toHaveLength(0);

    // 3. throw_item: inválido, válido, duplicado e expiração
    act(() => {
      ch.emit('throw_item', { id: 'tbad' });
      ch.emit('throw_item', { id: 't1', fromPlayerId: 'p2', toPlayerId: 'p1', item: 'tomato' });
      ch.emit('throw_item', { id: 't1', fromPlayerId: 'p2', toPlayerId: 'p1', item: 'tomato' });
    });
    expect(result.current.incomingThrows).toHaveLength(1);
    act(() => {
      vi.advanceTimersByTime(950);
    });
    expect(result.current.incomingThrows).toHaveLength(0);

    // 4. protest_branch: inválido, 2 votantes + repetido + timer reset + expiração
    act(() => {
      ch.emit('protest_branch', { id: 'pbad' });
      ch.emit('protest_branch', { id: 'pr1', groupId: 'g1', playerId: 'p2', playerName: 'Beto' });
      ch.emit('protest_branch', { id: 'pr1', groupId: 'g1', playerId: 'p2', playerName: 'Beto' });
      ch.emit('protest_branch', { id: 'pr2', groupId: 'g1', playerId: 'p3', playerName: 'Caio' });
      ch.emit('protest_branch', { id: 'pr3', groupId: 'g1', playerId: 'p2', playerName: 'Beto' });
    });
    expect(result.current.protestCounts.g1).toBe(2);
    act(() => {
      vi.advanceTimersByTime(2900);
    });
    expect(result.current.activeProtests.g1).toBeUndefined();

    // 5. branch_reaction: inválido, válido, duplicado e expiração
    act(() => {
      ch.emit('branch_reaction', { id: 'bbad' });
      ch.emit('branch_reaction', { id: 'br1', groupId: 'g1', playerId: 'p2', kind: 'laugh' });
      ch.emit('branch_reaction', { id: 'br1', groupId: 'g1', playerId: 'p2', kind: 'laugh' });
    });
    expect(result.current.branchReactionCounts.g1.laugh).toBe(1);
    act(() => {
      vi.advanceTimersByTime(1300);
    });
    expect(result.current.floatingBranchStickers).toHaveLength(0);

    // 6. podium_stamp: inválido (incluindo text vazio), 3 carimbos válidos (inclui palavra), duplicado e 4º bloqueado
    act(() => {
      ch.emit('podium_stamp', { id: 'sbad' });
      ch.emit('podium_stamp', { id: 'sbad-txt', stampId: 'text', text: '   ', xPercent: 20, yPercent: 20, rotation: 0, authorId: 'p2', authorName: 'Beto' });
      ch.emit('podium_stamp', { id: 'st1', stampId: 'star', xPercent: 20, yPercent: 20, rotation: 0, authorId: 'p2', authorName: 'Beto' });
      ch.emit('podium_stamp', { id: 'st1', stampId: 'star', xPercent: 20, yPercent: 20, rotation: 0, authorId: 'p2', authorName: 'Beto' });
      ch.emit('podium_stamp', { id: 'st2', stampId: 'text', text: 'LENDÁRIO', xPercent: 40, yPercent: 30, rotation: 5, authorId: 'p2', authorName: 'Beto' });
      ch.emit('podium_stamp', { id: 'st3', stampId: 'flower', xPercent: 60, yPercent: 40, rotation: -5, authorId: 'p2', authorName: 'Beto' });
      ch.emit('podium_stamp', { id: 'st4', stampId: 'cloud', xPercent: 70, yPercent: 50, rotation: 2, authorId: 'p2', authorName: 'Beto' });
    });
    expect(result.current.podiumStamps).toHaveLength(3);
    expect(result.current.podiumStamps[1].text).toBe('LENDÁRIO');

    // 7. player_left, submit_secret_question, request_secret_sync e sync_secret_pool
    act(() => {
      ch.emit('player_left', { id: 'bad' });
      ch.emit('player_left', { id: 'pl1', playerId: 'p2', playerName: 'Beto' });
      ch.emit('submit_secret_question', { id: 'bad' });
      ch.emit('submit_secret_question', { id: 'sq2', text: 'Segunda pergunta secreta?', authorId: 'p2', authorName: 'Beto' });
      ch.emit('request_secret_sync', {});
      ch.emit('sync_secret_pool', { bad: true });
      ch.emit('sync_secret_pool', { count: 2, submittedByIds: 'not-array' });
      ch.emit('sync_secret_pool', { count: 2, submittedByIds: ['p2', 'p2'] });
    });
    expect(onPlayerLeft).toHaveBeenCalledWith(expect.objectContaining({ playerName: 'Beto' }));

    // Troca roundKey limpa contadores efêmeros
    rerender({ enabled: true, roundKey: 'r2', isHost: false });
    const guestCh = state.channels[state.channels.length - 1];
    act(() => {
      guestCh.statusCb?.('SUBSCRIBED');
      guestCh.emit('submit_secret_question', { id: 'ign', text: 'Ignorada por guest', authorId: 'p3', authorName: 'Caio' });
      guestCh.emit('request_secret_sync', {});
    });
    expect(guestCh.send).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'request_secret_sync' })
    );

    unmount();
    expect(state.removeChannel).toHaveBeenCalled();
  });

  it('cobre todos os senders (reação, canto, arremesso, protesto, galho, cartola, carimbo, saída) e throttles', async () => {
    // Testa fallback createEventId sem crypto.randomUUID
    const origCrypto = globalThis.crypto;
    vi.stubGlobal('crypto', {});

    const { result, rerender, unmount } = renderHook(
      ({ playerId, roomCode, isHost }) =>
        useRoomReactions({
          roomCode,
          enabled: true,
          roundKey: 'r1',
          playerId,
          playerName: 'Ana',
          avatarBird: 'corvo',
          isHost,
        }),
      { initialProps: { playerId: '', roomCode: null as string | null, isHost: true } }
    );

    // Guardas sem playerId / roomCode
    await act(async () => {
      await result.current.sendBirdCall();
      await result.current.sendThrow('p2', 'paper');
      await result.current.sendProtestBranch('g1');
      await result.current.sendBranchReaction('g1', 'what');
      await result.current.sendPodiumStamp('star', 50, 50);
      await result.current.sendPlayerLeft();
      expect((await result.current.submitSecretQuestion('Pergunta valida?')).ok).toBe(false);
    });

    // Ativa com Host válido
    rerender({ playerId: 'p1', roomCode: 'ABCD', isHost: true });
    const hostCh = state.channels[state.channels.length - 1];

    // Senders + throttles imediatos + liberação após cooldown
    await act(async () => {
      await result.current.sendReaction('genio');
      await result.current.sendReaction('que'); // throttled
      await result.current.sendBirdCall();
      await result.current.sendBirdCall(); // throttled
      await result.current.sendThrow('p1', 'tomato'); // self ignored
      await result.current.sendThrow('p2', 'flower');
      await result.current.sendThrow('p2', 'paper'); // throttled
      await result.current.sendProtestBranch('g1');
      await result.current.sendProtestBranch('g1'); // throttled
      await result.current.sendBranchReaction('g1', 'genius');
      await result.current.sendBranchReaction('g1', 'laugh'); // throttled
    });
    expect(result.current.isThrottled).toBe(true);
    expect(result.current.isBirdCallThrottled).toBe(true);
    expect(result.current.isThrowThrottled).toBe(true);
    expect(result.current.isProtestThrottled).toBe(true);
    expect(result.current.isBranchReactThrottled).toBe(true);

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(result.current.isProtestThrottled).toBe(false);

    // Cartola Secreta como Host: curta (<5), 1ª ok, 2ª ok, 3ª bloqueada
    await act(async () => {
      expect((await result.current.submitSecretQuestion('Oi')).ok).toBe(false);
      expect((await result.current.submitSecretQuestion('Primeira pergunta do host?')).ok).toBe(true);
    });
    vi.advanceTimersByTime(1100);
    await act(async () => {
      expect((await result.current.submitSecretQuestion('Segunda pergunta do host?')).ok).toBe(true);
    });
    vi.advanceTimersByTime(1100);
    await act(async () => {
      expect((await result.current.submitSecretQuestion('Terceira pergunta do host?')).ok).toBe(false);
    });

    // Host com fila já cheia no sessionStorage mas state zerado -> added: false
    rerender({ playerId: 'p1', roomCode: 'ABCD', isHost: false });
    await act(async () => {
      hostCh.emit('sync_secret_pool', { count: 0, submittedByIds: [] });
    });
    rerender({ playerId: 'p1', roomCode: 'ABCD', isHost: true });
    await act(async () => {
      const res = await result.current.submitSecretQuestion('Quarta bloqueada no storage?');
      expect(res.ok).toBe(false);
    });

    // Cartola Secreta como Convidado (otimista + broadcast)
    rerender({ playerId: 'p9', roomCode: 'ABCD', isHost: false });
    await act(async () => {
      const res = await result.current.submitSecretQuestion('Pergunta do convidado p9?');
      expect(res.ok).toBe(true);
    });

    // sendPodiumStamp (text vazio ignorado, 3 carimbos incluindo palavra + 4º ignorado + clamp)
    await act(async () => {
      await result.current.sendPodiumStamp('text', 50, 50, '   ');
      await result.current.sendPodiumStamp('star', -10, 120);
    });
    vi.advanceTimersByTime(10);
    await act(async () => {
      await result.current.sendPodiumStamp('text', 50, 50, '  GG  DEMAIS  ');
    });
    vi.advanceTimersByTime(10);
    await act(async () => {
      await result.current.sendPodiumStamp('flower', 80, 80);
    });
    vi.advanceTimersByTime(10);
    await act(async () => {
      await result.current.sendPodiumStamp('cloud', 30, 30);
    });
    expect(result.current.podiumStamps).toHaveLength(3);
    expect(result.current.podiumStamps[1].text).toBe('GG DEMAIS');

    // Poleiros Clicáveis: setting, shake, hold, tumble e reset de cooldown
    await act(async () => {
      await result.current.setPerchShakeSetting(true);
      await result.current.sendPerchShake('p2', 'ice');
      await result.current.sendPerchShake('p2', 'ice'); // throttled
    });
    expect(result.current.perchActivity.p2?.shakerIds).toContain('p9');

    await act(async () => {
      await result.current.broadcastPerchHold('p2', 'Beto');
    });
    expect(result.current.recentPerchHold?.targetName).toBe('Beto');

    await act(async () => {
      await result.current.broadcastPerchTumble({
        fallenPlayerId: 'p2',
        fallenName: 'Beto',
        fallenBird: 'pinguim',
        belowPlayerId: 'p3',
        belowName: 'Caio',
        roundNumber: 2,
        newFallenBirds: 2,
        newBelowBirds: 1,
        transferredFromBelow: true,
      });
    });
    expect(result.current.recentPerchTumble?.fallenName).toBe('Beto');
    expect(result.current.lastPerchTumbleRound).toBe(2);

    act(() => {
      result.current.resetPerchCooldown();
    });
    expect(result.current.lastPerchTumbleRound).toBeNull();

    // sendPlayerLeft normal e com erro de broadcast capturado
    const curCh = state.channels[state.channels.length - 1];
    await act(async () => {
      await result.current.sendPlayerLeft();
      curCh.send.mockRejectedValueOnce(new Error('ws closed'));
      await result.current.sendPlayerLeft();
    });

    vi.stubGlobal('crypto', origCrypto);
    unmount();
  });
});
