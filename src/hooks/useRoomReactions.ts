import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { BirdId } from '../components/birds/BirdAvatar';
import {
  BIRD_CALL_LABELS,
  playBirdCall,
  playBranchReact,
  playGavelProtest,
  playPerchBrace,
  playPerchShake,
  playPerchTumble,
} from '../utils/sound';
import {
  getRoomPerchShakeEnabled,
  PERCH_SHAKE_WINDOW_MS,
  setRoomPerchShakeEnabled,
  type PerchKind,
} from '../utils/perchRanking';
import {
  getSecretHatQueue,
  MAX_SECRET_QUESTION_LENGTH,
  MAX_SECRET_QUESTIONS_PER_PLAYER,
  pushSecretHatQuestion,
  type SecretHatQuestion,
} from '../utils/secretHat';

export type ReactionKey = 'que' | 'obvio' | 'traidor' | 'genio' | 'nobando';
export type ThrowableItem = 'tomato' | 'paper' | 'flower';
export type BranchReactionKind = 'laugh' | 'what' | 'genius';
export type PodiumStampId = 'flower' | 'star' | 'crown' | 'splat' | 'cloud' | 'text';

export interface PodiumStampDef {
  id: Exclude<PodiumStampId, 'text'>;
  label: string;
  src: string;
}

export const PODIUM_STAMPS: PodiumStampDef[] = [
  { id: 'flower', label: 'Florzinha', src: '/art/flower.webp' },
  { id: 'star', label: 'Estrela', src: '/art/icon-special.webp' },
  { id: 'crown', label: 'Coroa', src: '/art/badge-crown.webp' },
  { id: 'splat', label: 'Tomate', src: '/art/tomato-splat.webp' },
  { id: 'cloud', label: 'Chuva', src: '/art/badge-raincloud.webp' },
];

export const MAX_STAMPS_PER_PLAYER = 3;
export const MAX_PODIUM_STAMP_TEXT_LENGTH = 20;
const MAX_TOTAL_PODIUM_STAMPS = 36;

export interface PodiumStampPayload {
  id: string;
  stampId: PodiumStampId;
  text?: string;
  xPercent: number;
  yPercent: number;
  rotation: number;
  authorId: string;
  authorName: string;
}

export interface PlayerLeftPayload {
  id: string;
  playerId: string;
  playerName: string;
}

export interface ReactionDef {
  key: ReactionKey;
  label: string;
  bgColor: string;
  textColor: string;
  pillClass: string;
}

