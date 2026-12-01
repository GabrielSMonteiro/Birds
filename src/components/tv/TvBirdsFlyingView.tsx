import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Sparkles, Trophy, Clock, HeartHandshake } from 'lucide-react';
import { TactileCard } from '../ui/TactileCard';
import { CentralNest } from '../game/CentralNest';
import { PlayerSeat } from '../game/PlayerSeat';
import { BirdFlightOverlay, type FlightSpec } from '../game/BirdFlightOverlay';
import { RoundModifierBanner, SecretAuthorBadge } from '../game/RoundModifierBanner';
import { isLateJoinAnswer, isValidAnswer, TIMEOUT_GROUP_ID } from '../../utils/grouping';
import {
  playBirdLand,
  playBirdTakeoff,
  playMajorityCheer,
  playReturnBirdChime,
} from '../../utils/sound';
import { supabase } from '../../lib/supabase';
import type { PlayerStatusBadge } from '../../utils/playerMood';
import type { LiveTelepathyPair } from '../../utils/liveRivalry';
import type { Answer, Player, Room, Round } from '../../types/game';

interface TvBirdsFlyingViewProps {
  room: Room;
  players: Player[];
  currentRound: Round | null;
  answers: Answer[];
  onlineTokens: Set<string>;
  playerStatusBadges: Record<string, PlayerStatusBadge>;
  liveTelepathyPairs?: LiveTelepathyPair[];
  onAnnounceSummary?: (summaryKey: string, speechText: string) => void;
}

function getVisibleRect(elements: Set<HTMLElement> | undefined): DOMRect | null {
  if (!elements || elements.size === 0) return null;
  for (const el of elements) {
    if (!el.isConnected) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return rect;
  }
  return null;
}

