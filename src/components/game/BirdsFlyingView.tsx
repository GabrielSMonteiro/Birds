import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Trophy,
  Feather,
  Check,
  SkipForward,
  AlertCircle,
  Loader2,
  Zap,
  Clock,
  UserPlus,
  HeartHandshake,
  EyeOff,
  RotateCcw,
} from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';
import { TactileCard } from '../ui/TactileCard';
import { SoundToggle } from '../ui/SoundToggle';
import { HowToPlayButton } from '../ui/HowToPlayModal';
import { LeaveRoomButton } from '../ui/LeaveRoomButton';
import { CentralNest } from './CentralNest';
import { PlayerSeat } from './PlayerSeat';
import { BirdFlightOverlay, type FlightSpec } from './BirdFlightOverlay';
import { ReactionBar } from './ReactionBar';
import { PerchRankingPanel } from './PerchRankingPanel';
import { RoundModifierBanner, SecretAuthorBadge } from './RoundModifierBanner';
import {
  isLateJoinAnswer,
  isValidAnswer,
  TIMEOUT_GROUP_ID,
} from '../../utils/grouping';
import {
  playBirdLand,
  playBirdTakeoff,
  playDisguiseReveal,
  playMajorityCheer,
  playPop,
  playReturnBirdChime,
} from '../../utils/sound';
import {
  finishGame,
  startNextRound,
  startSuddenDeathRound,
} from '../../services/gameActions';
import { supabase } from '../../lib/supabase';
import type {
  ImpostorRoundPayload,
  LeaderPrankPayload,
  PerchActivityState,
  PerchHoldPayload,
  PerchTumblePayload,
  ReactionKey,
  ThrowableItem,
} from '../../hooks/useRoomReactions';
import {
  canUseLastPlacePrank,
  type ImpostorVerdictSummary,
  type PlayerMemeVisual,
} from '../../utils/chaosEngine';
import type { PerchKind } from '../../utils/perchRanking';
import type { PlayerStatusBadge } from '../../utils/playerMood';
import type { LiveTelepathyPair } from '../../utils/liveRivalry';
import type { Answer, Player, Room, Round } from '../../types/game';

interface BirdsFlyingViewProps {
  room: Room;
  players: Player[];
  currentPlayer: Player;
  currentRound: Round | null;
  answers: Answer[];
  onlineTokens: Set<string>;
  playerStatusBadges?: Record<string, PlayerStatusBadge>;
  liveTelepathyPairs?: LiveTelepathyPair[];
  onSendReaction: (key: ReactionKey) => void;
  isReactionThrottled: boolean;
  onSendBirdCall: () => void;
  isBirdCallThrottled: boolean;
  armedThrowItem: ThrowableItem | null;
  onSelectThrowItem: (item: ThrowableItem | null) => void;
  onThrowItem: (toPlayerId: string, item: ThrowableItem) => void;
  isThrowThrottled: boolean;
  perchShakeEnabled?: boolean;
  lastPerchTumbleRound?: number | null;
  perchActivity?: Record<string, PerchActivityState>;
  recentPerchTumble?: PerchTumblePayload | null;
  recentPerchHold?: PerchHoldPayload | null;
  isPerchShakeThrottled?: boolean;
  onShakePerch?: (targetPlayerId: string, perchKind: PerchKind) => void;
  playerMemeVisuals?: Record<string, PlayerMemeVisual>;
  wasDisguisedRound?: boolean;
  activeImpostorRound?: ImpostorRoundPayload | null;
  impostorVerdict?: ImpostorVerdictSummary | null;
  prankUsedByMe?: boolean;
  activeLeaderPrank?: LeaderPrankPayload | null;
  onSendLeaderPrank?: (targetPlayerId: string, forRoundNumber: number) => void;
  onFlightCompleteChange?: (done: boolean) => void;
  onLeaveRoom: () => Promise<void>;
  onRoomOptimisticUpdate: (patch: Partial<Room>) => void;
}

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

function getVisibleRect(elements: Set<HTMLElement> | undefined): DOMRect | null {
  if (!elements || elements.size === 0) return null;
  for (const el of elements) {
    if (!el.isConnected) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return rect;
    }
  }
  return null;
}

