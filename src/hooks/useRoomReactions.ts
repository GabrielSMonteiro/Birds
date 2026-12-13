import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { BirdId } from '../components/birds/BirdAvatar';
import {
  BIRD_CALL_LABELS,
  playBirdCall,
  playBranchReact,
  playChoirFanfare,
  playCleanseSparkle,
  playGavelProtest,
  playPerchBrace,
  playPerchShake,
  playPerchTumble,
  playSeagullSquawk,
} from '../utils/sound';
import {
  CHOIR_COOLDOWN_MS,
  CHOIR_WINDOW_MS,
  FLOWER_CLEANSE_REDUCTION,
  getRoomImpostorModeEnabled,
  MAX_IMPOSTOR_ACCUSATION_LENGTH,
  SEAGULL_DURATION_MS,
  setRoomImpostorModeEnabled,
  shouldTriggerChoir,
  TOMATO_SPLAT_THRESHOLD,
  type ImpostorVerdictSummary,
  type ImpostorVoteEntry,
  type MatchPearl,
  type ShameAccessory,
} from '../utils/chaosEngine';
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
import {
  sanitizeBirdCallPayload,
  sanitizeBranchReactionPayload,
  sanitizeId,
  sanitizeImpostorRound,
  sanitizeImpostorVerdict,
  sanitizeImpostorVote,
  sanitizeLeaderPrank,
  sanitizeMatchPearl,
  sanitizePerchHold,
  sanitizePerchShake,
  sanitizePerchTumble,
  sanitizePlayerLeftPayload,
  sanitizePodiumStampPayload,
  sanitizeProtestBranchPayload,
  sanitizeReactionPayload,
  sanitizeSeagullEvent,
  sanitizeSeagullOutcome,
  sanitizeSecretHatQuestion,
  sanitizeShameAccessories,
  sanitizeThrowItemPayload,
} from '../utils/broadcastSanitizer';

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

export interface ChoirBurstPayload {
  id: string;
  singerCount: number;
}

export interface SeagullEventState {
  id: string;
  leaderId: string;
  leaderName: string;
  clicks: number;
  clicksNeeded: number;
  durationMs: number;
}

export interface SeagullOutcomePayload {
  id: string;
  seagullId: string;
  scaredOff: boolean;
  leaderId: string;
  leaderName: string;
  newLeaderBirds?: number;
}

export interface LeaderPrankPayload {
  id: string;
  fromName: string;
  targetPlayerId: string;
  forRoundNumber: number;
}

export interface ImpostorRoundPayload {
  roundNumber: number;
  impostorPlayerId: string;
  impostorName: string;
  impostorQuestionText: string;
  majorityQuestionText: string;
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
  const [tomatoSplatteredIds, setTomatoSplatteredIds] = useState<Record<string, boolean>>({});
  const [flowerCleansedIds, setFlowerCleansedIds] = useState<Record<string, boolean>>({});
  const [shameAccessories, setShameAccessories] = useState<Record<string, ShameAccessory>>({});
  const [matchPearl, setMatchPearl] = useState<MatchPearl | null>(null);
  const [choirBurst, setChoirBurst] = useState<ChoirBurstPayload | null>(null);
  const [seagullEvent, setSeagullEvent] = useState<SeagullEventState | null>(null);
  const [seagullOutcome, setSeagullOutcome] = useState<SeagullOutcomePayload | null>(null);
  const [activeLeaderPrank, setActiveLeaderPrank] = useState<LeaderPrankPayload | null>(null);
  const [prankUsedByMe, setPrankUsedByMe] = useState(false);
  const [disguisedRoundNumber, setDisguisedRoundNumber] = useState<number | null>(null);
  const [impostorModeEnabled, setImpostorModeEnabled] = useState<boolean>(() =>
    roomCode ? getRoomImpostorModeEnabled(roomCode) : false
  );
  const [activeImpostorRound, setActiveImpostorRound] = useState<ImpostorRoundPayload | null>(null);
  const [impostorVotes, setImpostorVotes] = useState<Record<string, ImpostorVoteEntry>>({});
  const [impostorVerdict, setImpostorVerdict] = useState<ImpostorVerdictSummary | null>(null);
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
  const timersRef = useRef<Set<number>>(new Set());
  const birdCallTimersRef = useRef<Map<string, number>>(new Map());
  const protestTimersRef = useRef<Map<string, number>>(new Map());
  const perchTimersRef = useRef<Map<string, number>>(new Map());

