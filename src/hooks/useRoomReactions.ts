import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { BirdId } from '../components/birds/BirdAvatar';
import { BIRD_CALL_LABELS, playBirdCall } from '../utils/sound';

export type ReactionKey = 'que' | 'obvio' | 'traidor' | 'genio' | 'nobando';
export type ThrowableItem = 'tomato' | 'paper' | 'flower';

export interface ReactionDef {
  key: ReactionKey;
  label: string;
  bgColor: string;
  textColor: string;
}

export const REACTION_LIST: ReactionDef[] = [
  { key: 'que', label: 'QUÊ?!', bgColor: '#E05A47', textColor: '#FFFFFF' },
  { key: 'obvio', label: 'ÓBVIO', bgColor: '#2E8B57', textColor: '#FFFFFF' },
  { key: 'traidor', label: 'TRAIDOR', bgColor: '#EAB308', textColor: '#262322' },
  { key: 'genio', label: 'GÊNIO', bgColor: '#4A8FE7', textColor: '#FFFFFF' },
  { key: 'nobando', label: 'NO BANDO', bgColor: '#262322', textColor: '#FFFDF8' },
];

export interface BroadcastReactionPayload {
  id: string;
  reactionKey: ReactionKey;
  playerName: string;
  avatarBird: BirdId;
}

export interface FloatingReaction extends BroadcastReactionPayload {
  leftPercent: number;
  tiltDeg: number;
}

export interface BirdCallPayload {
  id: string;
  playerId: string;
  birdId: BirdId;
}

export interface ActiveBirdCall extends BirdCallPayload {
  label: string;
  createdAt: number;
}

export interface ThrowItemPayload {
  id: string;
  fromPlayerId: string;
  toPlayerId: string;
  item: ThrowableItem;
}

const REACTION_THROTTLE_MS = 800;
const BIRD_CALL_THROTTLE_MS = 1100;
const THROW_THROTTLE_MS = 650;
const FLOAT_DURATION_MS = 2200;
const BIRD_CALL_BUBBLE_MS = 1600;
const MAX_SIMULTANEOUS_THROWS = 12;

function createEventId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

interface UseRoomReactionsParams {
  roomCode: string | null;
  enabled: boolean;
  playerId?: string;
  playerName?: string;
  avatarBird?: BirdId;
}