export const BirdsFlyingView: React.FC<BirdsFlyingViewProps> = ({
  room,
  players,
  currentPlayer,
  currentRound,
  answers: propAnswers,
  onlineTokens,
  playerStatusBadges = {},
  liveTelepathyPairs = [],
  onSendReaction,
  isReactionThrottled,
  onSendBirdCall,
  isBirdCallThrottled,
  armedThrowItem,
  onSelectThrowItem,
  onThrowItem,
  isThrowThrottled,
  perchShakeEnabled = false,
  lastPerchTumbleRound = null,
  perchActivity = {},
  recentPerchTumble = null,
  recentPerchHold = null,
  isPerchShakeThrottled = false,
  onShakePerch,
  playerMemeVisuals = {},
  wasDisguisedRound = false,
  activeImpostorRound = null,
  impostorVerdict = null,
  prankUsedByMe = false,
  activeLeaderPrank = null,
  onSendLeaderPrank,
  onFlightCompleteChange,
  onLeaveRoom,
  onRoomOptimisticUpdate,
}) => {
  const isDesktop = useIsDesktop();
  const isHost = room.host_token === currentPlayer.player_token;

  // Coleções de nós DOM para sempre filtrar apenas elementos visíveis (width > 0 && height > 0)
  const nestElementsRef = useRef<Set<HTMLElement>>(new Set());
  const seatElementsRef = useRef<Map<string, Set<HTMLElement>>>(new Map());
  const flightMetaMapRef = useRef<
    Map<string, { playerId: string; direction: 'to_player' | 'to_nest' }>
  >(new Map());
  const launchedRoundKeyRef = useRef<string | null>(null);
  const safetyTimerRef = useRef<number | null>(null);

  // Busca fresca de answers e players no Supabase ao entrar em BIRDS_FLYING
  // (resolve o caso do Host que troca o status otimisticamente antes do Realtime entregar birds_received)
  const [freshAnswers, setFreshAnswers] = useState<Answer[] | null>(null);
  const [freshPlayers, setFreshPlayers] = useState<Player[] | null>(null);
  const [freshDataReady, setFreshDataReady] = useState(false);

  const roundId = currentRound?.id ?? null;
  const roundKey = roundId ?? `round-${room.current_round}`;

  useEffect(() => {
    let cancelled = false;
    setFreshAnswers(null);
    setFreshPlayers(null);
    setFreshDataReady(false);

    if (!roundId || !supabase) {
      setFreshDataReady(true);
      return;
    }

    const fetchFresh = async () => {
      try {
        const [{ data: ansData }, { data: plData }] = await Promise.all([
          supabase!
            .from('answers')
            .select('*')
            .eq('round_id', roundId)
            .order('submitted_at', { ascending: true }),
          supabase!
            .from('players')
            .select('*')
            .eq('room_id', room.id)
            .order('joined_at', { ascending: true }),
        ]);

        if (cancelled) return;
        if (ansData) setFreshAnswers(ansData as Answer[]);
        if (plData) setFreshPlayers(plData as Player[]);
      } catch (err) {
        console.error('Erro ao buscar dados frescos da revoada:', err);
      } finally {
        if (!cancelled) setFreshDataReady(true);
      }
    };

    fetchFresh();
    return () => {
      cancelled = true;
    };
  }, [roundId, room.id]);

  // Usa dados frescos assim que carregarem; combina com atualizações Realtime posteriores (ex.: novo jogador late-join)
  const effectiveAnswers = useMemo(() => {
    if (!freshAnswers) return propAnswers;
    const byId = new Map<string, Answer>();
    freshAnswers.forEach((a) => byId.set(a.id, a));
    propAnswers.forEach((a) => {
      const existing = byId.get(a.id);
      if (!existing || Math.abs(a.birds_received) >= Math.abs(existing.birds_received)) {
        byId.set(a.id, a);
      }
    });
    return Array.from(byId.values());
  }, [freshAnswers, propAnswers]);

  const [flightComplete, setFlightComplete] = useState<boolean>(false);

  const effectivePlayers = useMemo(() => {
    if (!freshPlayers) return players;
    const byId = new Map<string, Player>();
    freshPlayers.forEach((p) => byId.set(p.id, p));
    players.forEach((p) => {
      // Após o voo concluir, incorpora atualizações em tempo real (ex.: Gaivota Ladrã ou queda no Poleiro)
      // para manter placares exibidos e a detecção de empate (Morte Súbita vs Pódio Final) exatos
      if (flightComplete || !byId.has(p.id)) {
        byId.set(p.id, p);
      }
    });
    return Array.from(byId.values()).sort(
      (a, b) => new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime()
    );
  }, [freshPlayers, players, flightComplete]);

  const answerByPlayerId = useMemo(() => {
    const map = new Map<string, Answer>();
    effectiveAnswers.forEach((a) => map.set(a.player_id, a));
    return map;
  }, [effectiveAnswers]);

  const roundDeltas = useMemo(() => {
    const map: Record<string, number> = {};
    effectivePlayers.forEach((p) => {
      const ans = answerByPlayerId.get(p.id);
      map[p.id] = isLateJoinAnswer(ans) ? 0 : (ans?.birds_received ?? 0);
    });
    return map;
  }, [effectivePlayers, answerByPlayerId]);

  const netRoundDelta = useMemo(
    () => Object.values(roundDeltas).reduce((sum, n) => sum + n, 0),
    [roundDeltas]
  );

  const totalAbsoluteFlights = useMemo(
    () => Object.values(roundDeltas).reduce((sum, n) => sum + Math.abs(n), 0),
    [roundDeltas]
  );

  const hasAnyPenalty = useMemo(
    () => Object.values(roundDeltas).some((n) => n > 0),
    [roundDeltas]
  );

  const isTotalHarmony = freshDataReady && !hasAnyPenalty && effectivePlayers.length > 0;

  const finalPlayerBirds = useMemo(() => {
    const map: Record<string, number> = {};
    effectivePlayers.forEach((p) => {
      map[p.id] = p.birds_count;
    });
    return map;
  }, [effectivePlayers]);

  const initialPlayerBirds = useMemo(() => {
    const map: Record<string, number> = {};
    effectivePlayers.forEach((p) => {
      const delta = roundDeltas[p.id] ?? 0;
      map[p.id] = Math.max(0, p.birds_count - delta);
    });
    return map;
  }, [effectivePlayers, roundDeltas]);

  const initialNestPool = useMemo(() => {
    if (room.mode === 'POOL') {
      return Math.max(0, room.birds_pool + netRoundDelta);
    }
    return room.birds_pool;
  }, [room.mode, room.birds_pool, netRoundDelta]);

  const [displayedPlayerBirds, setDisplayedPlayerBirds] =
    useState<Record<string, number>>(initialPlayerBirds);
  const [displayedNestPool, setDisplayedNestPool] = useState<number>(initialNestPool);
  const [flights, setFlights] = useState<FlightSpec[]>([]);
  const [shakingIds, setShakingIds] = useState<Set<string>>(new Set());
  const [scorePops, setScorePops] = useState<
    { key: string; rect: DOMRect; delta: 1 | -1 }[]
  >([]);

  const [isNextLoading, setIsNextLoading] = useState(false);
  const [isFinishLoading, setIsFinishLoading] = useState(false);
  const [isSuddenDeathLoading, setIsSuddenDeathLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const clearSafetyTimer = useCallback(() => {
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const finishFlightNow = useCallback(
    (playCheerIfSaved: boolean) => {
      clearSafetyTimer();
      setFlights([]);
      setDisplayedPlayerBirds(finalPlayerBirds);
      setDisplayedNestPool(room.birds_pool);
      setFlightComplete(true);

      const myAns = answerByPlayerId.get(currentPlayer.id);
      if (
        playCheerIfSaved &&
        !isLateJoinAnswer(myAns) &&
        (roundDeltas[currentPlayer.id] ?? 0) <= 0
      ) {
        playMajorityCheer();
      }
    },
    [
      clearSafetyTimer,
      finalPlayerBirds,
      room.birds_pool,
      answerByPlayerId,
      currentPlayer.id,
      roundDeltas,
    ]
  );

  // Mantém refs mais recentes para o agendador não ser cancelado por mudanças menores
  const latestStateRef = useRef({
    effectivePlayers,
    roundDeltas,
    totalAbsoluteFlights,
    initialPlayerBirds,
    initialNestPool,
    finalPlayerBirds,
    roomBirdsPool: room.birds_pool,
    finishFlightNow,
  });
  latestStateRef.current = {
    effectivePlayers,
    roundDeltas,
    totalAbsoluteFlights,
    initialPlayerBirds,
    initialNestPool,
    finalPlayerBirds,
    roomBirdsPool: room.birds_pool,
    finishFlightNow,
  };

  // Agenda e dispara a revoada UMA única vez por rodada assim que os dados frescos + rects visíveis estiverem prontos
  useEffect(() => {
    if (!currentRound || !freshDataReady) return;
    if (launchedRoundKeyRef.current === roundKey) return;

    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    let retryTimer = 0;
    let attempts = 0;

    const tryLaunch = () => {
      if (cancelled) return;
      if (launchedRoundKeyRef.current === roundKey) return;

      const snap = latestStateRef.current;

      // Caso especial: nenhum pássaro voando nesta rodada (Harmonia Total sem devoluções)
      if (snap.totalAbsoluteFlights === 0) {
        launchedRoundKeyRef.current = roundKey;
        setDisplayedPlayerBirds(snap.finalPlayerBirds);
        setDisplayedNestPool(snap.roomBirdsPool);
        setFlights([]);
        setFlightComplete(true);
        playMajorityCheer();
        return;
      }

      const nestRect = getVisibleRect(nestElementsRef.current);
      if (!nestRect) {
        if (attempts < 6) {
          attempts += 1;
          retryTimer = window.setTimeout(tryLaunch, 150);
          return;
        }
        launchedRoundKeyRef.current = roundKey;
        snap.finishFlightNow(true);
        return;
      }

      const scheduledFlights: FlightSpec[] = [];
      const metaMap = new Map<
        string,
        { playerId: string; direction: 'to_player' | 'to_nest' }
      >();
      const STAGGER_SEC = 0.25;
      const DURATION_SEC = 0.76;
      let globalIdx = 0;
      let missingVisibleTarget = false;

      // Primeiro disparamos os pássaros devolvidos (Jogador -> Ninho), depois as penalidades (Ninho -> Jogador)
      const orderedForFlights = [
        ...snap.effectivePlayers.filter((p) => (snap.roundDeltas[p.id] ?? 0) < 0),
        ...snap.effectivePlayers.filter((p) => (snap.roundDeltas[p.id] ?? 0) > 0),
      ];

      orderedForFlights.forEach((player) => {
        const delta = snap.roundDeltas[player.id] ?? 0;
        if (delta === 0) return;

        const seatRect = getVisibleRect(seatElementsRef.current.get(player.id));
        if (!seatRect) {
          missingVisibleTarget = true;
          return;
        }

        const direction: 'to_player' | 'to_nest' = delta < 0 ? 'to_nest' : 'to_player';
        const count = Math.abs(delta);

        for (let i = 0; i < count; i++) {
          const flightId = `${roundKey}__${player.id}__${direction}__${i}`;
          metaMap.set(flightId, { playerId: player.id, direction });
          scheduledFlights.push({
            id: flightId,
            fromRect: direction === 'to_nest' ? seatRect : nestRect,
            toRect: direction === 'to_nest' ? nestRect : seatRect,
            direction,
            delay: globalIdx * STAGGER_SEC,
            duration: DURATION_SEC,
          });
          globalIdx += 1;
        }
      });

      if (missingVisibleTarget && scheduledFlights.length === 0 && attempts < 6) {
        attempts += 1;
        retryTimer = window.setTimeout(tryLaunch, 150);
        return;
      }

      launchedRoundKeyRef.current = roundKey;

      if (scheduledFlights.length === 0) {
        snap.finishFlightNow(true);
        return;
      }

      setDisplayedPlayerBirds(snap.initialPlayerBirds);
      setDisplayedNestPool(snap.initialNestPool);
      setFlightComplete(false);
      flightMetaMapRef.current = metaMap;
      setFlights(scheduledFlights);

      // Fallback anti-travamento (aba em segundo plano ou prefers-reduced-motion no Windows)
      const maxDelayMs = (scheduledFlights.length - 1) * STAGGER_SEC * 1000;
      const expectedTotalMs = maxDelayMs + DURATION_SEC * 1000 + 1500;
      clearSafetyTimer();
      safetyTimerRef.current = window.setTimeout(() => {
        latestStateRef.current.finishFlightNow(false);
      }, expectedTotalMs);
    };

    // Aguarda 2 frames de pintura para garantir coordenadas estáveis + fallback
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        retryTimer = window.setTimeout(tryLaunch, 120);
      });
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(retryTimer);
    };
  }, [roundKey, currentRound, freshDataReady, clearSafetyTimer]);

  // Limpa safety timer no unmount
  useEffect(() => {
    return () => clearSafetyTimer();
  }, [clearSafetyTimer]);

  // Se um novo jogador entrar em tempo real depois da animação concluída, mantém placar sincronizado
  useEffect(() => {
    if (flightComplete) {
      setDisplayedPlayerBirds(finalPlayerBirds);
      setDisplayedNestPool(room.birds_pool);
    }
    onFlightCompleteChange?.(flightComplete);
  }, [flightComplete, finalPlayerBirds, room.birds_pool, onFlightCompleteChange]);

  const revealPlayedRoundRef = useRef<number | null>(null);
  const currentImpostorVerdict =
    impostorVerdict &&
    currentRound &&
    impostorVerdict.roundNumber === currentRound.round_number
      ? impostorVerdict
      : null;

  const currentImpostorReveal =
    currentImpostorVerdict ??
    (activeImpostorRound &&
    currentRound &&
    activeImpostorRound.roundNumber === currentRound.round_number
      ? activeImpostorRound
      : null);

  useEffect(() => {
    if (!flightComplete || !currentRound) return;
    if (!wasDisguisedRound && !currentImpostorReveal) return;
    if (revealPlayedRoundRef.current === currentRound.round_number) return;
    revealPlayedRoundRef.current = currentRound.round_number;
    playDisguiseReveal();
  }, [flightComplete, currentRound, wasDisguisedRound, currentImpostorReveal]);

  const prankEligibility = useMemo(
    () =>
      canUseLastPlacePrank(effectivePlayers, currentPlayer.id, prankUsedByMe, {
        mode: room.mode,
        birdsPool: room.birds_pool,
        currentRound: currentRound?.round_number ?? room.current_round,
        totalRounds: room.total_rounds,
      }),
    [
      effectivePlayers,
      currentPlayer.id,
      prankUsedByMe,
      room.mode,
      room.birds_pool,
      currentRound?.round_number,
      room.current_round,
      room.total_rounds,
    ]
  );
  const nextRoundNum = (currentRound?.round_number ?? room.current_round) + 1;
  const isPrankArmedForNext = Boolean(
    activeLeaderPrank && activeLeaderPrank.forRoundNumber === nextRoundNum
  );

  const handleTakeoff = useCallback(
    (flightId: string) => {
      const meta = flightMetaMapRef.current.get(flightId);
      if (meta?.direction === 'to_nest') {
        // Revoada reversa: pássaro decola do jogador de volta pro Ninho Central
        setDisplayedPlayerBirds((prev) => ({
          ...prev,
          [meta.playerId]: Math.max(0, (prev[meta.playerId] ?? 0) - 1),
        }));
        playReturnBirdChime();

        const rect = getVisibleRect(seatElementsRef.current.get(meta.playerId));
        if (rect) {
          const popKey = `${flightId}-pop`;
          setScorePops((prev) => [...prev, { key: popKey, rect, delta: -1 }]);
          window.setTimeout(() => {
            setScorePops((prev) => prev.filter((item) => item.key !== popKey));
          }, 800);
        }
        return;
      }

      if (room.mode === 'POOL') {
        setDisplayedNestPool((prev) => Math.max(0, prev - 1));
      }
      playBirdTakeoff();
    },
    [room.mode]
  );

  const handleBirdLand = useCallback(
    (flightId: string) => {
      const meta = flightMetaMapRef.current.get(flightId);
      if (!meta) return;

      if (meta.direction === 'to_nest') {
        if (room.mode === 'POOL') {
          setDisplayedNestPool((prev) => prev + 1);
        }
        return;
      }

      const { playerId } = meta;
      playBirdLand();

      setDisplayedPlayerBirds((prev) => ({
        ...prev,
        [playerId]: (prev[playerId] ?? 0) + 1,
      }));

      setShakingIds((prev) => new Set(prev).add(playerId));
      window.setTimeout(() => {
        setShakingIds((prev) => {
          const next = new Set(prev);
          next.delete(playerId);
          return next;
        });
      }, 450);

      const rect = getVisibleRect(seatElementsRef.current.get(playerId));
      if (rect) {
        const popKey = `${flightId}-pop`;
        setScorePops((prev) => [...prev, { key: popKey, rect, delta: 1 }]);
        window.setTimeout(() => {
          setScorePops((prev) => prev.filter((item) => item.key !== popKey));
        }, 800);
      }
    },
    [room.mode]
  );

  const handleAllLanded = useCallback(() => {
    finishFlightNow(true);
  }, [finishFlightNow]);

  const handleSkipAnimation = () => {
    finishFlightNow(false);
  };

  // Mantém os placares exibidos sincronizados caso alguém caia do poleiro após o voo
  useEffect(() => {
    if (!flightComplete || !recentPerchTumble) return;
    setDisplayedPlayerBirds((prev) => ({
      ...prev,
      [recentPerchTumble.fallenPlayerId]: recentPerchTumble.newFallenBirds,
      [recentPerchTumble.belowPlayerId]: recentPerchTumble.newBelowBirds,
    }));
  }, [flightComplete, recentPerchTumble]);

  // Registra/remove nós DOM sem sobrescrever visíveis com ocultos
  const registerNestRef = useCallback((el: HTMLDivElement | null) => {
    if (el) {
      nestElementsRef.current.add(el);
    } else {
      for (const node of nestElementsRef.current) {
        if (!node.isConnected) nestElementsRef.current.delete(node);
      }
    }
  }, []);

  const registerSeatRef = useCallback(
    (id: string) => (el: HTMLDivElement | null) => {
      let set = seatElementsRef.current.get(id);
      if (el) {
        if (!set) {
          set = new Set();
          seatElementsRef.current.set(id, set);
        }
        set.add(el);
      } else if (set) {
        for (const node of set) {
          if (!node.isConnected) set.delete(node);
        }
      }
    },
    []
  );

  // Grupos vencedores da rodada (Maioria)
  const majorityGroups = useMemo(() => {
    const majSet = new Set(currentRound?.majority_group_ids ?? []);
    if (majSet.size === 0) return [];
    const map = new Map<string, string[]>();
    effectiveAnswers.filter(isValidAnswer).forEach((ans) => {
      if (!majSet.has(ans.group_id)) return;
      const list = map.get(ans.group_id) ?? [];
      list.push(ans.raw_text);
      map.set(ans.group_id, list);
    });
    return Array.from(map.entries()).map(([groupId, texts]) => ({
      groupId,
      label: texts[0],
      count: texts.length,
    }));
  }, [effectiveAnswers, currentRound?.majority_group_ids]);

  const lateJoinPlayers = useMemo(() => {
    return effectivePlayers.filter((p) => isLateJoinAnswer(answerByPlayerId.get(p.id)));
  }, [effectivePlayers, answerByPlayerId]);

  const sortedLeaderboard = useMemo(() => {
    return [...effectivePlayers].sort((a, b) => a.birds_count - b.birds_count);
  }, [effectivePlayers]);

  const minBirds = sortedLeaderboard[0]?.birds_count ?? 0;
  const currentLeaders = sortedLeaderboard.filter((p) => p.birds_count === minBirds);
  const hasFirstPlaceTie = currentLeaders.length >= 2;

  const isGameOverConditionMet =
    (room.mode === 'POOL' && room.birds_pool <= 0) ||
    (room.mode === 'ROUNDS' && room.current_round >= room.total_rounds);

  const returnedPlayers = useMemo(() => {
    return effectivePlayers
      .filter((p) => (roundDeltas[p.id] ?? 0) < 0)
      .sort((a, b) => (roundDeltas[a.id] ?? 0) - (roundDeltas[b.id] ?? 0));
  }, [effectivePlayers, roundDeltas]);

  const penalizedPlayers = useMemo(() => {
    return effectivePlayers
      .filter((p) => (roundDeltas[p.id] ?? 0) > 0)
      .sort((a, b) => (roundDeltas[b.id] ?? 0) - (roundDeltas[a.id] ?? 0));
  }, [effectivePlayers, roundDeltas]);

  const handleNextRound = async () => {
    if (!isHost || isNextLoading) return;
    setIsNextLoading(true);
    setErrorMsg(null);
    try {
      const { room: updatedRoom } = await startNextRound(room);
      onRoomOptimisticUpdate(updatedRoom);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao iniciar próxima rodada.');
      setIsNextLoading(false);
    }
  };

  const handleFinishGame = async () => {
    if (!isHost || isFinishLoading) return;
    setIsFinishLoading(true);
    setErrorMsg(null);
    try {
      await finishGame(room.id);
      onRoomOptimisticUpdate({ status: 'FINISHED' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao abrir pódio final.');
      setIsFinishLoading(false);
    }
  };

  const handleSuddenDeath = async () => {
    if (!isHost || isSuddenDeathLoading) return;
    setIsSuddenDeathLoading(true);
    setErrorMsg(null);
    try {
      const { room: updatedRoom } = await startSuddenDeathRound(room);
      onRoomOptimisticUpdate(updatedRoom);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao iniciar Morte Súbita.');
      setIsSuddenDeathLoading(false);
    }
  };

  const splitIdx = Math.ceil(effectivePlayers.length / 2);
  const leftPlayers = effectivePlayers.slice(0, splitIdx);
  const rightPlayers = effectivePlayers.slice(splitIdx);

  const renderCenterContent = () => (
    <div className="flex flex-col items-center gap-3.5 w-full max-w-lg mx-auto">
      {/* Ninho Central */}
      <CentralNest
        ref={registerNestRef}
        birdCount={displayedNestPool}
        totalPlayers={effectivePlayers.length}
        mode={room.mode}
        roundNumber={room.current_round}
        totalRounds={room.total_rounds}
        modifier={currentRound?.modifier ?? 'normal'}
      />

      {/* Aviso discreto para quem entrou com a rodada em andamento */}
      {isLateJoinAnswer(answerByPlayerId.get(currentPlayer.id)) && (
        <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-sky/15 border-2 border-sky rounded-full text-xs font-display font-bold text-ink">
          <UserPlus size={13} className="text-sky" />
          <span>Entra na próxima rodada</span>
        </div>
      )}

      {/* Banner de Harmonia Total */}
      <AnimatePresence>
        {isTotalHarmony && (
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full p-3.5 bg-flow-green-soft border-2 border-flow-green rounded-card shadow-hard flex items-center justify-center gap-2 text-center"
          >
            <img
              src="/art/icon-special.webp"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="w-5 h-5 object-contain shrink-0"
            />
            <span className="font-display font-extrabold text-sm sm:text-base text-flow-green">
              Harmonia Total! Todo mundo seguiu o bando!
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Card de Resumo da Rodada (revelado após o último pouso) */}
      <AnimatePresence>
        {flightComplete && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            className="w-full"
          >
            <TactileCard className="p-4 space-y-3" size="md">
              <div className="space-y-2">
                {(currentRound?.modifier && currentRound.modifier !== 'normal') ||
                currentRound?.author_name ? (
                  <div className="flex flex-col items-center gap-1.5">
                    <RoundModifierBanner
                      modifier={currentRound?.modifier}
                      forbiddenWord={currentRound?.forbidden_word}
                      compact
                    />
                    <SecretAuthorBadge authorName={currentRound?.author_name} revealed />
                  </div>
                ) : null}

                <p className="font-display font-extrabold text-base sm:text-lg text-ink leading-snug text-center break-words">
                  {currentRound?.question_text}
                </p>

                {majorityGroups.length > 0 ? (
                  <div className="p-2.5 bg-flow-green-soft border-2 border-flow-green rounded-btn flex flex-wrap items-center justify-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-flow-green text-white rounded-full text-[10px] font-display font-bold">
                      <Check size={11} strokeWidth={3} />
                      Maioria (0)
                    </span>
                    {majorityGroups.map((g) => (
                      <span
                        key={g.groupId}
                        className="font-display text-base text-ink font-bold bg-surface px-2.5 py-0.5 rounded border border-ink break-words max-w-full"
                      >
                        {g.label} ({g.count})
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="p-2 bg-nest-soft border-2 border-ink rounded-btn text-center text-xs font-display font-bold text-ink">
                    Rodada sem maioria!
                  </div>
                )}

                {liveTelepathyPairs.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5">
                    {liveTelepathyPairs.map((pair) => (
                      <span
                        key={`${pair.playerA.id}-${pair.playerB.id}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-nest-soft border border-amber-500 shadow-hard-xs text-[11px] font-display font-extrabold text-ink"
                      >
                        <HeartHandshake size={13} className="text-amber-600 shrink-0" />
                        <span>
                          Telepatia! {pair.playerA.name} + {pair.playerB.name} ({pair.streak}x seguidas)
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Devolveram pássaros ao Ninho Central (Ninho Dourado / Aposto Tudo!) */}
              {returnedPlayers.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                  {returnedPlayers.map((p) => {
                    const delta = roundDeltas[p.id] ?? 0;
                    const ans = answerByPlayerId.get(p.id);
                    return (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-flow-green bg-flow-green-soft text-[11px] font-display font-bold text-ink"
                      >
                        {ans?.is_all_in && (
                          <img
                            src="/art/badge-allin.webp"
                            alt=""
                            draggable={false}
                            className="w-3.5 h-3.5 object-contain"
                          />
                        )}
                        <span className="max-w-[85px] truncate">{p.name}</span>
                        <span className="text-flow-green font-extrabold">{delta}</span>
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Penalizados na rodada (botão rápido para zoar quem levou pássaro) */}
              {penalizedPlayers.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                  {penalizedPlayers.map((p) => {
                    const delta = roundDeltas[p.id] ?? 0;
                    const ans = answerByPlayerId.get(p.id);
                    const isTimeout = !ans || ans.group_id === TIMEOUT_GROUP_ID;
                    const isOther = p.id !== currentPlayer.id;
                    const quickItem: ThrowableItem = armedThrowItem ?? 'tomato';
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={!isOther || isThrowThrottled}
                        onClick={() => isOther && onThrowItem(p.id, quickItem)}
                        title={isOther ? `Tacar em ${p.name}` : undefined}
                        className={[
                          'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-ink text-[11px] font-display font-bold transition-transform',
                          delta >= 2
                            ? 'bg-rebel-coral-soft text-ink'
                            : 'bg-nest-soft text-ink',
                          isOther
                            ? 'cursor-crosshair hover:scale-105 active:scale-95'
                            : 'cursor-default',
                        ].join(' ')}
                      >
                        <span className="max-w-[85px] truncate">{p.name}</span>
                        {isTimeout && <Clock size={10} className="text-rebel-coral" />}
                        <span className="text-rebel-coral font-extrabold">+{delta}</span>
                        {isOther && (
                          <img
                            src={
                              quickItem === 'paper'
                                ? '/art/paper-ball.webp'
                                : quickItem === 'flower'
                                ? '/art/flower.webp'
                                : '/art/tomato.webp'
                            }
                            alt=""
                            draggable={false}
                            className="w-3.5 h-3.5 object-contain"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Jogadores que entraram durante a fase */}
              {lateJoinPlayers.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {lateJoinPlayers.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-ink/40 bg-sand text-[10px] font-display font-bold text-ink-muted"
                    >
                      <UserPlus size={10} className="text-sky" />
                      <span>{p.name}: entra na próxima rodada</span>
                    </span>
                  ))}
                </div>
              )}

              {/* Placar Parcial Compacto */}
              <div className="pt-2 border-t-2 border-ink/15 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Trophy size={14} className="text-nest shrink-0" />
                  <span className="font-sans text-ink-muted font-semibold">Líder:</span>
                  <span className="font-display font-extrabold text-ink truncate">
                    {currentLeaders.map((l) => l.name).join(', ')} ({minBirds})
                  </span>
                </div>

                <span className="px-2 py-0.5 bg-sand border border-ink rounded-full font-display font-bold text-[11px] text-ink tabular-nums shrink-0">
                  {room.mode === 'POOL'
                    ? `${room.birds_pool} no bando`
                    : `Rodada ${room.current_round} / ${room.total_rounds}`}
                </span>
              </div>

              {/* Revelação dramática: Bando Disfarçado / Ave Impostora */}
              {wasDisguisedRound && (
                <div className="px-3 py-2 rounded-btn bg-sand border border-sepia/60 flex items-center justify-center gap-2 text-center text-xs font-display font-extrabold text-ink">
                  <EyeOff size={14} className="text-sky shrink-0" strokeWidth={2.5} />
                  <span>Máscaras caíram! Agora todo mundo sabe quem escreveu cada resposta!</span>
                </div>
              )}

              {currentImpostorReveal && (
                <div
                  className={[
                    'px-3.5 py-2.5 rounded-btn border-2 text-center space-y-1.5',
                    currentImpostorVerdict?.escaped
                      ? 'bg-flow-green-soft border-flow-green'
                      : 'bg-rebel-coral-soft border-rebel-coral',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-center gap-2">
                    <img
                      src="/art/spy-bird.webp"
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="w-7 h-7 object-contain shrink-0"
                    />
                    <span
                      className={[
                        'font-display font-extrabold text-xs sm:text-sm leading-tight',
                        currentImpostorVerdict?.escaped ? 'text-flow-green' : 'text-rebel-coral',
                      ].join(' ')}
                    >
                      {currentImpostorVerdict?.caught
                        ? `Ave Impostora DESMASCARADA: ${currentImpostorReveal.impostorName}!`
                        : currentImpostorVerdict?.escaped
                        ? `A Ave Impostora ESCAPOU: era ${currentImpostorReveal.impostorName}!`
                        : `A Ave Impostora era ${currentImpostorReveal.impostorName}!`}
                    </span>
                  </div>

                  {currentImpostorVerdict && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-display font-bold">
                      {currentImpostorVerdict.caught && (
                        <span className="px-2 py-0.5 rounded-full bg-rebel-coral text-white">
                          +1 pássaro extra pela captura (
                          {currentImpostorVerdict.votesBySuspectId[
                            currentImpostorVerdict.impostorPlayerId
                          ] ?? 0}
                          /{currentImpostorVerdict.totalVotes} votos)
                        </span>
                      )}
                      {currentImpostorVerdict.escaped && (
                        <>
                          <span className="px-2 py-0.5 rounded-full bg-flow-green text-white">
                            -1 pássaro e escapou de isolado!
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-surface/90 border border-ink/25 text-ink">
                            {currentImpostorVerdict.topSuspectNames.length > 1
                              ? `Empate: ${currentImpostorVerdict.topSuspectNames.join(' e ')}`
                              : `Culparam ${currentImpostorVerdict.topSuspectNames[0] ?? 'outro'}`}
                          </span>
                        </>
                      )}
                      {currentImpostorVerdict.totalVotes === 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-surface/90 border border-ink/25 text-ink-muted">
                          Ninguém votou nesta rodada (sem bônus/penalidade extra)
                        </span>
                      )}
                    </div>
                  )}

                  <p className="font-sans text-[11px] font-semibold text-ink leading-snug">
                    Pergunta secreta dela: “{currentImpostorReveal.impostorQuestionText}”
                  </p>

                  {currentImpostorVerdict && currentImpostorVerdict.accusations.length > 0 && (
                    <div className="pt-1 border-t border-ink/10 flex flex-wrap items-center justify-center gap-1">
                      {currentImpostorVerdict.accusations.slice(0, 3).map((acc, i) => (
                        <span
                          key={`${acc.voterName}-${i}`}
                          className="px-2 py-0.5 rounded-full bg-surface/85 border border-ink/20 text-[10px] font-sans font-semibold text-ink"
                        >
                          <strong>{acc.voterName} → {acc.suspectName}:</strong> “{acc.text}”
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </TactileCard>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reações Rápidas + Canto + Arremessáveis ao Vivo */}
      <ReactionBar
        onSendReaction={onSendReaction}
        isThrottled={isReactionThrottled}
        currentBirdId={currentPlayer.avatar_bird}
        onSendBirdCall={onSendBirdCall}
        isBirdCallThrottled={isBirdCallThrottled}
        armedThrowItem={armedThrowItem}
        onSelectThrowItem={onSelectThrowItem}
        isThrowThrottled={isThrowThrottled}
        className="pt-1"
      />

      {/* Susto do Último Lugar (1x por partida: vira a carta do líder de ponta-cabeça) */}
      {flightComplete && !isGameOverConditionMet && onSendLeaderPrank && (
        prankEligibility.eligible && prankEligibility.leader && !isPrankArmedForNext ? (
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              playPop();
              onSendLeaderPrank(prankEligibility.leader!.id, nextRoundNum);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-rebel-coral text-white border-2 border-ink shadow-hard-xs hover:brightness-105 font-display font-extrabold text-xs cursor-pointer touch-manipulation"
          >
            <RotateCcw size={13} strokeWidth={2.8} />
            <span>
              Vingança do Lanterna: Virar carta de {prankEligibility.leader.name} (1x)
            </span>
          </motion.button>
        ) : isPrankArmedForNext && activeLeaderPrank ? (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-nest-soft border border-amber-500/70 font-display font-bold text-[11px] text-ink">
            <RotateCcw size={12} className="text-rebel-coral" />
            <span>Susto armado por {activeLeaderPrank.fromName} para a próxima rodada!</span>
          </div>
        ) : null
      )}

      {/* Faixa compacta de Poleiros em telas menores que xl (mobile/tablet) após o voo */}
      {flightComplete && perchShakeEnabled && onShakePerch && (
        <div className="w-full xl:hidden">
          <PerchRankingPanel
            players={effectivePlayers}
            currentPlayerId={currentPlayer.id}
            hostToken={room.host_token}
            currentRoundNumber={currentRound?.round_number ?? room.current_round}
            enabled={perchShakeEnabled}
            lastTumbleRound={lastPerchTumbleRound}
            perchActivity={perchActivity}
            recentTumble={recentPerchTumble}
            recentHold={recentPerchHold}
            isThrottled={isPerchShakeThrottled}
            onShakePerch={onShakePerch}
            playerMemeVisuals={playerMemeVisuals}
            variant="strip"
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-paper flex flex-col overflow-x-clip">
      {/* Cabeçalho */}
      <header className="w-full bg-surface border-b-2 border-ink shadow-hard-xs sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 bg-rebel-coral text-white border-2 border-ink rounded-full shadow-hard-xs font-display font-extrabold text-xs shrink-0">
              <Feather size={12} />
              <span>Rodada {room.current_round}</span>
            </span>

            {!flightComplete && (
              <button
                type="button"
                onClick={handleSkipAnimation}
                title="Pular animação da revoada"
                className="inline-flex items-center gap-1 h-8 sm:h-9 px-2 sm:px-2.5 rounded-btn bg-sand hover:bg-nest/30 text-ink border-2 border-ink shadow-hard-xs font-display font-bold text-[11px] cursor-pointer touch-manipulation transition-colors shrink-0"
              >
                <SkipForward size={12} />
                <span>
                  Pular<span className="hidden sm:inline"> animação</span>
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 ml-auto">
            <HowToPlayButton />
            <SoundToggle />
            <LeaveRoomButton onConfirmLeave={onLeaveRoom} requireConfirm />
          </div>
        </div>
      </header>

      {errorMsg && (
        <div className="max-w-md mx-auto w-full px-3 pt-3">
          <div className="flex items-center gap-2 p-2.5 bg-rebel-coral-soft border-2 border-rebel-coral rounded-btn text-xs font-sans font-semibold text-ink">
            <AlertCircle size={14} className="text-rebel-coral shrink-0" />
            <span>{errorMsg}</span>
          </div>
        </div>
      )}

      {/* Mesa Responsiva (Desktop vs Mobile) */}
      <main className="flex-1 flex flex-col pb-6">
        {isDesktop ? (
          <div className="flex flex-1 gap-4 p-4 max-w-6xl w-full mx-auto items-center">
            <div className="flex flex-col gap-2 w-36 shrink-0 justify-center">
              {leftPlayers.map((p) => {
                const canThrow = Boolean(armedThrowItem && p.id !== currentPlayer.id);
                const mood = playerStatusBadges[p.id];
                return (
                  <PlayerSeat
                    key={p.id}
                    ref={registerSeatRef(p.id)}
                    player={{
                      id: p.id,
                      name: p.name,
                      birdId: p.avatar_bird,
                      birdCount: displayedPlayerBirds[p.id] ?? p.birds_count,
                      isHost: p.player_token === room.host_token,
                      isConnected: p.is_connected,
                      isLeader: mood?.isLeader,
                      isLastPlace: mood?.isLastPlace,
                      hasHotStreak: mood?.hasHotStreak,
                      streakCount: mood?.streak,
                      memeVisual: playerMemeVisuals[p.id],
                    }}
                    isShaking={shakingIds.has(p.id)}
                    isCurrentPlayer={p.id === currentPlayer.id}
                    isOnline={p.id === currentPlayer.id || p.player_token.startsWith('bot_') || onlineTokens.has(p.player_token)}
                    isThrowTargetable={canThrow}
                    onThrowTargetClick={
                      canThrow && armedThrowItem
                        ? () => onThrowItem(p.id, armedThrowItem)
                        : undefined
                    }
                  />
                );
              })}
            </div>

            <div className="flex-1 flex flex-col items-center justify-center min-w-0">
              {renderCenterContent()}
            </div>

            <div className="flex flex-col gap-2 w-36 shrink-0 justify-center">
              {rightPlayers.map((p) => {
                const canThrow = Boolean(armedThrowItem && p.id !== currentPlayer.id);
                const mood = playerStatusBadges[p.id];
                return (
                  <PlayerSeat
                    key={p.id}
                    ref={registerSeatRef(p.id)}
                    player={{
                      id: p.id,
                      name: p.name,
                      birdId: p.avatar_bird,
                      birdCount: displayedPlayerBirds[p.id] ?? p.birds_count,
                      isHost: p.player_token === room.host_token,
                      isConnected: p.is_connected,
                      isLeader: mood?.isLeader,
                      isLastPlace: mood?.isLastPlace,
                      hasHotStreak: mood?.hasHotStreak,
                      streakCount: mood?.streak,
                      memeVisual: playerMemeVisuals[p.id],
                    }}
                    isShaking={shakingIds.has(p.id)}
                    isCurrentPlayer={p.id === currentPlayer.id}
                    isOnline={p.id === currentPlayer.id || p.player_token.startsWith('bot_') || onlineTokens.has(p.player_token)}
                    isThrowTargetable={canThrow}
                    onThrowTargetClick={
                      canThrow && armedThrowItem
                        ? () => onThrowItem(p.id, armedThrowItem)
                        : undefined
                    }
                  />
                );
              })}
            </div>

            {/* Ranking vertical nos Poleiros no canto direito (Desktop >= xl) após o voo */}
            {flightComplete && perchShakeEnabled && onShakePerch && (
              <div className="hidden xl:block w-[224px] shrink-0 self-center">
                <PerchRankingPanel
                  players={effectivePlayers}
                  currentPlayerId={currentPlayer.id}
                  hostToken={room.host_token}
                  currentRoundNumber={currentRound?.round_number ?? room.current_round}
                  enabled={perchShakeEnabled}
                  lastTumbleRound={lastPerchTumbleRound}
                  perchActivity={perchActivity}
                  recentTumble={recentPerchTumble}
                  recentHold={recentPerchHold}
                  isThrottled={isPerchShakeThrottled}
                  onShakePerch={onShakePerch}
                  playerMemeVisuals={playerMemeVisuals}
                  variant="sidebar"
                />
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 flex flex-col gap-3 px-3 py-3 w-full max-w-full min-w-0">
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 w-full">
              {effectivePlayers.map((p) => {
                const canThrow = Boolean(armedThrowItem && p.id !== currentPlayer.id);
                const mood = playerStatusBadges[p.id];
                return (
                  <PlayerSeat
                    key={p.id}
                    ref={registerSeatRef(p.id)}
                    player={{
                      id: p.id,
                      name: p.name,
                      birdId: p.avatar_bird,
                      birdCount: displayedPlayerBirds[p.id] ?? p.birds_count,
                      isHost: p.player_token === room.host_token,
                      isConnected: p.is_connected,
                      isLeader: mood?.isLeader,
                      isLastPlace: mood?.isLastPlace,
                      hasHotStreak: mood?.hasHotStreak,
                      streakCount: mood?.streak,
                      memeVisual: playerMemeVisuals[p.id],
                    }}
                    compact
                    isShaking={shakingIds.has(p.id)}
                    isCurrentPlayer={p.id === currentPlayer.id}
                    isOnline={p.id === currentPlayer.id || p.player_token.startsWith('bot_') || onlineTokens.has(p.player_token)}
                    isThrowTargetable={canThrow}
                    onThrowTargetClick={
                      canThrow && armedThrowItem
                        ? () => onThrowItem(p.id, armedThrowItem)
                        : undefined
                    }
                  />
                );
              })}
            </div>

            {renderCenterContent()}
          </div>
        )}
      </main>

      {/* Rodapé de Ações */}
      <footer className="sticky bottom-0 w-full z-30 bg-surface/95 backdrop-blur-sm border-t-2 border-ink shadow-[0_-4px_14px_-6px_rgba(58,47,42,0.14)] px-3 sm:px-4 py-3">
        <div className="max-w-3xl mx-auto">
          {isHost ? (
            isGameOverConditionMet ? (
              <div className="flex flex-col sm:flex-row gap-2">
                <TactileButton
                  variant="primary"
                  size="lg"
                  fullWidth
                  onClick={handleFinishGame}
                  disabled={!flightComplete || isFinishLoading || isSuddenDeathLoading}
                >
                  {isFinishLoading ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      Abrindo pódio...
                    </>
                  ) : (
                    <>
                      <Trophy size={18} />
                      Ver Pódio Final
                    </>
                  )}
                </TactileButton>

                {hasFirstPlaceTie && (
                  <TactileButton
                    variant="danger"
                    size="lg"
                    onClick={handleSuddenDeath}
                    disabled={!flightComplete || isFinishLoading || isSuddenDeathLoading}
                    className="sm:w-72 shrink-0"
                  >
                    {isSuddenDeathLoading ? (
                      <>
                        <Loader2 size={18} className="animate-spin" />
                        Sorteando...
                      </>
                    ) : (
                      <>
                        <Zap size={18} />
                        Desempatar (Morte Súbita!)
                      </>
                    )}
                  </TactileButton>
                )}
              </div>
            ) : (
              <TactileButton
                variant="success"
                size="lg"
                fullWidth
                onClick={handleNextRound}
                disabled={!flightComplete || isNextLoading}
              >
                {isNextLoading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Sorteando próxima rodada...
                  </>
                ) : (
                  <>
                    <span>Próxima Rodada</span>
                    <ArrowRight size={18} />
                  </>
                )}
              </TactileButton>
            )
          ) : (
            <motion.div
              animate={{ scale: [1, 1.015, 1] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              className="w-full py-3.5 px-5 bg-surface border-2 border-ink rounded-card shadow-hard flex items-center justify-center gap-2 text-center"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-nest border border-ink animate-pulse" />
              <span className="font-display font-bold text-sm text-ink">
                {isGameOverConditionMet
                  ? 'Aguardando o líder abrir o pódio...'
                  : 'Aguardando o líder iniciar a próxima rodada...'}
              </span>
            </motion.div>
          )}
        </div>
      </footer>

      {/* Pop visual "+1" (coral) ou "-1" (verde) via Portal no document.body */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {scorePops.map(({ key, rect, delta }) => (
              <motion.div
                key={key}
                initial={{ opacity: 1, y: 0, scale: 0.8 }}
                animate={{ opacity: 0, y: -28, scale: 1.25 }}
                transition={{ duration: 0.75, ease: 'easeOut' }}
                className={[
                  'fixed pointer-events-none z-[9999] font-display font-extrabold text-lg drop-shadow-[0_1px_0_#262322]',
                  delta < 0 ? 'text-flow-green' : 'text-rebel-coral',
                ].join(' ')}
                style={{
                  left: rect.left + rect.width / 2 - 12,
                  top: rect.top - 6,
                }}
              >
                {delta < 0 ? '-1' : '+1'}
              </motion.div>
            ))}
          </AnimatePresence>,
          document.body
        )}

      {/* Camada de voo em arco parabólico via Portal no document.body */}
      <BirdFlightOverlay
        flights={flights}
        onTakeoff={handleTakeoff}
        onLand={handleBirdLand}
        onAllLanded={handleAllLanded}
      />
    </div>
  );
};
