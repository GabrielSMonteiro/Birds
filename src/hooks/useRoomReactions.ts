import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { BirdId } from '../components/birds/BirdAvatar';

export type ReactionKey = 'que' | 'obvio' | 'traidor' | 'genio' | 'nobando';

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

const THROTTLE_MS = 800;
const FLOAT_DURATION_MS = 2200;

interface UseRoomReactionsParams {
  roomCode: string | null;
  enabled: boolean;
  playerName?: string;
  avatarBird?: BirdId;
}

export function useRoomReactions({
  roomCode,
  enabled,
  playerName = 'Jogador',
  avatarBird = 'pombo',
}: UseRoomReactionsParams) {
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [isThrottled, setIsThrottled] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastSentAtRef = useRef<number>(0);
  const timersRef = useRef<number[]>([]);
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
      .subscribe();

    channelRef.current = channel;

    return () => {
      channelRef.current = null;
      client.removeChannel(channel);
    };
  }, [roomCode, enabled, pushFloating]);

  // Limpa timers no unmount
  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const sendReaction = useCallback(
    async (reactionKey: ReactionKey) => {
      const now = Date.now();
      if (now - lastSentAtRef.current < THROTTLE_MS) return;

      lastSentAtRef.current = now;
      setIsThrottled(true);
      const cooldownTimer = window.setTimeout(() => setIsThrottled(false), THROTTLE_MS);
      timersRef.current.push(cooldownTimer);

      const id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${now}-${Math.random().toString(36).slice(2, 8)}`;

      const payload: BroadcastReactionPayload = {
        id,
        reactionKey,
        playerName,
        avatarBird,
      };

      // Exibe imediatamente localmente
      pushFloating(payload);

      // Envia efêmero via Broadcast para os demais jogadores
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

  return {
    floatingReactions,
    sendReaction,
    isThrottled,
  };
}
