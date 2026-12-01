import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Trophy,
  Feather,
  Sparkles,
  Check,
  SkipForward,
  AlertCircle,
  Loader2,
  Zap,
  Clock,
  UserPlus,
} from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';
import { TactileCard } from '../ui/TactileCard';
import { SoundToggle } from '../ui/SoundToggle';
import { HowToPlayButton } from '../ui/HowToPlayModal';
import { LeaveRoomButton } from '../ui/LeaveRoomButton';
import { ThemeToggle } from '../ui/ThemeToggle';
import { CentralNest } from './CentralNest';
import { PlayerSeat } from './PlayerSeat';
import { BirdFlightOverlay, type FlightSpec } from './BirdFlightOverlay';
import { ReactionBar } from './ReactionBar';
import {
  isLateJoinAnswer,
  isValidAnswer,
  TIMEOUT_GROUP_ID,
} from '../../utils/grouping';
import {
  playBirdLand,
  playBirdTakeoff,
  playMajorityCheer,
} from '../../utils/sound';
import {
  finishGame,
  startNextRound,
  startSuddenDeathRound,
} from '../../services/gameActions';
import { supabase } from '../../lib/supabase';
import type { ReactionKey, ThrowableItem } from '../../hooks/useRoomReactions';
import type { PlayerStatusBadge } from '../../utils/playerMood';
import type { Answer, Player, Room, Round } from '../../types/game';