export const TvBirdsFlyingView: React.FC<TvBirdsFlyingViewProps> = ({
  room,
  players,
  currentRound,
  answers: propAnswers,
  onlineTokens,
  playerStatusBadges,
  liveTelepathyPairs = [],
  onAnnounceSummary,
}) => {
  const nestElementsRef = useRef<Set<HTMLElement>>(new Set());
  const seatElementsRef = useRef<Map<string, Set<HTMLElement>>>(new Map());
  const flightMetaMapRef = useRef<
    Map<string, { playerId: string; direction: 'to_player' | 'to_nest' }>
  >(new Map());
  const launchedRoundKeyRef = useRef<string | null>(null);
  const safetyTimerRef = useRef<number | null>(null);

  const [freshAnswers, setFreshAnswers] = useState<Answer[] | null>(null);
  const [freshPlayers, setFreshPlayers] = useState<Player[] | null>(null);
  const [freshDataReady, setFreshDataReady] = useState(false);

  const roundId = currentRound?.id ?? null;
  const roundKey = roundId ?? `tv-round-${room.current_round}`;

  useEffect(() => {
    let cancelled = false;
    setFreshAnswers(null);
    setFreshPlayers(null);
    setFreshDataReady(false);

    if (!roundId || !supabase) {
      setFreshDataReady(true);
      return;
    }

    Promise.all([
      supabase
        .from('answers')
        .select('*')
        .eq('round_id', roundId)
        .order('submitted_at', { ascending: true }),
      supabase
        .from('players')
        .select('*')
        .eq('room_id', room.id)
        .order('joined_at', { ascending: true }),
    ])
      .then(([{ data: ansData }, { data: plData }]) => {
        if (cancelled) return;
        if (ansData) setFreshAnswers(ansData as Answer[]);
        if (plData) setFreshPlayers(plData as Player[]);
      })
      .finally(() => {
        if (!cancelled) setFreshDataReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, [roundId, room.id]);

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

  const effectivePlayers = useMemo(() => {
    if (!freshPlayers) return players;
    const byId = new Map<string, Player>();
    freshPlayers.forEach((p) => byId.set(p.id, p));
    players.forEach((p) => {
      if (!byId.has(p.id)) byId.set(p.id, p);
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

  const netRoundDelta = useMemo(
    () => Object.values(roundDeltas).reduce((s, n) => s + n, 0),
    [roundDeltas]
  );
  const totalAbsoluteFlights = useMemo(
    () => Object.values(roundDeltas).reduce((s, n) => s + Math.abs(n), 0),
    [roundDeltas]
  );
  const isTotalHarmony =
    freshDataReady &&
    effectivePlayers.length > 0 &&
    !Object.values(roundDeltas).some((n) => n > 0);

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
  const [flightComplete, setFlightComplete] = useState(false);

  const clearSafetyTimer = useCallback(() => {
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const finishFlightNow = useCallback(() => {
    clearSafetyTimer();
    setFlights([]);
    setDisplayedPlayerBirds(finalPlayerBirds);
    setDisplayedNestPool(room.birds_pool);
    setFlightComplete(true);
  }, [clearSafetyTimer, finalPlayerBirds, room.birds_pool]);

  const latestRef = useRef({
    effectivePlayers,
    roundDeltas,
    totalAbsoluteFlights,
    initialPlayerBirds,
    initialNestPool,
    finalPlayerBirds,
    roomBirdsPool: room.birds_pool,
    finishFlightNow,
  });
  latestRef.current = {
    effectivePlayers,
    roundDeltas,
    totalAbsoluteFlights,
    initialPlayerBirds,
    initialNestPool,
    finalPlayerBirds,
    roomBirdsPool: room.birds_pool,
    finishFlightNow,
  };

  useEffect(() => {
    if (!currentRound || !freshDataReady) return;
    if (launchedRoundKeyRef.current === roundKey) return;

    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    let retryTimer = 0;
    let attempts = 0;

    const tryLaunch = () => {
      if (cancelled || launchedRoundKeyRef.current === roundKey) return;
      const snap = latestRef.current;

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
        snap.finishFlightNow();
        return;
      }

      const scheduled: FlightSpec[] = [];
      const metaMap = new Map<
        string,
        { playerId: string; direction: 'to_player' | 'to_nest' }
      >();
      const STAGGER_SEC = 0.25;
      const DURATION_SEC = 0.78;
      let idx = 0;
      let missingTarget = false;

      const ordered = [
        ...snap.effectivePlayers.filter((p) => (snap.roundDeltas[p.id] ?? 0) < 0),
        ...snap.effectivePlayers.filter((p) => (snap.roundDeltas[p.id] ?? 0) > 0),
      ];

      ordered.forEach((player) => {
        const delta = snap.roundDeltas[player.id] ?? 0;
        if (delta === 0) return;

        const seatRect = getVisibleRect(seatElementsRef.current.get(player.id));
        if (!seatRect) {
          missingTarget = true;
          return;
        }

        const direction: 'to_player' | 'to_nest' = delta < 0 ? 'to_nest' : 'to_player';
        const count = Math.abs(delta);
        for (let i = 0; i < count; i++) {
          const flightId = `tv__${roundKey}__${player.id}__${direction}__${i}`;
          metaMap.set(flightId, { playerId: player.id, direction });
          scheduled.push({
            id: flightId,
            fromRect: direction === 'to_nest' ? seatRect : nestRect,
            toRect: direction === 'to_nest' ? nestRect : seatRect,
            direction,
            delay: idx * STAGGER_SEC,
            duration: DURATION_SEC,
          });
          idx += 1;
        }
      });

      if (missingTarget && scheduled.length === 0 && attempts < 6) {
        attempts += 1;
        retryTimer = window.setTimeout(tryLaunch, 150);
        return;
      }

      launchedRoundKeyRef.current = roundKey;
      if (scheduled.length === 0) {
        snap.finishFlightNow();
        return;
      }

      setDisplayedPlayerBirds(snap.initialPlayerBirds);
      setDisplayedNestPool(snap.initialNestPool);
      setFlightComplete(false);
      flightMetaMapRef.current = metaMap;
      setFlights(scheduled);

      const expectedTotalMs =
        (scheduled.length - 1) * STAGGER_SEC * 1000 + DURATION_SEC * 1000 + 1500;
      clearSafetyTimer();
      safetyTimerRef.current = window.setTimeout(() => {
        latestRef.current.finishFlightNow();
      }, expectedTotalMs);
    };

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

  useEffect(() => () => clearSafetyTimer(), [clearSafetyTimer]);

  useEffect(() => {
    if (flightComplete) {
      setDisplayedPlayerBirds(finalPlayerBirds);
      setDisplayedNestPool(room.birds_pool);
    }
  }, [flightComplete, finalPlayerBirds, room.birds_pool]);

  const handleTakeoff = useCallback(
    (flightId: string) => {
      const meta = flightMetaMapRef.current.get(flightId);
      if (meta?.direction === 'to_nest') {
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

      playBirdLand();
      setDisplayedPlayerBirds((prev) => ({
        ...prev,
        [meta.playerId]: (prev[meta.playerId] ?? 0) + 1,
      }));
      setShakingIds((prev) => new Set(prev).add(meta.playerId));
      window.setTimeout(() => {
        setShakingIds((prev) => {
          const next = new Set(prev);
          next.delete(meta.playerId);
          return next;
        });
      }, 450);

      const rect = getVisibleRect(seatElementsRef.current.get(meta.playerId));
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

  const registerNestRef = useCallback((el: HTMLDivElement | null) => {
    if (el) nestElementsRef.current.add(el);
    else {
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

  const sortedLeaderboard = useMemo(
    () => [...effectivePlayers].sort((a, b) => a.birds_count - b.birds_count),
    [effectivePlayers]
  );
  const minBirds = sortedLeaderboard[0]?.birds_count ?? 0;
  const currentLeaders = sortedLeaderboard.filter((p) => p.birds_count === minBirds);

  const returnedPlayers = useMemo(
    () => effectivePlayers.filter((p) => (roundDeltas[p.id] ?? 0) < 0),
    [effectivePlayers, roundDeltas]
  );
  const penalizedPlayers = useMemo(
    () => effectivePlayers.filter((p) => (roundDeltas[p.id] ?? 0) > 0),
    [effectivePlayers, roundDeltas]
  );

  // Aciona o Narrador do Telão quando o resumo da revoada aparece
  useEffect(() => {
    if (!flightComplete || !onAnnounceSummary) return;
    if (isTotalHarmony && majorityGroups.length > 0) {
      onAnnounceSummary(
        roundKey,
        `Harmonia total! Todo o bando respondeu ${majorityGroups[0].label}!`
      );
      return;
    }
    if (majorityGroups.length === 1) {
      onAnnounceSummary(
        roundKey,
        `A maioria seguiu o bando com: ${majorityGroups[0].label}!`
      );
      return;
    }
    if (majorityGroups.length > 1) {
      const labels = majorityGroups.map((g) => g.label).join(' e ');
      onAnnounceSummary(roundKey, `Maioria empatada com ${labels}!`);
      return;
    }
    onAnnounceSummary(roundKey, 'Caos total! Ninguém concordou com ninguém!');
  }, [flightComplete, isTotalHarmony, majorityGroups, roundKey, onAnnounceSummary]);

  const splitIdx = Math.ceil(effectivePlayers.length / 2);
  const leftPlayers = effectivePlayers.slice(0, splitIdx);
  const rightPlayers = effectivePlayers.slice(splitIdx);

  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-6 lg:px-10 py-14">
      <div className="w-full max-w-7xl mx-auto flex gap-6 items-center">
        {/* Coluna Esquerda de Jogadores */}
        <div className="flex flex-col gap-3 w-44 lg:w-52 shrink-0 justify-center">
          {leftPlayers.map((p) => {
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
                isOnline={onlineTokens.has(p.player_token) || p.is_connected}
              />
            );
          })}
        </div>

        {/* Palco Central: Ninho Grande + Resumo da Rodada */}
        <div className="flex-1 flex flex-col items-center justify-center gap-5 min-w-0">
          <div className="scale-125 my-2">
            <CentralNest
              ref={registerNestRef}
              birdCount={displayedNestPool}
              totalPlayers={effectivePlayers.length}
            />
          </div>

          {isTotalHarmony && (
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="w-full max-w-2xl p-4 bg-flow-green-soft border-2 border-flow-green rounded-card shadow-hard flex items-center justify-center gap-2.5 text-center"
            >
              <Sparkles size={22} className="text-flow-green shrink-0" />
              <span className="font-display font-extrabold text-lg lg:text-xl text-flow-green">
                Harmonia Total! Todo mundo seguiu o bando!
              </span>
            </motion.div>
          )}

          <AnimatePresence>
            {flightComplete && (
              <motion.div
                initial={{ opacity: 0, y: 14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                className="w-full max-w-2xl"
              >
                <TactileCard className="p-6 space-y-4 text-center" size="lg">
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

                  <p className="font-display font-extrabold text-xl lg:text-2xl text-ink leading-snug">
                    {currentRound?.question_text}
                  </p>

                  {majorityGroups.length > 0 && (
                    <div className="p-3 bg-flow-green-soft border-2 border-flow-green rounded-btn flex flex-wrap items-center justify-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-flow-green text-white rounded-full text-xs font-display font-bold">
                        <Check size={12} strokeWidth={3} />
                        <span>Maioria</span>
                      </span>
                      {majorityGroups.map((g) => (
                        <span
                          key={g.groupId}
                          className="font-hand text-2xl text-ink font-bold bg-surface px-3 py-0.5 rounded border border-ink"
                        >
                          {g.label} ({g.count})
                        </span>
                      ))}
                    </div>
                  )}

                  {liveTelepathyPairs.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {liveTelepathyPairs.map((pair) => (
                        <span
                          key={`${pair.playerA.id}-${pair.playerB.id}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-nest-soft border-2 border-amber-500 shadow-hard-xs text-sm font-display font-extrabold text-ink"
                        >
                          <HeartHandshake size={15} className="text-amber-600 shrink-0" />
                          <span>
                            Telepatia! {pair.playerA.name} + {pair.playerB.name} ({pair.streak}x seguidas)
                          </span>
                        </span>
                      ))}
                    </div>
                  )}

                  {(returnedPlayers.length > 0 || penalizedPlayers.length > 0) && (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {returnedPlayers.map((p) => (
                        <span
                          key={p.id}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-flow-green bg-flow-green-soft text-xs font-display font-bold text-ink"
                        >
                          <span>{p.name}</span>
                          <span className="text-flow-green font-extrabold">
                            {roundDeltas[p.id]}
                          </span>
                        </span>
                      ))}
                      {penalizedPlayers.map((p) => {
                        const ans = answerByPlayerId.get(p.id);
                        const isTimeout = !ans || ans.group_id === TIMEOUT_GROUP_ID;
                        return (
                          <span
                            key={p.id}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-ink bg-rebel-coral-soft text-xs font-display font-bold text-ink"
                          >
                            <span>{p.name}</span>
                            {isTimeout && <Clock size={11} className="text-rebel-coral" />}
                            <span className="text-rebel-coral font-extrabold">
                              +{roundDeltas[p.id]}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div className="pt-3 border-t-2 border-ink/15 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div className="flex items-center gap-2">
                      <Trophy size={16} className="text-nest" />
                      <span className="font-sans text-ink-muted font-semibold">Líder:</span>
                      <span className="font-display font-extrabold text-ink">
                        {currentLeaders.map((l) => l.name).join(', ')} ({minBirds})
                      </span>
                    </div>
                    <span className="px-3 py-0.5 bg-sand border border-ink rounded-full font-display font-bold text-xs text-ink tabular-nums">
                      {room.mode === 'POOL'
                        ? `${room.birds_pool} no ninho`
                        : `Rodada ${room.current_round} / ${room.total_rounds}`}
                    </span>
                  </div>
                </TactileCard>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Coluna Direita de Jogadores */}
        <div className="flex flex-col gap-3 w-44 lg:w-52 shrink-0 justify-center">
          {rightPlayers.map((p) => {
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
                isOnline={onlineTokens.has(p.player_token) || p.is_connected}
              />
            );
          })}
        </div>
      </div>

      {/* Pop visual +1 / -1 */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {scorePops.map(({ key, rect, delta }) => (
              <motion.div
                key={key}
                initial={{ opacity: 1, y: 0, scale: 0.9 }}
                animate={{ opacity: 0, y: -32, scale: 1.35 }}
                transition={{ duration: 0.75, ease: 'easeOut' }}
                className={[
                  'fixed pointer-events-none z-[9999] font-display font-extrabold text-2xl drop-shadow-[0_1px_0_#262322]',
                  delta < 0 ? 'text-flow-green' : 'text-rebel-coral',
                ].join(' ')}
                style={{
                  left: rect.left + rect.width / 2 - 14,
                  top: rect.top - 8,
                }}
              >
                {delta < 0 ? '-1' : '+1'}
              </motion.div>
            ))}
          </AnimatePresence>,
          document.body
        )}

      <BirdFlightOverlay
        flights={flights}
        onTakeoff={handleTakeoff}
        onLand={handleBirdLand}
        onAllLanded={finishFlightNow}
      />
    </div>
  );
};