  const scheduleTimer = useCallback((fn: () => void, delayMs: number): number => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, delayMs);
    timersRef.current.add(id);
    return id;
  }, []);

  const cancelTimer = useCallback((id: number | undefined): void => {
    if (id === undefined) return;
    window.clearTimeout(id);
    timersRef.current.delete(id);
  }, []);
  const perchEventsRef = useRef<
    Record<string, { shakerPlayerId: string; isBrace: boolean; at: number }[]>
  >({});
  const perchShakeEnabledRef = useRef<boolean>(perchShakeEnabled);
  perchShakeEnabledRef.current = perchShakeEnabled;
  const lastPerchTumbleRoundRef = useRef<number | null>(lastPerchTumbleRound);
  lastPerchTumbleRoundRef.current = lastPerchTumbleRound;
  const playersCountRef = useRef<number>(playersCount);
  playersCountRef.current = playersCount;
  const tomatoHitsRef = useRef<Record<string, number>>({});
  const tomatoSplatteredRef = useRef<Record<string, boolean>>({});
  const choirCallsRef = useRef<{ playerId: string; at: number }[]>([]);
  const lastChoirAtRef = useRef<number>(0);
  const impostorModeEnabledRef = useRef<boolean>(impostorModeEnabled);
  impostorModeEnabledRef.current = impostorModeEnabled;
  const disguisedRoundRef = useRef<number | null>(disguisedRoundNumber);
  disguisedRoundRef.current = disguisedRoundNumber;
  const activeImpostorRoundRef = useRef<ImpostorRoundPayload | null>(activeImpostorRound);
  activeImpostorRoundRef.current = activeImpostorRound;
  const impostorVotesRef = useRef<Record<string, ImpostorVoteEntry>>(impostorVotes);
  impostorVotesRef.current = impostorVotes;
  const impostorVerdictRef = useRef<ImpostorVerdictSummary | null>(impostorVerdict);
  impostorVerdictRef.current = impostorVerdict;
  const shameAccessoriesRef = useRef<Record<string, ShameAccessory>>(shameAccessories);
  shameAccessoriesRef.current = shameAccessories;
  const matchPearlRef = useRef<MatchPearl | null>(matchPearl);
  matchPearlRef.current = matchPearl;
  const seagullClickIdsRef = useRef<Set<string>>(new Set());
  const seagullResolvedIdsRef = useRef<Set<string>>(new Set());
  const isHostRef = useRef<boolean>(isHost);
  isHostRef.current = isHost;
  const seenIdsRef = useRef<Set<string>>(new Set());

  // Zera contadores efêmeros de galhos, poleiros, tomate e carimbos ao trocar de rodada/partida
  useEffect(() => {
    setActiveProtests({});
    setProtestCounts({});
    protestVotersRef.current = {};
    setBranchReactionCounts({});
    setFloatingBranchStickers([]);
    setPodiumStamps([]);
    perchEventsRef.current = {};
    setPerchActivity({});
    tomatoHitsRef.current = {};
    tomatoSplatteredRef.current = {};
    setTomatoSplatteredIds({});
    setFlowerCleansedIds({});
    setSeagullEvent(null);
  }, [roundKey]);

  // Sincroniza preferências iniciais do Host ao abrir/mudar sala
  useEffect(() => {
    if (isHost && roomCode) {
      setPerchShakeEnabled(getRoomPerchShakeEnabled(roomCode));
      setImpostorModeEnabled(getRoomImpostorModeEnabled(roomCode));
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

    scheduleTimer(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== payload.id));
      seenIdsRef.current.delete(payload.id);
    }, FLOAT_DURATION_MS);
  }, [scheduleTimer]);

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
    cancelTimer(prevTimer);

    const timerId = scheduleTimer(() => {
      setActiveBirdCalls((prev) => prev.filter((c) => c.id !== payload.id));
      seenIdsRef.current.delete(payload.id);
      birdCallTimersRef.current.delete(payload.playerId);
    }, BIRD_CALL_BUBBLE_MS);

    birdCallTimersRef.current.set(payload.playerId, timerId);

    // Easter egg: Coro do Bando (3+ cantos em janela curta)
    const now = Date.now();
    const recentCalls = choirCallsRef.current.filter((c) => now - c.at <= CHOIR_WINDOW_MS);
    recentCalls.push({ playerId: payload.playerId, at: now });
    choirCallsRef.current = recentCalls;

    const totalPlayers = Math.max(2, playersCountRef.current || 3);
    if (
      now - lastChoirAtRef.current >= CHOIR_COOLDOWN_MS &&
      shouldTriggerChoir(
        recentCalls.map((c) => c.playerId),
        totalPlayers
      )
    ) {
      lastChoirAtRef.current = now;
      choirCallsRef.current = [];
      const burst: ChoirBurstPayload = {
        id: createEventId(),
        singerCount: Math.max(2, new Set(recentCalls.map((c) => c.playerId)).size),
      };
      setChoirBurst(burst);
      playChoirFanfare();
      scheduleTimer(() => {
        setChoirBurst((curr) => (curr?.id === burst.id ? null : curr));
      }, 2600);
    }
  }, [cancelTimer, scheduleTimer]);

  const triggerThrowItem = useCallback((payload: ThrowItemPayload) => {
    if (seenIdsRef.current.has(payload.id)) return;
    seenIdsRef.current.add(payload.id);

    setIncomingThrows((prev) => [...prev.slice(-(MAX_SIMULTANEOUS_THROWS - 1)), payload]);

    // Mancha de Molho de Tomate (4+ tomates) + Banho de Flor (flores limpam)
    const targetId = payload.toPlayerId;
    if (payload.item === 'tomato') {
      const nextHits = (tomatoHitsRef.current[targetId] ?? 0) + 1;
      tomatoHitsRef.current[targetId] = nextHits;
      if (nextHits >= TOMATO_SPLAT_THRESHOLD && !tomatoSplatteredRef.current[targetId]) {
        tomatoSplatteredRef.current[targetId] = true;
        setTomatoSplatteredIds((prev) => ({ ...prev, [targetId]: true }));
      }
    } else if (payload.item === 'flower') {
      const currentHits = tomatoHitsRef.current[targetId] ?? 0;
      const nextHits = Math.max(0, currentHits - FLOWER_CLEANSE_REDUCTION);
      tomatoHitsRef.current[targetId] = nextHits;
      if (tomatoSplatteredRef.current[targetId] && nextHits <= TOMATO_SPLAT_THRESHOLD - FLOWER_CLEANSE_REDUCTION * 2) {
        tomatoSplatteredRef.current[targetId] = false;
        setTomatoSplatteredIds((prev) => {
          if (!prev[targetId]) return prev;
          const copy = { ...prev };
          delete copy[targetId];
          return copy;
        });
        setFlowerCleansedIds((prev) => ({ ...prev, [targetId]: true }));
        playCleanseSparkle();
        scheduleTimer(() => {
          setFlowerCleansedIds((prev) => {
            if (!prev[targetId]) return prev;
            const copy = { ...prev };
            delete copy[targetId];
            return copy;
          });
        }, 3200);
      }
    }

    scheduleTimer(() => {
      setIncomingThrows((prev) => prev.filter((t) => t.id !== payload.id));
      seenIdsRef.current.delete(payload.id);
    }, 900);
  }, [scheduleTimer]);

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
    cancelTimer(prevTimer);

    const timerId = scheduleTimer(() => {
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
  }, [cancelTimer, scheduleTimer]);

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

    scheduleTimer(() => {
      setFloatingBranchStickers((prev) => prev.filter((s) => s.id !== payload.id));
      seenIdsRef.current.delete(payload.id);
    }, STICKER_DURATION_MS);
  }, [scheduleTimer]);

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
      cancelTimer(prevTimer);
      const cleanupTimer = scheduleTimer(() => {
        recomputePerchTarget(payload.targetPlayerId, false);
        seenIdsRef.current.delete(payload.id);
        perchTimersRef.current.delete(payload.targetPlayerId);
      }, PERCH_SHAKE_WINDOW_MS + 60);

      perchTimersRef.current.set(payload.targetPlayerId, cleanupTimer);
    },
    [cancelTimer, recomputePerchTarget, scheduleTimer]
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

    scheduleTimer(() => {
      setRecentPerchTumble((curr) => (curr?.id === payload.id ? null : curr));
      seenIdsRef.current.delete(payload.id);
    }, PERCH_TUMBLE_BANNER_MS);
  }, [scheduleTimer]);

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

    scheduleTimer(() => {
      setRecentPerchHold((curr) => (curr?.id === payload.id ? null : curr));
      seenIdsRef.current.delete(payload.id);
    }, PERCH_HOLD_BANNER_MS);
  }, [scheduleTimer]);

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
        const clean = sanitizeReactionPayload(payload);
        if (!clean) return;
        pushFloating(clean);
      })
      .on('broadcast', { event: 'bird_call' }, ({ payload }) => {
        const clean = sanitizeBirdCallPayload(payload);
        if (!clean) return;
        triggerBirdCall(clean);
      })
      .on('broadcast', { event: 'throw_item' }, ({ payload }) => {
        const clean = sanitizeThrowItemPayload(payload);
        if (!clean) return;
        triggerThrowItem(clean);
      })
      .on('broadcast', { event: 'protest_branch' }, ({ payload }) => {
        const clean = sanitizeProtestBranchPayload(payload);
        if (!clean) return;
        triggerProtestBranch(clean);
      })
      .on('broadcast', { event: 'branch_reaction' }, ({ payload }) => {
        const clean = sanitizeBranchReactionPayload(payload);
        if (!clean) return;
        triggerBranchReaction(clean);
      })
      .on('broadcast', { event: 'podium_stamp' }, ({ payload }) => {
        const clean = sanitizePodiumStampPayload(payload, MAX_PODIUM_STAMP_TEXT_LENGTH);
        if (!clean) return;
        triggerPodiumStamp(clean);
      })
      .on('broadcast', { event: 'player_left' }, ({ payload }) => {
        const clean = sanitizePlayerLeftPayload(payload);
        if (!clean) return;
        onPlayerLeftRef.current?.(clean);
      })
      .on('broadcast', { event: 'submit_secret_question' }, ({ payload }) => {
        if (!isHost || !roomCode) return;
        const clean = sanitizeSecretHatQuestion(payload);
        if (!clean) return;
        const { queue } = pushSecretHatQuestion(roomCode, clean);
        broadcastSecretSync(queue);
      })
      .on('broadcast', { event: 'request_secret_sync' }, () => {
        if (!isHost || !roomCode) return;
        broadcastSecretSync(getSecretHatQueue(roomCode));
        broadcastPerchSettings(perchShakeEnabledRef.current, lastPerchTumbleRoundRef.current);
        channel.send({
          type: 'broadcast',
          event: 'sync_impostor_settings',
          payload: { enabled: impostorModeEnabledRef.current },
        });
        if (disguisedRoundRef.current !== null) {
          channel.send({
            type: 'broadcast',
            event: 'sync_disguised_round',
            payload: { roundNumber: disguisedRoundRef.current },
          });
        }
        if (activeImpostorRoundRef.current) {
          channel.send({
            type: 'broadcast',
            event: 'sync_impostor_round',
            payload: activeImpostorRoundRef.current,
          });
        }
        const currentVotesList = Object.values(impostorVotesRef.current);
        if (currentVotesList.length > 0) {
          channel.send({
            type: 'broadcast',
            event: 'sync_impostor_votes',
            payload: { votes: currentVotesList },
          });
        }
        if (impostorVerdictRef.current) {
          channel.send({
            type: 'broadcast',
            event: 'sync_impostor_verdict',
            payload: impostorVerdictRef.current,
          });
        }
        if (Object.keys(shameAccessoriesRef.current).length > 0) {
          channel.send({
            type: 'broadcast',
            event: 'sync_shame_accessories',
            payload: { accessories: shameAccessoriesRef.current },
          });
        }
        if (matchPearlRef.current) {
          channel.send({
            type: 'broadcast',
            event: 'sync_match_pearl',
            payload: { pearl: matchPearlRef.current },
          });
        }
      })
      .on('broadcast', { event: 'seagull_spawn' }, ({ payload }) => {
        const ev = sanitizeSeagullEvent(payload);
        if (!ev) return;
        if (seenIdsRef.current.has(ev.id)) return;
        seenIdsRef.current.add(ev.id);
        seagullClickIdsRef.current.clear();
        setSeagullEvent(ev);
        playSeagullSquawk();
        // Fallback de segurança caso o Host perca conexão no meio da Gaivota
        scheduleTimer(() => {
          setSeagullEvent((curr) => (curr?.id === ev.id ? null : curr));
        }, ev.durationMs + 3500);
      })
      .on('broadcast', { event: 'seagull_click' }, ({ payload }) => {
        const seagullId = sanitizeId(payload?.seagullId);
        if (!seagullId) return;
        if (!isHostRef.current) return;
        if (seagullResolvedIdsRef.current.has(seagullId)) return;
        const clickId = sanitizeId(payload?.clickId) ?? createEventId();
        if (seagullClickIdsRef.current.has(clickId)) return;
        seagullClickIdsRef.current.add(clickId);
        setSeagullEvent((curr) => {
          if (!curr || curr.id !== seagullId) return curr;
          const nextClicks = curr.clicks + 1;
          void channel.send({
            type: 'broadcast',
            event: 'seagull_progress',
            payload: { seagullId: curr.id, clicks: nextClicks },
          });
          return { ...curr, clicks: nextClicks };
        });
      })
      .on('broadcast', { event: 'seagull_progress' }, ({ payload }) => {
        const seagullId = sanitizeId(payload?.seagullId);
        if (!seagullId || typeof payload?.clicks !== 'number' || !Number.isFinite(payload.clicks)) {
          return;
        }
        if (seagullResolvedIdsRef.current.has(seagullId)) return;
        const safeClicks = Math.max(0, Math.min(50, Math.round(payload.clicks)));
        setSeagullEvent((curr) =>
          curr && curr.id === seagullId
            ? { ...curr, clicks: Math.max(curr.clicks, safeClicks) }
            : curr
        );
      })
      .on('broadcast', { event: 'seagull_outcome' }, ({ payload }) => {
        const out = sanitizeSeagullOutcome(payload);
        if (!out) return;
        if (seenIdsRef.current.has(out.id)) return;
        seenIdsRef.current.add(out.id);
        if (out.seagullId) {
          seagullResolvedIdsRef.current.add(out.seagullId);
        }
        setSeagullEvent(null);
        setSeagullOutcome(out);
        if (out.scaredOff) {
          playCleanseSparkle();
        } else {
          playSeagullSquawk();
        }
        scheduleTimer(() => {
          setSeagullOutcome((curr) => (curr?.id === out.id ? null : curr));
        }, 4200);
      })
      .on('broadcast', { event: 'prank_flip_leader' }, ({ payload }) => {
        const clean = sanitizeLeaderPrank(payload);
        if (!clean) return;
        setActiveLeaderPrank(clean);
      })
      .on('broadcast', { event: 'sync_shame_accessories' }, ({ payload }) => {
        const clean = sanitizeShameAccessories(payload?.accessories);
        if (!clean) return;
        setShameAccessories(clean);
      })
      .on('broadcast', { event: 'sync_match_pearl' }, ({ payload }) => {
        if (!payload) return;
        if (payload.pearl === null) {
          setMatchPearl(null);
          return;
        }
        const clean = sanitizeMatchPearl(payload.pearl);
        if (clean) setMatchPearl(clean);
      })
      .on('broadcast', { event: 'sync_disguised_round' }, ({ payload }) => {
        if (!payload) return;
        setDisguisedRoundNumber(
          typeof payload.roundNumber === 'number' && Number.isFinite(payload.roundNumber)
            ? Math.max(1, Math.min(999, Math.round(payload.roundNumber)))
            : null
        );
      })
      .on('broadcast', { event: 'sync_impostor_settings' }, ({ payload }) => {
        if (!payload || typeof payload.enabled !== 'boolean') return;
        setImpostorModeEnabled(payload.enabled);
      })
      .on('broadcast', { event: 'sync_impostor_round' }, ({ payload }) => {
        if (!payload || payload.clear) {
          setActiveImpostorRound(null);
          setImpostorVotes({});
          setImpostorVerdict(null);
          return;
        }
        const clean = sanitizeImpostorRound(payload);
        if (clean) {
          const isNewRound = activeImpostorRoundRef.current?.roundNumber !== clean.roundNumber;
          setActiveImpostorRound(clean);
          if (isNewRound) {
            setImpostorVotes({});
            setImpostorVerdict(null);
          }
        }
      })
      .on('broadcast', { event: 'impostor_vote' }, ({ payload }) => {
        const clean = sanitizeImpostorVote(payload);
        if (!clean) return;
        setImpostorVotes((prev) => ({
          ...prev,
          [clean.voterId]: clean,
        }));
      })
      .on('broadcast', { event: 'sync_impostor_votes' }, ({ payload }) => {
        if (!payload || !Array.isArray(payload.votes)) return;
        const next: Record<string, ImpostorVoteEntry> = {};
        payload.votes.slice(0, 30).forEach((rawVote: unknown) => {
          const clean = sanitizeImpostorVote(rawVote);
          if (clean) next[clean.voterId] = clean;
        });
        setImpostorVotes((prev) => ({ ...prev, ...next }));
      })
      .on('broadcast', { event: 'sync_impostor_verdict' }, ({ payload }) => {
        if (!payload || payload.clear) {
          setImpostorVerdict(null);
          return;
        }
        const clean = sanitizeImpostorVerdict(payload);
        if (clean) {
          setImpostorVerdict(clean);
        }
      })
      .on('broadcast', { event: 'perch_shake' }, ({ payload }) => {
        const clean = sanitizePerchShake(payload);
        if (!clean) return;
        triggerPerchShake(clean);
      })
      .on('broadcast', { event: 'perch_tumble' }, ({ payload }) => {
        const clean = sanitizePerchTumble(payload);
        if (!clean) return;
        triggerPerchTumble(clean);
      })
      .on('broadcast', { event: 'perch_hold' }, ({ payload }) => {
        const clean = sanitizePerchHold(payload);
        if (!clean) return;
        triggerPerchHold(clean);
      })
      .on('broadcast', { event: 'sync_perch_settings' }, ({ payload }) => {
        if (!payload || typeof payload.enabled !== 'boolean') return;
        setPerchShakeEnabled(payload.enabled);
        if (payload.lastTumbleRound === null) {
          setLastPerchTumbleRound(null);
        } else if (
          typeof payload.lastTumbleRound === 'number' &&
          Number.isFinite(payload.lastTumbleRound)
        ) {
          setLastPerchTumbleRound(Math.max(1, Math.min(999, Math.round(payload.lastTumbleRound))));
        }
      })
      .on('broadcast', { event: 'sync_secret_pool' }, ({ payload }) => {
        if (!payload || typeof payload.count !== 'number' || !Number.isFinite(payload.count)) return;
        const safeIds = Array.isArray(payload.submittedByIds)
          ? payload.submittedByIds
            .slice(0, 60)
            .map((v: unknown) => sanitizeId(v))
            .filter((v: string | null): v is string => v !== null)
          : [];
        setSecretPool({
          count: Math.max(0, Math.min(60, Math.round(payload.count))),
          submittedByIds: safeIds,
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
    scheduleTimer,
  ]);

  // Limpa timers no unmount
  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current.clear();
      birdCallTimersRef.current.forEach((id) => window.clearTimeout(id));
      birdCallTimersRef.current.clear();
      protestTimersRef.current.forEach((id) => window.clearTimeout(id));
      protestTimersRef.current.clear();
      perchTimersRef.current.forEach((id) => window.clearTimeout(id));
      perchTimersRef.current.clear();
    };
  }, []);

  const sendReaction = useCallback(
    async (reactionKey: ReactionKey) => {
      const now = Date.now();
      if (now - lastReactionAtRef.current < REACTION_THROTTLE_MS) return;

      lastReactionAtRef.current = now;
      setIsThrottled(true);
      scheduleTimer(() => setIsThrottled(false), REACTION_THROTTLE_MS);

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
    scheduleTimer(() => setIsBirdCallThrottled(false), BIRD_CALL_THROTTLE_MS);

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
      scheduleTimer(() => setIsThrowThrottled(false), THROW_THROTTLE_MS);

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
      scheduleTimer(() => setIsProtestThrottled(false), PROTEST_THROTTLE_MS);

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
      scheduleTimer(() => setIsBranchReactThrottled(false), BRANCH_REACT_THROTTLE_MS);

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
      scheduleTimer(() => setIsPerchShakeThrottled(false), PERCH_SHAKE_THROTTLE_MS);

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

  const setImpostorModeSetting = useCallback(
    async (nextEnabled: boolean) => {
      setImpostorModeEnabled(nextEnabled);
      if (roomCode) {
        setRoomImpostorModeEnabled(roomCode, nextEnabled);
      }
      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'sync_impostor_settings',
          payload: { enabled: nextEnabled },
        });
      }
    },
    [roomCode]
  );

  const broadcastDisguisedRound = useCallback(async (roundNumber: number | null) => {
    setDisguisedRoundNumber(roundNumber);
    if (channelRef.current) {
      await channelRef.current.send({
        type: 'broadcast',
        event: 'sync_disguised_round',
        payload: { roundNumber },
      });
    }
  }, []);

  const broadcastImpostorRound = useCallback(async (payload: ImpostorRoundPayload | null) => {
    setActiveImpostorRound(payload);
    setImpostorVotes({});
    setImpostorVerdict(null);
    if (channelRef.current) {
      await channelRef.current.send({
        type: 'broadcast',
        event: 'sync_impostor_round',
        payload: payload ?? { clear: true },
      });
    }
  }, []);

  const sendImpostorVote = useCallback(
    async (roundNumber: number, suspectId: string, accusation?: string) => {
      if (!playerId || !suspectId || suspectId === playerId) return;
      const cleanAccusation = (accusation ?? '')
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .trim()
        .slice(0, MAX_IMPOSTOR_ACCUSATION_LENGTH);
      const entry: ImpostorVoteEntry = {
        roundNumber,
        voterId: playerId,
        voterName: playerName,
        suspectId,
        ...(cleanAccusation ? { accusation: cleanAccusation } : {}),
      };
      setImpostorVotes((prev) => ({
        ...prev,
        [entry.voterId]: entry,
      }));
      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'impostor_vote',
          payload: entry,
        });
      }
    },
    [playerId, playerName]
  );

  const broadcastImpostorVerdict = useCallback(async (verdict: ImpostorVerdictSummary | null) => {
    setImpostorVerdict(verdict);
    if (channelRef.current) {
      await channelRef.current.send({
        type: 'broadcast',
        event: 'sync_impostor_verdict',
        payload: verdict ?? { clear: true },
      });
    }
  }, []);

  const broadcastShameAccessories = useCallback(
    async (accessories: Record<string, ShameAccessory>) => {
      setShameAccessories(accessories);
      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'sync_shame_accessories',
          payload: { accessories },
        });
      }
    },
    []
  );

  const broadcastMatchPearl = useCallback(async (pearl: MatchPearl | null) => {
    setMatchPearl(pearl);
    if (channelRef.current) {
      await channelRef.current.send({
        type: 'broadcast',
        event: 'sync_match_pearl',
        payload: { pearl },
      });
    }
  }, []);

  const spawnSeagullEvent = useCallback(
    async (leaderId: string, leaderName: string, clicksNeeded: number) => {
      const ev: SeagullEventState = {
        id: createEventId(),
        leaderId,
        leaderName,
        clicks: 0,
        clicksNeeded,
        durationMs: SEAGULL_DURATION_MS,
      };
      seenIdsRef.current.add(ev.id);
      seagullClickIdsRef.current.clear();
      setSeagullEvent(ev);
      playSeagullSquawk();
      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'seagull_spawn',
          payload: ev,
        });
      }
      return ev;
    },
    []
  );

  const sendSeagullClick = useCallback(async () => {
    const clickId = createEventId();
    setSeagullEvent((curr) => {
      if (!curr || seagullResolvedIdsRef.current.has(curr.id)) return curr;
      if (isHostRef.current) {
        seagullClickIdsRef.current.add(clickId);
        const nextClicks = curr.clicks + 1;
        if (channelRef.current) {
          void channelRef.current.send({
            type: 'broadcast',
            event: 'seagull_progress',
            payload: { seagullId: curr.id, clicks: nextClicks },
          });
        }
        return { ...curr, clicks: nextClicks };
      }
      // Convidado envia clique para o Host contabilizar e bater o martelo oficial
      if (channelRef.current) {
        void channelRef.current.send({
          type: 'broadcast',
          event: 'seagull_click',
          payload: { seagullId: curr.id, clickId, by: playerId },
        });
      }
      return curr;
    });
  }, [playerId]);

  const broadcastSeagullOutcome = useCallback(
    async (data: Omit<SeagullOutcomePayload, 'id'>) => {
      if (seagullResolvedIdsRef.current.has(data.seagullId)) return;
      seagullResolvedIdsRef.current.add(data.seagullId);
      const payload: SeagullOutcomePayload = {
        ...data,
        id: createEventId(),
      };
      seenIdsRef.current.add(payload.id);
      setSeagullEvent(null);
      setSeagullOutcome(payload);
      if (payload.scaredOff) {
        playCleanseSparkle();
      } else {
        playSeagullSquawk();
      }
      scheduleTimer(() => {
        setSeagullOutcome((curr) => (curr?.id === payload.id ? null : curr));
      }, 4200);
      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'seagull_outcome',
          payload,
        });
      }
    },
    [scheduleTimer]
  );

  const sendLeaderPrank = useCallback(
    async (targetPlayerId: string, forRoundNumber: number) => {
      if (prankUsedByMe || !playerId) return;
      setPrankUsedByMe(true);
      const payload: LeaderPrankPayload = {
        id: createEventId(),
        fromName: playerName,
        targetPlayerId,
        forRoundNumber,
      };
      setActiveLeaderPrank(payload);
      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'prank_flip_leader',
          payload,
        });
      }
    },
    [prankUsedByMe, playerId, playerName]
  );

  const deferLeaderPrank = useCallback(async (nextRoundNumber: number) => {
    setActiveLeaderPrank((curr) => {
      if (!curr || curr.forRoundNumber >= nextRoundNumber) return curr;
      const updated: LeaderPrankPayload = {
        ...curr,
        forRoundNumber: nextRoundNumber,
      };
      if (channelRef.current) {
        void channelRef.current.send({
          type: 'broadcast',
          event: 'prank_flip_leader',
          payload: updated,
        });
      }
      return updated;
    });
  }, []);

  const resetMatchChaosState = useCallback(() => {
    setPrankUsedByMe(false);
    setActiveLeaderPrank(null);
    setSeagullEvent(null);
    setSeagullOutcome(null);
    seagullClickIdsRef.current.clear();
    seagullResolvedIdsRef.current.clear();
    setShameAccessories({});
    setMatchPearl(null);
    setDisguisedRoundNumber(null);
    setActiveImpostorRound(null);
    setImpostorVotes({});
    setImpostorVerdict(null);
    setPodiumStamps([]);
    tomatoHitsRef.current = {};
    tomatoSplatteredRef.current = {};
    setTomatoSplatteredIds({});
    setFlowerCleansedIds({});
    if (isHost) {
      void broadcastShameAccessories({});
      void broadcastMatchPearl(null);
      void broadcastDisguisedRound(null);
      void broadcastImpostorRound(null);
    }
  }, [
    isHost,
    broadcastShameAccessories,
    broadcastMatchPearl,
    broadcastDisguisedRound,
    broadcastImpostorRound,
  ]);

  const sendPlayerLeft = useCallback(
    async (override?: { playerId: string; playerName: string }) => {
      const targetId = override?.playerId ?? playerId;
      const targetName = override?.playerName ?? playerName;
      if (!targetId || !channelRef.current) return;
      const payload: PlayerLeftPayload = {
        id: createEventId(),
        playerId: targetId,
        playerName: targetName,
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
    },
    [playerId, playerName]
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
    tomatoSplatteredIds,
    flowerCleansedIds,
    shameAccessories,
    broadcastShameAccessories,
    matchPearl,
    broadcastMatchPearl,
    choirBurst,
    seagullEvent,
    seagullOutcome,
    spawnSeagullEvent,
    sendSeagullClick,
    broadcastSeagullOutcome,
    activeLeaderPrank,
    prankUsedByMe,
    sendLeaderPrank,
    deferLeaderPrank,
    disguisedRoundNumber,
    broadcastDisguisedRound,
    impostorModeEnabled,
    setImpostorModeSetting,
    activeImpostorRound,
    broadcastImpostorRound,
    impostorVotes,
    sendImpostorVote,
    impostorVerdict,
    broadcastImpostorVerdict,
    resetMatchChaosState,
  };
}