export function useRoomReactions({
  roomCode,
  enabled,
  playerId = '',
  playerName = 'Jogador',
  avatarBird = 'pombo',
}: UseRoomReactionsParams) {
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [activeBirdCalls, setActiveBirdCalls] = useState<ActiveBirdCall[]>([]);
  const [incomingThrows, setIncomingThrows] = useState<ThrowItemPayload[]>([]);

  const [isThrottled, setIsThrottled] = useState(false);
  const [isBirdCallThrottled, setIsBirdCallThrottled] = useState(false);
  const [isThrowThrottled, setIsThrowThrottled] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastReactionAtRef = useRef<number>(0);
  const lastBirdCallAtRef = useRef<number>(0);
  const lastThrowAtRef = useRef<number>(0);
  const timersRef = useRef<number[]>([]);
  const birdCallTimersRef = useRef<Map<string, number>>(new Map());
  const seenIdsRef = useRef<Set<string>>(new Set());

  const pushFloating = useCallback((payload: BroadcastReactionPayload) => {
    if (seenIdsRef.current.has(payload.id)) return;
    seenIdsRef.current.add(payload.id);

    const item: FloatingReaction = {
      ...payload,
      leftPercent: 12 + Math.floor(Math.random() * 68),
      tiltDeg: (Math.random() - 0.5) * 8,
    };

    setFloatingReactions((prev) => [...prev.slice(-14), item]);

    const timerId = window.setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== payload.id));
      seenIdsRef.current.delete(payload.id);
    }, FLOAT_DURATION_MS);

    timersRef.current.push(timerId);
  }, []);

  const triggerBirdCall = useCallback((payload: BirdCallPayload) => {
    if (seenIdsRef.current.has(payload.id)) return;
    seenIdsRef.current.add(payload.id);

    playBirdCall(payload.birdId);

    const call: ActiveBirdCall = {
      ...payload,
      label: BIRD_CALL_LABELS[payload.birdId] ?? 'Piu-piu!',
      createdAt: Date.now(),
    };

    setActiveBirdCalls((prev) => [
      ...prev.filter((c) => c.playerId !== payload.playerId),
      call,
    ]);

    const prevTimer = birdCallTimersRef.current.get(payload.playerId);
    if (prevTimer !== undefined) {
      window.clearTimeout(prevTimer);
    }

    const timerId = window.setTimeout(() => {
      setActiveBirdCalls((prev) => prev.filter((c) => c.id !== payload.id));
      seenIdsRef.current.delete(payload.id);
      birdCallTimersRef.current.delete(payload.playerId);
    }, BIRD_CALL_BUBBLE_MS);

    birdCallTimersRef.current.set(payload.playerId, timerId);
    timersRef.current.push(timerId);
  }, []);

  const triggerThrowItem = useCallback((payload: ThrowItemPayload) => {
    if (seenIdsRef.current.has(payload.id)) return;
    seenIdsRef.current.add(payload.id);

    setIncomingThrows((prev) => [...prev.slice(-(MAX_SIMULTANEOUS_THROWS - 1)), payload]);

    const cleanupId = window.setTimeout(() => {
      setIncomingThrows((prev) => prev.filter((t) => t.id !== payload.id));
      seenIdsRef.current.delete(payload.id);
    }, 900);

    timersRef.current.push(cleanupId);
  }, []);

  useEffect(() => {
    if (!supabase || !roomCode || !enabled) {
      channelRef.current = null;
      return;
    }

    const client = supabase;
    const channel = client.channel(`room-reactions:${roomCode}`, {
      config: {
        broadcast: { self: false },
      },
    });

    channel
      .on('broadcast', { event: 'reaction' }, ({ payload }) => {
        if (!payload || !payload.id || !payload.reactionKey) return;
        pushFloating(payload as BroadcastReactionPayload);
      })
      .on('broadcast', { event: 'bird_call' }, ({ payload }) => {
        if (!payload || !payload.id || !payload.playerId || !payload.birdId) return;
        triggerBirdCall(payload as BirdCallPayload);
      })
      .on('broadcast', { event: 'throw_item' }, ({ payload }) => {
        if (
          !payload ||
          !payload.id ||
          !payload.fromPlayerId ||
          !payload.toPlayerId ||
          !payload.item
        ) {
          return;
        }
        triggerThrowItem(payload as ThrowItemPayload);
      })
      .subscribe();

    channelRef.current = channel;

    return () => {
      channelRef.current = null;
      client.removeChannel(channel);
    };
  }, [roomCode, enabled, pushFloating, triggerBirdCall, triggerThrowItem]);

  // Limpa timers no unmount
  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
      birdCallTimersRef.current.forEach((id) => window.clearTimeout(id));
      birdCallTimersRef.current.clear();
    };
  }, []);

  const sendReaction = useCallback(
    async (reactionKey: ReactionKey) => {
      const now = Date.now();
      if (now - lastReactionAtRef.current < REACTION_THROTTLE_MS) return;

      lastReactionAtRef.current = now;
      setIsThrottled(true);
      const cooldownTimer = window.setTimeout(() => setIsThrottled(false), REACTION_THROTTLE_MS);
      timersRef.current.push(cooldownTimer);

      const payload: BroadcastReactionPayload = {
        id: createEventId(),
        reactionKey,
        playerName,
        avatarBird,
      };

      pushFloating(payload);

      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'reaction',
          payload,
        });
      }
    },
    [playerName, avatarBird, pushFloating]
  );

  const sendBirdCall = useCallback(async () => {
    if (!playerId) return;
    const now = Date.now();
    if (now - lastBirdCallAtRef.current < BIRD_CALL_THROTTLE_MS) return;

    lastBirdCallAtRef.current = now;
    setIsBirdCallThrottled(true);
    const cooldownTimer = window.setTimeout(
      () => setIsBirdCallThrottled(false),
      BIRD_CALL_THROTTLE_MS
    );
    timersRef.current.push(cooldownTimer);

    const payload: BirdCallPayload = {
      id: createEventId(),
      playerId,
      birdId: avatarBird,
    };

    triggerBirdCall(payload);

    if (channelRef.current) {
      await channelRef.current.send({
        type: 'broadcast',
        event: 'bird_call',
        payload,
      });
    }
  }, [playerId, avatarBird, triggerBirdCall]);

  const sendThrow = useCallback(
    async (toPlayerId: string, item: ThrowableItem) => {
      if (!playerId || !toPlayerId || toPlayerId === playerId) return;
      const now = Date.now();
      if (now - lastThrowAtRef.current < THROW_THROTTLE_MS) return;

      lastThrowAtRef.current = now;
      setIsThrowThrottled(true);
      const cooldownTimer = window.setTimeout(
        () => setIsThrowThrottled(false),
        THROW_THROTTLE_MS
      );
      timersRef.current.push(cooldownTimer);

      const payload: ThrowItemPayload = {
        id: createEventId(),
        fromPlayerId: playerId,
        toPlayerId,
        item,
      };

      triggerThrowItem(payload);

      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'throw_item',
          payload,
        });
      }
    },
    [playerId, triggerThrowItem]
  );

  return {
    floatingReactions,
    sendReaction,
    isThrottled,
    activeBirdCalls,
    sendBirdCall,
    isBirdCallThrottled,
    incomingThrows,
    sendThrow,
    isThrowThrottled,
  };
}
