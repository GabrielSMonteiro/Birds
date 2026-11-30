import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
} from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';
import { TactileCard } from '../ui/TactileCard';
import { SoundToggle } from '../ui/SoundToggle';
import { HowToPlayButton } from '../ui/HowToPlayModal';
import { CentralNest } from './CentralNest';
import { PlayerSeat } from './PlayerSeat';
import { BirdFlightOverlay, type FlightSpec } from './BirdFlightOverlay';
import { ReactionBar } from './ReactionBar';
import { isValidAnswer, TIMEOUT_GROUP_ID } from '../../utils/grouping';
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
import type { ReactionKey } from '../../hooks/useRoomReactions';
import type { Answer, Player, Room, Round } from '../../types/game';

interface BirdsFlyingViewProps {
  room: Room;
  players: Player[];
  currentPlayer: Player;
  currentRound: Round | null;
  answers: Answer[];
  onlineTokens: Set<string>;
  onSendReaction: (key: ReactionKey) => void;
  isReactionThrottled: boolean;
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

export const BirdsFlyingView: React.FC<BirdsFlyingViewProps> = ({
  room,
  players,
  currentPlayer,
  currentRound,
  answers,
  onlineTokens,
  onSendReaction,
  isReactionThrottled,
  onRoomOptimisticUpdate,
}) => {
  const isDesktop = useIsDesktop();
  const isHost = room.host_token === currentPlayer.player_token;

  const nestRef = useRef<HTMLDivElement>(null);
  const seatRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const flightPlayerMapRef = useRef<Map<string, string>>(new Map());
  const animatedRoundIdRef = useRef<string | null>(null);

  // Mapeia respostas e deltas desta rodada
  const answerByPlayerId = useMemo(() => {
    const map = new Map<string, Answer>();
    answers.forEach((a) => map.set(a.player_id, a));
    return map;
  }, [answers]);

  const roundDeltas = useMemo(() => {
    const map: Record<string, number> = {};
    players.forEach((p) => {
      const ans = answerByPlayerId.get(p.id);
      map[p.id] = ans?.birds_received ?? 0;
    });
    return map;
  }, [players, answerByPlayerId]);

  const totalRoundBirds = useMemo(
    () => Object.values(roundDeltas).reduce((sum, n) => sum + n, 0),
    [roundDeltas]
  );

  const isTotalHarmony = totalRoundBirds === 0 && players.length > 0;

  // Valores finais reais do banco (para snap ao pular animação ou após pouso)
  const finalPlayerBirds = useMemo(() => {
    const map: Record<string, number> = {};
    players.forEach((p) => {
      map[p.id] = p.birds_count;
    });
    return map;
  }, [players]);

  const initialPlayerBirds = useMemo(() => {
    const map: Record<string, number> = {};
    players.forEach((p) => {
      const delta = roundDeltas[p.id] ?? 0;
      map[p.id] = Math.max(0, p.birds_count - delta);
    });
    return map;
  }, [players, roundDeltas]);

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

  const roundKey = currentRound?.id ?? `round-${room.current_round}`;

  // Dispara a sequência da revoada UMA única vez por round.id
  useEffect(() => {
    if (!currentRound) return;
    if (animatedRoundIdRef.current === roundKey) return;

    // Se ainda não chegaram respostas desta rodada, aguarda
    if (answers.length === 0 && players.length > 0) return;

    animatedRoundIdRef.current = roundKey;
    setErrorMsg(null);

    // Caso especial: Harmonia Total (0 pássaros nesta rodada)
    if (totalRoundBirds === 0) {
      setDisplayedPlayerBirds(finalPlayerBirds);
      setDisplayedNestPool(room.birds_pool);
      setFlights([]);
      setFlightComplete(true);
      playMajorityCheer();
      return;
    }

    setDisplayedPlayerBirds(initialPlayerBirds);
    setDisplayedNestPool(initialNestPool);
    setFlightComplete(false);

    // Aguarda layout pintar para medir rects exatos do Ninho e de cada PlayerSeat
    const launchTimer = window.setTimeout(() => {
      const nestEl = nestRef.current;
      if (!nestEl) {
        setDisplayedPlayerBirds(finalPlayerBirds);
        setDisplayedNestPool(room.birds_pool);
        setFlightComplete(true);
        return;
      }

      const fromRect = nestEl.getBoundingClientRect();
      if (fromRect.width === 0) {
        setDisplayedPlayerBirds(finalPlayerBirds);
        setDisplayedNestPool(room.birds_pool);
        setFlightComplete(true);
        return;
      }

      const scheduledFlights: FlightSpec[] = [];
      const fMap = new Map<string, string>();
      let globalIdx = 0;

      players.forEach((player) => {
        const penalty = roundDeltas[player.id] ?? 0;
        if (penalty <= 0) return;

        const seatEl = seatRefs.current.get(player.id);
        if (!seatEl) return;
        const toRect = seatEl.getBoundingClientRect();
        if (toRect.width === 0) return;

        for (let i = 0; i < penalty; i++) {
          const flightId = `${roundKey}__${player.id}__${i}`;
          fMap.set(flightId, player.id);
          scheduledFlights.push({
            id: flightId,
            fromRect,
            toRect,
            delay: globalIdx * 0.26,
            duration: 0.75,
          });
          globalIdx += 1;
        }
      });

      if (scheduledFlights.length === 0) {
        setDisplayedPlayerBirds(finalPlayerBirds);
        setDisplayedNestPool(room.birds_pool);
        setFlightComplete(true);
        return;
      }

      flightPlayerMapRef.current = fMap;
      setFlights(scheduledFlights);
    }, 280);

    return () => {
      window.clearTimeout(launchTimer);
    };
  }, [
    roundKey,
    currentRound,
    answers.length,
    players,
    roundDeltas,
    totalRoundBirds,
    initialPlayerBirds,
    initialNestPool,
    finalPlayerBirds,
    room.birds_pool,
  ]);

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

    const seatEl = seatRefs.current.get(playerId);
    if (seatEl) {
      const rect = seatEl.getBoundingClientRect();
      const popKey = `${flightId}-pop`;
      setScorePops((prev) => [...prev, { key: popKey, rect }]);
      window.setTimeout(() => {
        setScorePops((prev) => prev.filter((item) => item.key !== popKey));
      }, 800);
    }
  }, []);

  const handleAllLanded = useCallback(() => {
    setFlights([]);
    setDisplayedPlayerBirds(finalPlayerBirds);
    setDisplayedNestPool(room.birds_pool);
    setFlightComplete(true);

    // Se o jogador local ficou salvo (0 pássaros), toca acorde alegre
    if ((roundDeltas[currentPlayer.id] ?? 0) === 0) {
      playMajorityCheer();
    }
  }, [finalPlayerBirds, room.birds_pool, roundDeltas, currentPlayer.id]);

  const handleSkipAnimation = () => {
    setFlights([]);
    setDisplayedPlayerBirds(finalPlayerBirds);
    setDisplayedNestPool(room.birds_pool);
    setFlightComplete(true);
  };

  const setSeatRef = useCallback((id: string) => (el: HTMLDivElement | null) => {
    if (el) {
      seatRefs.current.set(id, el);
    } else {
      seatRefs.current.delete(id);
    }
  }, []);

  // Grupos vencedores da rodada (Maioria)
  const majorityGroups = useMemo(() => {
    const majSet = new Set(currentRound?.majority_group_ids ?? []);
    if (majSet.size === 0) return [];
    const map = new Map<string, string[]>();
    answers.filter(isValidAnswer).forEach((ans) => {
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
  }, [answers, currentRound?.majority_group_ids]);

  // Líder atual e condição de fim de jogo
  const sortedLeaderboard = useMemo(() => {
    return [...players].sort((a, b) => a.birds_count - b.birds_count);
  }, [players]);

  const minBirds = sortedLeaderboard[0]?.birds_count ?? 0;
  const currentLeaders = sortedLeaderboard.filter((p) => p.birds_count === minBirds);
  const hasFirstPlaceTie = currentLeaders.length >= 2;

  const isGameOverConditionMet =
    (room.mode === 'POOL' && room.birds_pool <= 0) ||
    (room.mode === 'ROUNDS' && room.current_round >= room.total_rounds);

  const penalizedPlayers = useMemo(() => {
    return players
      .filter((p) => (roundDeltas[p.id] ?? 0) > 0)
      .sort((a, b) => (roundDeltas[b.id] ?? 0) - (roundDeltas[a.id] ?? 0));
  }, [players, roundDeltas]);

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

  const splitIdx = Math.ceil(players.length / 2);
  const leftPlayers = players.slice(0, splitIdx);
  const rightPlayers = players.slice(splitIdx);

  const renderCenterContent = () => (
    <div className="flex flex-col items-center gap-3.5 w-full max-w-lg mx-auto">
      {/* Ninho Central */}
      <CentralNest
        ref={nestRef}
        birdCount={displayedNestPool}
        totalPlayers={players.length}
      />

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
              {/* Pergunta + Maioria */}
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
                        className="font-hand text-lg text-ink font-bold bg-surface px-2 py-0.5 rounded border border-ink"
                      >
                        &ldquo;{g.label}&rdquo; ({g.count})
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="p-2 bg-[#FEF5C3] border-2 border-ink rounded-btn text-center text-xs font-display font-bold text-ink">
                    Rodada sem maioria!
                  </div>
                )}
              </div>

              {/* Penalizados na rodada */}
              {penalizedPlayers.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                  {penalizedPlayers.map((p) => {
                    const delta = roundDeltas[p.id] ?? 0;
                    const ans = answerByPlayerId.get(p.id);
                    const isTimeout = !ans || ans.group_id === TIMEOUT_GROUP_ID;
                    return (
                      <span
                        key={p.id}
                        className={[
                          'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-ink text-[11px] font-display font-bold',
                          delta >= 2
                            ? 'bg-rebel-coral-soft text-ink'
                            : 'bg-[#FEF5C3] text-ink',
                        ].join(' ')}
                      >
                        <span className="max-w-[85px] truncate">{p.name}</span>
                        {isTimeout && <Clock size={10} className="text-rebel-coral" />}
                        <span className="text-rebel-coral font-extrabold">+{delta}</span>
                      </span>
                    );
                  })}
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

      {/* Reações Rápidas ao Vivo */}
      <ReactionBar
        onSendReaction={onSendReaction}
        isThrottled={isReactionThrottled}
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
              <span>Revoada • R{room.current_round}</span>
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
            <HowToPlayButton />
            <SoundToggle />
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
              {leftPlayers.map((p) => (
                <PlayerSeat
                  key={p.id}
                  ref={setSeatRef(p.id)}
                  player={{
                    id: p.id,
                    name: p.name,
                    birdId: p.avatar_bird,
                    birdCount: displayedPlayerBirds[p.id] ?? p.birds_count,
                    isHost: p.player_token === room.host_token,
                    isConnected: p.is_connected,
                  }}
                  isShaking={shakingIds.has(p.id)}
                  isCurrentPlayer={p.id === currentPlayer.id}
                  isOnline={p.id === currentPlayer.id || onlineTokens.has(p.player_token)}
                />
              ))}
            </div>

            <div className="flex-1 flex flex-col items-center justify-center min-w-0">
              {renderCenterContent()}
            </div>

            <div className="flex flex-col gap-2 w-36 shrink-0 justify-center">
              {rightPlayers.map((p) => (
                <PlayerSeat
                  key={p.id}
                  ref={setSeatRef(p.id)}
                  player={{
                    id: p.id,
                    name: p.name,
                    birdId: p.avatar_bird,
                    birdCount: displayedPlayerBirds[p.id] ?? p.birds_count,
                    isHost: p.player_token === room.host_token,
                    isConnected: p.is_connected,
                  }}
                  isShaking={shakingIds.has(p.id)}
                  isCurrentPlayer={p.id === currentPlayer.id}
                  isOnline={p.id === currentPlayer.id || onlineTokens.has(p.player_token)}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col gap-3 px-3 py-3">
            <div
              className={[
                'grid gap-1.5',
                players.length <= 6 ? 'grid-cols-3' : 'grid-cols-4',
              ].join(' ')}
            >
              {players.map((p) => (
                <PlayerSeat
                  key={p.id}
                  ref={setSeatRef(p.id)}
                  player={{
                    id: p.id,
                    name: p.name,
                    birdId: p.avatar_bird,
                    birdCount: displayedPlayerBirds[p.id] ?? p.birds_count,
                    isHost: p.player_token === room.host_token,
                    isConnected: p.is_connected,
                  }}
                  compact
                  isShaking={shakingIds.has(p.id)}
                  isCurrentPlayer={p.id === currentPlayer.id}
                  isOnline={p.id === currentPlayer.id || onlineTokens.has(p.player_token)}
                />
              ))}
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

      {/* Pop visual "+1" em coral acima do card quando o pássaro pousa */}
      <AnimatePresence>
        {scorePops.map(({ key, rect }) => (
          <motion.div
            key={key}
            initial={{ opacity: 1, y: 0, scale: 0.8 }}
            animate={{ opacity: 0, y: -28, scale: 1.25 }}
            transition={{ duration: 0.75, ease: 'easeOut' }}
            className="fixed pointer-events-none z-50 font-display font-extrabold text-rebel-coral text-lg drop-shadow-[0_1px_0_#262322]"
            style={{
              left: rect.left + rect.width / 2 - 12,
              top: rect.top - 6,
            }}
          >
            +1
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Camada de voo em arco parabólico */}
      <BirdFlightOverlay
        flights={flights}
        onTakeoff={handleTakeoff}
        onLand={handleBirdLand}
        onAllLanded={handleAllLanded}
      />
    </div>
  );
};