export const REACTION_LIST: ReactionDef[] = [
  {
    key: 'que',
    label: 'QUÊ?!',
    bgColor: '#FCE6E2',
    textColor: '#B84030',
    pillClass: 'bg-rebel-coral-soft text-rebel-coral border-rebel-coral/65 hover:bg-rebel-coral hover:text-white',
  },
  {
    key: 'obvio',
    label: 'ÓBVIO',
    bgColor: '#E1F3E8',
    textColor: '#236E45',
    pillClass: 'bg-flow-green-soft text-flow-green border-flow-green/65 hover:bg-flow-green hover:text-white',
  },
  {
    key: 'traidor',
    label: 'TRAIDOR',
    bgColor: '#FDF3D1',
    textColor: '#8B6508',
    pillClass: 'bg-nest-soft text-ink border-amber-500/70 hover:bg-nest hover:text-[#262322]',
  },
  {
    key: 'genio',
    label: 'GÊNIO',
    bgColor: '#E6F0FD',
    textColor: '#2D6AB8',
    pillClass: 'bg-surface text-sky border-sky/65 hover:bg-sky hover:text-white',
  },
  {
    key: 'nobando',
    label: 'NO BANDO',
    bgColor: '#F3EEE4',
    textColor: '#3A2F2A',
    pillClass: 'bg-sand text-ink border-sepia/65 hover:bg-nest/30',
  },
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

export interface ProtestBranchPayload {
  id: string;
  groupId: string;
  playerId: string;
  playerName: string;
}

export interface BranchReactionPayload {
  id: string;
  groupId: string;
  playerId: string;
  kind: BranchReactionKind;
}

export interface FloatingBranchSticker {
  id: string;
  groupId: string;
  kind: BranchReactionKind;
  offsetX: number;
}

export interface SecretPoolState {
  count: number;
  submittedByIds: string[];
}

export interface PerchShakePayload {
  id: string;
  targetPlayerId: string;
  shakerPlayerId: string;
  shakerName: string;
  isBrace: boolean;
  perchKind?: PerchKind;
}

export interface PerchTumblePayload {
  id: string;
  fallenPlayerId: string;
  fallenName: string;
  fallenBird: BirdId;
  belowPlayerId: string;
  belowName: string;
  roundNumber: number;
  newFallenBirds: number;
  newBelowBirds: number;
  transferredFromBelow: boolean;
}

export interface PerchHoldPayload {
  id: string;
  targetPlayerId: string;
  targetName: string;
}

export interface PerchActivityState {
  shakerIds: string[];
  shakeEnergy: number;
  braceCount: number;
  lastTick: number;
  lastIsBrace: boolean;
}

const REACTION_THROTTLE_MS = 800;
const BIRD_CALL_THROTTLE_MS = 1100;
const THROW_THROTTLE_MS = 650;
const PROTEST_THROTTLE_MS = 2000;
const BRANCH_REACT_THROTTLE_MS = 700;
const PERCH_SHAKE_THROTTLE_MS = 220;

const FLOAT_DURATION_MS = 2200;
const BIRD_CALL_BUBBLE_MS = 1600;
const PROTEST_DURATION_MS = 2800;
const STICKER_DURATION_MS = 1200;
const PERCH_TUMBLE_BANNER_MS = 4200;
const PERCH_HOLD_BANNER_MS = 2300;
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
  roundKey?: string | null;
  playerId?: string;
  playerName?: string;
  avatarBird?: BirdId;
  isHost?: boolean;
  playersCount?: number;
  onPlayerLeft?: (payload: PlayerLeftPayload) => void;
}