interface BirdsFlyingViewProps {
  room: Room;
  players: Player[];
  currentPlayer: Player;
  currentRound: Round | null;
  answers: Answer[];
  onlineTokens: Set<string>;
  playerStatusBadges?: Record<string, PlayerStatusBadge>;
  onSendReaction: (key: ReactionKey) => void;
  isReactionThrottled: boolean;
  onSendBirdCall: () => void;
  isBirdCallThrottled: boolean;
  armedThrowItem: ThrowableItem | null;
  onSelectThrowItem: (item: ThrowableItem | null) => void;
  onThrowItem: (toPlayerId: string, item: ThrowableItem) => void;
  isThrowThrottled: boolean;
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
  onSendReaction,
  isReactionThrottled,
  onSendBirdCall,
  isBirdCallThrottled,
  armedThrowItem,
  onSelectThrowItem,
  onThrowItem,
  isThrowThrottled,
  onLeaveRoom,
  onRoomOptimisticUpdate,
}) => {
  const isDesktop = useIsDesktop();
  const isHost = room.host_token === currentPlayer.player_token;

  // Coleções de nós DOM para sempre filtrar apenas elementos visíveis (width > 0 && height > 0)
  const nestElementsRef = useRef<Set<HTMLElement>>(new Set());
  const seatElementsRef = useRef<Map<string, Set<HTMLElement>>>(new Map());
  const flightPlayerMapRef = useRef<Map<string, string>>(new Map());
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
      if (!existing || a.birds_received >= existing.birds_received) {
        byId.set(a.id, a);
      }
    });
    return Array.from(byId.values());
  }, [freshAnswers, propAnswers]);

  const effectivePlayers = useMemo(() => {
    if (!freshPlayers) return players;
    const byId = new Map<string, Player>();
    freshPlayers.forEach((p) => byId.set(p.id, p));
    players.forEach((p) => {
      const existing = byId.get(p.id);
      if (!existing) {
        byId.set(p.id, p);
      } else {
        byId.set(p.id, {
          ...p,
          birds_count: Math.max(p.birds_count, existing.birds_count),
        });
      }
    });
    return Array.from(byId.values()).sort(
      (a, b) => new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime()
    );
  }, [freshPlayers, players]);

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

  const totalRoundBirds = useMemo(
    () => Object.values(roundDeltas).reduce((sum, n) => sum + n, 0),
    [roundDeltas]
  );

  const isTotalHarmony = freshDataReady && totalRoundBirds === 0 && effectivePlayers.length > 0;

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
      return room.birds_pool + totalRoundBirds;
    }
    return room.birds_pool;
  }, [room.mode, room.birds_pool, totalRoundBirds]);

  const [displayedPlayerBirds, setDisplayedPlayerBirds] =
    useState<Record<string, number>>(initialPlayerBirds);
  const [displayedNestPool, setDisplayedNestPool] = useState<number>(initialNestPool);
  const [flights, setFlights] = useState<FlightSpec[]>([]);
  const [shakingIds, setShakingIds] = useState<Set<string>>(new Set());
  const [scorePops, setScorePops] = useState<{ key: string; rect: DOMRect }[]>([]);
  const [flightComplete, setFlightComplete] = useState<boolean>(false);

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
        (roundDeltas[currentPlayer.id] ?? 0) === 0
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
    totalRoundBirds,
    initialPlayerBirds,
    initialNestPool,
    finalPlayerBirds,
    roomBirdsPool: room.birds_pool,
    finishFlightNow,
  });
  latestStateRef.current = {
    effectivePlayers,
    roundDeltas,
    totalRoundBirds,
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

      // Caso especial: Harmonia Total (0 pássaros nesta rodada)
      if (snap.totalRoundBirds === 0) {
        launchedRoundKeyRef.current = roundKey;
        setDisplayedPlayerBirds(snap.finalPlayerBirds);
        setDisplayedNestPool(snap.roomBirdsPool);
        setFlights([]);
        setFlightComplete(true);
        playMajorityCheer();
        return;
      }

      const fromRect = getVisibleRect(nestElementsRef.current);
      if (!fromRect) {
        if (attempts < 6) {
          attempts += 1;
          retryTimer = window.setTimeout(tryLaunch, 150);
          return;
        }
        // Fallback se o ninho não estiver mensurável
        launchedRoundKeyRef.current = roundKey;
        snap.finishFlightNow(true);
        return;
      }

      const scheduledFlights: FlightSpec[] = [];
      const fMap = new Map<string, string>();
      const STAGGER_SEC = 0.26;
      const DURATION_SEC = 0.76;
      let globalIdx = 0;
      let missingVisibleTarget = false;

      snap.effectivePlayers.forEach((player) => {
        const penalty = snap.roundDeltas[player.id] ?? 0;
        if (penalty <= 0) return;

        const toRect = getVisibleRect(seatElementsRef.current.get(player.id));
        if (!toRect) {
          missingVisibleTarget = true;
          return;
        }

        for (let i = 0; i < penalty; i++) {
          const flightId = `${roundKey}__${player.id}__${i}`;
          fMap.set(flightId, player.id);
          scheduledFlights.push({
            id: flightId,
            fromRect,
            toRect,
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
      flightPlayerMapRef.current = fMap;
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
  }, [flightComplete, finalPlayerBirds, room.birds_pool]);

  const handleTakeoff = useCallback(
    (_flightId: string) => {
      if (room.mode === 'POOL') {
        setDisplayedNestPool((prev) => Math.max(0, prev - 1));
      }
      playBirdTakeoff();
    },
    [room.mode]
  );

  const handleBirdLand = useCallback((flightId: string) => {
    const playerId = flightPlayerMapRef.current.get(flightId);
    if (!playerId) return;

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
      setScorePops((prev) => [...prev, { key: popKey, rect }]);
      window.setTimeout(() => {
        setScorePops((prev) => prev.filter((item) => item.key !== popKey));
      }, 800);
    }
  }, []);

  const handleAllLanded = useCallback(() => {
    finishFlightNow(true);
  }, [finishFlightNow]);

  const handleSkipAnimation = () => {
    finishFlightNow(false);
  };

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
            <Sparkles size={18} className="text-flow-green shrink-0" />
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
                <p className="font-display font-extrabold text-base sm:text-lg text-ink leading-snug text-center">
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
                        className="font-hand text-lg text-ink font-bold bg-surface px-2.5 py-0.5 rounded border border-ink"
                      >
                        {g.label} ({g.count})
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="p-2 bg-[#FEF5C3] border-2 border-ink rounded-btn text-center text-xs font-display font-bold text-ink">
                    Rodada sem maioria!
                  </div>
                )}
              </div>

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
                            : 'bg-[#FEF5C3] text-ink',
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
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-paper flex flex-col">
      {/* Cabeçalho */}
      <header className="w-full bg-surface border-b-2 border-ink shadow-hard-xs sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-rebel-coral text-white border-2 border-ink rounded-full shadow-hard-xs font-display font-extrabold text-xs shrink-0">
              <Feather size={12} />
              <span>Rodada {room.current_round}</span>
            </span>

            {!flightComplete && (
              <button
                type="button"
                onClick={handleSkipAnimation}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-btn bg-sand hover:bg-nest/30 text-ink border-2 border-ink shadow-hard-xs font-display font-bold text-[11px] cursor-pointer touch-manipulation transition-colors"
              >
                <SkipForward size={12} />
                <span>Pular animação</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeToggle />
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
      <main className="flex-1 flex flex-col pb-24">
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
                    }}
                    isShaking={shakingIds.has(p.id)}
                    isCurrentPlayer={p.id === currentPlayer.id}
                    isOnline={p.id === currentPlayer.id || onlineTokens.has(p.player_token)}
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
                    }}
                    isShaking={shakingIds.has(p.id)}
                    isCurrentPlayer={p.id === currentPlayer.id}
                    isOnline={p.id === currentPlayer.id || onlineTokens.has(p.player_token)}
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
          </div>
        ) : (
          <div className="flex-1 flex flex-col gap-3 px-3 py-3">
            <div
              className={[
                'grid gap-1.5',
                effectivePlayers.length <= 6 ? 'grid-cols-3' : 'grid-cols-4',
              ].join(' ')}
            >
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
                    }}
                    compact
                    isShaking={shakingIds.has(p.id)}
                    isCurrentPlayer={p.id === currentPlayer.id}
                    isOnline={p.id === currentPlayer.id || onlineTokens.has(p.player_token)}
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
      <footer className="fixed bottom-0 inset-x-0 z-30 bg-paper border-t-2 border-ink px-3 sm:px-4 py-3">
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

      {/* Pop visual "+1" via Portal no document.body */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {scorePops.map(({ key, rect }) => (
              <motion.div
                key={key}
                initial={{ opacity: 1, y: 0, scale: 0.8 }}
                animate={{ opacity: 0, y: -28, scale: 1.25 }}
                transition={{ duration: 0.75, ease: 'easeOut' }}
                className="fixed pointer-events-none z-[9999] font-display font-extrabold text-rebel-coral text-lg drop-shadow-[0_1px_0_#262322]"
                style={{
                  left: rect.left + rect.width / 2 - 12,
                  top: rect.top - 6,
                }}
              >
                +1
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