export function useRoomReactions({
  roomCode,
  enabled,
  roundKey = null,
  playerId = '',
  playerName = 'Jogador',
  avatarBird = 'pombo',
  isHost = false,
  playersCount = 0,
  onPlayerLeft,
}: UseRoomReactionsParams) {
  const onPlayerLeftRef = useRef(onPlayerLeft);
  onPlayerLeftRef.current = onPlayerLeft;
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [activeBirdCalls, setActiveBirdCalls] = useState<ActiveBirdCall[]>([]);
  const [incomingThrows, setIncomingThrows] = useState<ThrowItemPayload[]>([]);
  const [activeProtests, setActiveProtests] = useState<Record<string, ProtestBranchPayload>>({});
  const [protestCounts, setProtestCounts] = useState<Record<string, number>>({});
  const protestVotersRef = useRef<Record<string, Set<string>>>({});
  const [branchReactionCounts, setBranchReactionCounts] = useState<
    Record<string, Record<BranchReactionKind, number>>
  >({});
  const [floatingBranchStickers, setFloatingBranchStickers] = useState<FloatingBranchSticker[]>([]);
  const [podiumStamps, setPodiumStamps] = useState<PodiumStampPayload[]>([]);
  const [perchShakeEnabled, setPerchShakeEnabled] = useState<boolean>(() =>
    roomCode ? getRoomPerchShakeEnabled(roomCode) : true
  );
  const [lastPerchTumbleRound, setLastPerchTumbleRound] = useState<number | null>(null);
  const [perchActivity, setPerchActivity] = useState<Record<string, PerchActivityState>>({});
  const [recentPerchTumble, setRecentPerchTumble] = useState<PerchTumblePayload | null>(null);
  const [recentPerchHold, setRecentPerchHold] = useState<PerchHoldPayload | null>(null);
  const [secretPool, setSecretPool] = useState<SecretPoolState>(() => {
    if (isHost && roomCode) {
      const q = getSecretHatQueue(roomCode);
      return { count: q.length, submittedByIds: q.map((item) => item.authorId) };
    }
    return { count: 0, submittedByIds: [] };
  });

  const [isThrottled, setIsThrottled] = useState(false);
  const [isBirdCallThrottled, setIsBirdCallThrottled] = useState(false);
  const [isThrowThrottled, setIsThrowThrottled] = useState(false);
  const [isProtestThrottled, setIsProtestThrottled] = useState(false);
  const [isBranchReactThrottled, setIsBranchReactThrottled] = useState(false);
  const [isPerchShakeThrottled, setIsPerchShakeThrottled] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastReactionAtRef = useRef<number>(0);
  const lastBirdCallAtRef = useRef<number>(0);
  const lastThrowAtRef = useRef<number>(0);
  const lastProtestAtRef = useRef<number>(0);
  const lastBranchReactAtRef = useRef<number>(0);
  const lastPerchShakeAtRef = useRef<number>(0);
  const timersRef = useRef<number[]>([]);
  const birdCallTimersRef = useRef<Map<string, number>>(new Map());
  const protestTimersRef = useRef<Map<string, number>>(new Map());
  const perchTimersRef = useRef<Map<string, number>>(new Map());
  const perchEventsRef = useRef<
    Record<string, { shakerPlayerId: string; isBrace: boolean; at: number }[]>
  >({});
  const perchShakeEnabledRef = useRef<boolean>(perchShakeEnabled);
  perchShakeEnabledRef.current = perchShakeEnabled;
  const lastPerchTumbleRoundRef = useRef<number | null>(lastPerchTumbleRound);
  lastPerchTumbleRoundRef.current = lastPerchTumbleRound;
  const seenIdsRef = useRef<Set<string>>(new Set());

  // Zera contadores efêmeros de galhos, poleiros e carimbos ao trocar de rodada/partida
  useEffect(() => {
    setActiveProtests({});
    setProtestCounts({});
    protestVotersRef.current = {};
    setBranchReactionCounts({});
    setFloatingBranchStickers([]);
    setPodiumStamps([]);
    perchEventsRef.current = {};
    setPerchActivity({});
  }, [roundKey]);

  // Sincroniza preferência inicial do Host ao abrir/mudar sala
  useEffect(() => {
    if (isHost && roomCode) {
      setPerchShakeEnabled(getRoomPerchShakeEnabled(roomCode));
    }
  }, [isHost, roomCode]);

  const broadcastSecretSync = useCallback(
    async (queue: SecretHatQuestion[]) => {
      const state: SecretPoolState = {
        count: queue.length,
        submittedByIds: queue.map((q) => q.authorId),
      };
      setSecretPool(state);
      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'sync_secret_pool',
          payload: state,
        });
      }
    },
    []
  );

  // Sincroniza contador da Cartola Secreta quando o Host carrega ou quando entra um novo jogador no Lobby
  useEffect(() => {
    if (!isHost || !roomCode || !enabled) return;
    const queue = getSecretHatQueue(roomCode);
    setSecretPool({
      count: queue.length,
      submittedByIds: queue.map((q) => q.authorId),
    });
    const tid = window.setTimeout(() => {
      broadcastSecretSync(getSecretHatQueue(roomCode));
    }, 450);
    return () => window.clearTimeout(tid);
  }, [isHost, roomCode, enabled, playersCount, broadcastSecretSync]);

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

  const triggerProtestBranch = useCallback((payload: ProtestBranchPayload) => {
    if (seenIdsRef.current.has(payload.id)) return;
    seenIdsRef.current.add(payload.id);

    playGavelProtest();

    setActiveProtests((prev) => ({
      ...prev,
      [payload.groupId]: payload,
    }));

    // Tribunal do Bando: contabiliza jogadores distintos que protestaram neste galho
    const voters = protestVotersRef.current[payload.groupId] ?? new Set<string>();
    const prevSize = voters.size;
    voters.add(payload.playerId);
    protestVotersRef.current[payload.groupId] = voters;
    if (voters.size !== prevSize) {
      setProtestCounts((prev) => ({
        ...prev,
        [payload.groupId]: voters.size,
      }));
    }

    const prevTimer = protestTimersRef.current.get(payload.groupId);
    if (prevTimer !== undefined) {
      window.clearTimeout(prevTimer);
    }

    const timerId = window.setTimeout(() => {
      setActiveProtests((prev) => {
        if (prev[payload.groupId]?.id !== payload.id) return prev;
        const next = { ...prev };
        delete next[payload.groupId];
        return next;
      });
      seenIdsRef.current.delete(payload.id);
      protestTimersRef.current.delete(payload.groupId);
    }, PROTEST_DURATION_MS);

    protestTimersRef.current.set(payload.groupId, timerId);
    timersRef.current.push(timerId);
  }, []);

  const triggerBranchReaction = useCallback((payload: BranchReactionPayload) => {
    if (seenIdsRef.current.has(payload.id)) return;
    seenIdsRef.current.add(payload.id);

    playBranchReact();

    setBranchReactionCounts((prev) => {
      const curr = prev[payload.groupId] ?? { laugh: 0, what: 0, genius: 0 };
      return {
        ...prev,
        [payload.groupId]: {
          ...curr,
          [payload.kind]: (curr[payload.kind] ?? 0) + 1,
        },
      };
    });

    const sticker: FloatingBranchSticker = {
      id: payload.id,
      groupId: payload.groupId,
      kind: payload.kind,
      offsetX: Math.round((Math.random() - 0.5) * 34),
    };

    setFloatingBranchStickers((prev) => [...prev.slice(-18), sticker]);

    const timerId = window.setTimeout(() => {
      setFloatingBranchStickers((prev) => prev.filter((s) => s.id !== payload.id));
      seenIdsRef.current.delete(payload.id);
    }, STICKER_DURATION_MS);

    timersRef.current.push(timerId);
  }, []);

  const triggerPodiumStamp = useCallback((payload: PodiumStampPayload) => {
    if (seenIdsRef.current.has(payload.id)) return;
    seenIdsRef.current.add(payload.id);

    setPodiumStamps((prev) => {
      if (prev.some((s) => s.id === payload.id)) return prev;
      const authorCount = prev.filter((s) => s.authorId === payload.authorId).length;
      if (authorCount >= MAX_STAMPS_PER_PLAYER) return prev;
      return [...prev.slice(-(MAX_TOTAL_PODIUM_STAMPS - 1)), payload];
    });
  }, []);

  const broadcastPerchSettings = useCallback(
    async (nextEnabled: boolean, nextLastRound: number | null) => {
      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'sync_perch_settings',
          payload: {
            enabled: nextEnabled,
            lastTumbleRound: nextLastRound,
          },
        });
      }
    },
    []
  );

  const recomputePerchTarget = useCallback((targetPlayerId: string, lastIsBrace: boolean) => {
    const now = Date.now();
    const fresh = (perchEventsRef.current[targetPlayerId] ?? []).filter(
      (ev) => now - ev.at <= PERCH_SHAKE_WINDOW_MS
    );
    perchEventsRef.current[targetPlayerId] = fresh;

    if (fresh.length === 0) {
      setPerchActivity((prev) => {
        if (!(targetPlayerId in prev)) return prev;
        const next = { ...prev };
        delete next[targetPlayerId];
        return next;
      });
      return;
    }

    const shakerSet = new Set<string>();
    let shakeEnergy = 0;
    let braceCount = 0;
    for (const ev of fresh) {
      if (ev.isBrace) {
        braceCount += 1;
      } else {
        shakerSet.add(ev.shakerPlayerId);
        shakeEnergy += 1;
      }
    }

    setPerchActivity((prev) => ({
      ...prev,
      [targetPlayerId]: {
        shakerIds: Array.from(shakerSet),
        shakeEnergy,
        braceCount,
        lastTick: now,
        lastIsBrace,
      },
    }));
  }, []);

  const triggerPerchShake = useCallback(
    (payload: PerchShakePayload) => {
      if (seenIdsRef.current.has(payload.id)) return;
      seenIdsRef.current.add(payload.id);

      if (payload.isBrace) {
        playPerchBrace();
      } else {
        playPerchShake(payload.perchKind ?? 'branch');
      }

      const now = Date.now();
      const prevList = (perchEventsRef.current[payload.targetPlayerId] ?? []).filter(
        (ev) => now - ev.at <= PERCH_SHAKE_WINDOW_MS
      );
      perchEventsRef.current[payload.targetPlayerId] = [
        ...prevList.slice(-36),
        { shakerPlayerId: payload.shakerPlayerId, isBrace: payload.isBrace, at: now },
      ];
      recomputePerchTarget(payload.targetPlayerId, payload.isBrace);

      const prevTimer = perchTimersRef.current.get(payload.targetPlayerId);
      if (prevTimer !== undefined) {
        window.clearTimeout(prevTimer);
      }
      const cleanupTimer = window.setTimeout(() => {
        recomputePerchTarget(payload.targetPlayerId, false);
        seenIdsRef.current.delete(payload.id);
      }, PERCH_SHAKE_WINDOW_MS + 60);

      perchTimersRef.current.set(payload.targetPlayerId, cleanupTimer);
      timersRef.current.push(cleanupTimer);
    },
    [recomputePerchTarget]
  );

  const triggerPerchTumble = useCallback((payload: PerchTumblePayload) => {
    if (seenIdsRef.current.has(payload.id)) return;
    seenIdsRef.current.add(payload.id);

    playPerchTumble();
    perchEventsRef.current = {};
    setPerchActivity({});
    setLastPerchTumbleRound(payload.roundNumber);
    setRecentPerchHold(null);
    setRecentPerchTumble(payload);

    const timerId = window.setTimeout(() => {
      setRecentPerchTumble((curr) => (curr?.id === payload.id ? null : curr));
      seenIdsRef.current.delete(payload.id);
    }, PERCH_TUMBLE_BANNER_MS);
    timersRef.current.push(timerId);
  }, []);

  const triggerPerchHold = useCallback((payload: PerchHoldPayload) => {
    if (seenIdsRef.current.has(payload.id)) return;
    seenIdsRef.current.add(payload.id);

    playPerchBrace();
    perchEventsRef.current[payload.targetPlayerId] = [];
    setPerchActivity((prev) => {
      if (!(payload.targetPlayerId in prev)) return prev;
      const next = { ...prev };
      delete next[payload.targetPlayerId];
      return next;
    });
    setRecentPerchHold(payload);

    const timerId = window.setTimeout(() => {
      setRecentPerchHold((curr) => (curr?.id === payload.id ? null : curr));
      seenIdsRef.current.delete(payload.id);
    }, PERCH_HOLD_BANNER_MS);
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
      .on('broadcast', { event: 'protest_branch' }, ({ payload }) => {
        if (!payload || !payload.id || !payload.groupId || !payload.playerId) return;
        triggerProtestBranch(payload as ProtestBranchPayload);
      })
      .on('broadcast', { event: 'branch_reaction' }, ({ payload }) => {
        if (!payload || !payload.id || !payload.groupId || !payload.kind) return;
        triggerBranchReaction(payload as BranchReactionPayload);
      })
      .on('broadcast', { event: 'podium_stamp' }, ({ payload }) => {
        if (
          !payload ||
          !payload.id ||
          !payload.stampId ||
          typeof payload.xPercent !== 'number' ||
          typeof payload.yPercent !== 'number'
        ) {
          return;
        }
        if (
          payload.stampId === 'text' &&
          (typeof payload.text !== 'string' || payload.text.trim().length === 0)
        ) {
          return;
        }
        triggerPodiumStamp(payload as PodiumStampPayload);
      })
      .on('broadcast', { event: 'player_left' }, ({ payload }) => {
        if (!payload || !payload.playerId || !payload.playerName) return;
        onPlayerLeftRef.current?.(payload as PlayerLeftPayload);
      })
      .on('broadcast', { event: 'submit_secret_question' }, ({ payload }) => {
        if (!isHost || !roomCode) return;
        if (!payload || !payload.id || !payload.text || !payload.authorId) return;
        const { queue } = pushSecretHatQuestion(roomCode, payload as SecretHatQuestion);
        broadcastSecretSync(queue);
      })
      .on('broadcast', { event: 'request_secret_sync' }, () => {
        if (!isHost || !roomCode) return;
        broadcastSecretSync(getSecretHatQueue(roomCode));
        broadcastPerchSettings(perchShakeEnabledRef.current, lastPerchTumbleRoundRef.current);
      })
      .on('broadcast', { event: 'perch_shake' }, ({ payload }) => {
        if (!payload || !payload.id || !payload.targetPlayerId || !payload.shakerPlayerId) return;
        triggerPerchShake(payload as PerchShakePayload);
      })
      .on('broadcast', { event: 'perch_tumble' }, ({ payload }) => {
        if (!payload || !payload.id || !payload.fallenPlayerId || !payload.belowPlayerId) return;
        triggerPerchTumble(payload as PerchTumblePayload);
      })
      .on('broadcast', { event: 'perch_hold' }, ({ payload }) => {
        if (!payload || !payload.id || !payload.targetPlayerId) return;
        triggerPerchHold(payload as PerchHoldPayload);
      })
      .on('broadcast', { event: 'sync_perch_settings' }, ({ payload }) => {
        if (!payload || typeof payload.enabled !== 'boolean') return;
        setPerchShakeEnabled(payload.enabled);
        if (typeof payload.lastTumbleRound === 'number' || payload.lastTumbleRound === null) {
          setLastPerchTumbleRound(payload.lastTumbleRound);
        }
      })
      .on('broadcast', { event: 'sync_secret_pool' }, ({ payload }) => {
        if (!payload || typeof payload.count !== 'number') return;
        setSecretPool({
          count: payload.count,
          submittedByIds: Array.isArray(payload.submittedByIds) ? payload.submittedByIds : [],
        });
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && !isHost) {
          channel.send({
            type: 'broadcast',
            event: 'request_secret_sync',
            payload: {},
          });
        }
      });

    channelRef.current = channel;

    return () => {
      channelRef.current = null;
      client.removeChannel(channel);
    };
  }, [
    roomCode,
    enabled,
    isHost,
    pushFloating,
    triggerBirdCall,
    triggerThrowItem,
    triggerProtestBranch,
    triggerBranchReaction,
    triggerPodiumStamp,
    broadcastSecretSync,
    broadcastPerchSettings,
    triggerPerchShake,
    triggerPerchTumble,
    triggerPerchHold,
  ]);

  // Limpa timers no unmount
  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
      birdCallTimersRef.current.forEach((id) => window.clearTimeout(id));
      birdCallTimersRef.current.clear();
      protestTimersRef.current.forEach((id) => window.clearTimeout(id));
      protestTimersRef.current.clear();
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

  const sendProtestBranch = useCallback(
    async (groupId: string) => {
      if (!playerId || !groupId) return;
      const now = Date.now();
      if (now - lastProtestAtRef.current < PROTEST_THROTTLE_MS) return;

      lastProtestAtRef.current = now;
      setIsProtestThrottled(true);
      const cooldownTimer = window.setTimeout(
        () => setIsProtestThrottled(false),
        PROTEST_THROTTLE_MS
      );
      timersRef.current.push(cooldownTimer);

      const payload: ProtestBranchPayload = {
        id: createEventId(),
        groupId,
        playerId,
        playerName,
      };

      triggerProtestBranch(payload);

      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'protest_branch',
          payload,
        });
      }
    },
    [playerId, playerName, triggerProtestBranch]
  );

  const sendBranchReaction = useCallback(
    async (groupId: string, kind: BranchReactionKind) => {
      if (!playerId || !groupId) return;
      const now = Date.now();
      if (now - lastBranchReactAtRef.current < BRANCH_REACT_THROTTLE_MS) return;

      lastBranchReactAtRef.current = now;
      setIsBranchReactThrottled(true);
      const cooldownTimer = window.setTimeout(
        () => setIsBranchReactThrottled(false),
        BRANCH_REACT_THROTTLE_MS
      );
      timersRef.current.push(cooldownTimer);

      const payload: BranchReactionPayload = {
        id: createEventId(),
        groupId,
        playerId,
        kind,
      };

      triggerBranchReaction(payload);

      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'branch_reaction',
          payload,
        });
      }
    },
    [playerId, triggerBranchReaction]
  );

  const submitSecretQuestion = useCallback(
    async (rawText: string): Promise<{ ok: boolean; error?: string }> => {
      if (!playerId || !roomCode) {
        return { ok: false, error: 'Sala indisponível.' };
      }
      const clean = rawText
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_SECRET_QUESTION_LENGTH);
      if (clean.length < 5) {
        return { ok: false, error: 'Escreva uma pergunta com pelo menos 5 letras.' };
      }

      const mySentCount = secretPool.submittedByIds.filter((id) => id === playerId).length;
      if (mySentCount >= MAX_SECRET_QUESTIONS_PER_PLAYER) {
        return {
          ok: false,
          error: `Você já enviou o limite de ${MAX_SECRET_QUESTIONS_PER_PLAYER} perguntas secretas.`,
        };
      }

      const payload: SecretHatQuestion = {
        id: `secret_${createEventId().slice(0, 10)}`,
        text: clean,
        authorId: playerId,
        authorName: playerName,
      };

      if (isHost) {
        const { queue, added } = pushSecretHatQuestion(roomCode, payload);
        if (!added) {
          return { ok: false, error: 'Limite de perguntas atingido.' };
        }
        await broadcastSecretSync(queue);
        return { ok: true };
      }

      // Convidado: atualiza otimisticamente e envia para o Host via Broadcast
      setSecretPool((prev) => ({
        count: prev.count + 1,
        submittedByIds: [...prev.submittedByIds, playerId],
      }));

      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'submit_secret_question',
          payload,
        });
      }
      return { ok: true };
    },
    [playerId, playerName, roomCode, isHost, secretPool.submittedByIds, broadcastSecretSync]
  );

  const sendPodiumStamp = useCallback(
    async (
      stampId: PodiumStampId,
      xPercent: number,
      yPercent: number,
      rawText?: string
    ) => {
      if (!playerId) return;
      const myCount = podiumStamps.filter((s) => s.authorId === playerId).length;
      if (myCount >= MAX_STAMPS_PER_PLAYER) return;

      const cleanText =
        stampId === 'text'
          ? (rawText ?? '')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, MAX_PODIUM_STAMP_TEXT_LENGTH)
          : undefined;

      if (stampId === 'text' && !cleanText) return;

      const clampedX = Math.max(8, Math.min(92, Math.round(xPercent * 10) / 10));
      const clampedY = Math.max(10, Math.min(90, Math.round(yPercent * 10) / 10));
      const maxSpread = stampId === 'text' ? 16 : 28;
      const rotation = Math.round((Math.random() - 0.5) * maxSpread);

      const payload: PodiumStampPayload = {
        id: createEventId(),
        stampId,
        ...(cleanText ? { text: cleanText } : {}),
        xPercent: clampedX,
        yPercent: clampedY,
        rotation,
        authorId: playerId,
        authorName: playerName,
      };

      triggerPodiumStamp(payload);

      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'podium_stamp',
          payload,
        });
      }
    },
    [playerId, playerName, podiumStamps, triggerPodiumStamp]
  );

  const sendPerchShake = useCallback(
    async (targetPlayerId: string, perchKind?: PerchKind) => {
      if (!playerId || !targetPlayerId || !perchShakeEnabledRef.current) return;
      const now = Date.now();
      if (now - lastPerchShakeAtRef.current < PERCH_SHAKE_THROTTLE_MS) return;

      lastPerchShakeAtRef.current = now;
      setIsPerchShakeThrottled(true);
      const cooldownTimer = window.setTimeout(
        () => setIsPerchShakeThrottled(false),
        PERCH_SHAKE_THROTTLE_MS
      );
      timersRef.current.push(cooldownTimer);

      const payload: PerchShakePayload = {
        id: createEventId(),
        targetPlayerId,
        shakerPlayerId: playerId,
        shakerName: playerName,
        isBrace: targetPlayerId === playerId,
        perchKind,
      };

      triggerPerchShake(payload);

      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'perch_shake',
          payload,
        });
      }
    },
    [playerId, playerName, triggerPerchShake]
  );

  const setPerchShakeSetting = useCallback(
    async (nextEnabled: boolean) => {
      setPerchShakeEnabled(nextEnabled);
      if (roomCode) {
        setRoomPerchShakeEnabled(roomCode, nextEnabled);
      }
      await broadcastPerchSettings(nextEnabled, lastPerchTumbleRoundRef.current);
    },
    [roomCode, broadcastPerchSettings]
  );

  const broadcastPerchTumble = useCallback(
    async (data: Omit<PerchTumblePayload, 'id'>) => {
      const payload: PerchTumblePayload = {
        ...data,
        id: createEventId(),
      };
      triggerPerchTumble(payload);
      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'perch_tumble',
          payload,
        });
      }
    },
    [triggerPerchTumble]
  );

  const broadcastPerchHold = useCallback(
    async (targetPlayerId: string, targetName: string) => {
      const payload: PerchHoldPayload = {
        id: createEventId(),
        targetPlayerId,
        targetName,
      };
      triggerPerchHold(payload);
      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'perch_hold',
          payload,
        });
      }
    },
    [triggerPerchHold]
  );

  const resetPerchCooldown = useCallback(() => {
    setLastPerchTumbleRound(null);
    perchEventsRef.current = {};
    setPerchActivity({});
    setRecentPerchTumble(null);
    setRecentPerchHold(null);
    if (isHost) {
      void broadcastPerchSettings(perchShakeEnabledRef.current, null);
    }
  }, [isHost, broadcastPerchSettings]);

  const sendPlayerLeft = useCallback(async () => {
    if (!playerId || !channelRef.current) return;
    const payload: PlayerLeftPayload = {
      id: createEventId(),
      playerId,
      playerName,
    };
    try {
      await channelRef.current.send({
        type: 'broadcast',
        event: 'player_left',
        payload,
      });
    } catch {
      // ignora erro de broadcast para nunca bloquear a saída
    }
  }, [playerId, playerName]);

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
    activeProtests,
    protestCounts,
    sendProtestBranch,
    isProtestThrottled,
    branchReactionCounts,
    floatingBranchStickers,
    sendBranchReaction,
    isBranchReactThrottled,
    podiumStamps,
    sendPodiumStamp,
    sendPlayerLeft,
    secretPool,
    submitSecretQuestion,
    perchShakeEnabled,
    setPerchShakeSetting,
    lastPerchTumbleRound,
    perchActivity,
    recentPerchTumble,
    recentPerchHold,
    isPerchShakeThrottled,
    sendPerchShake,
    broadcastPerchTumble,
    broadcastPerchHold,
    resetPerchCooldown,
  };
}
