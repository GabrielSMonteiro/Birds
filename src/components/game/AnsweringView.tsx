import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  FastForward,
  RotateCcw,
  RefreshCw,
  Check,
  AlertCircle,
  Loader2,
  Feather,
  Users,
  EyeOff,
} from 'lucide-react';
import { CentralNest } from './CentralNest';
import { QuestionCard } from './QuestionCard';
import { AnswerSlate } from './AnswerSlate';
import { PlayerSeat } from './PlayerSeat';
import {
  RoundModifierBanner,
  SecretAuthorBadge,
  SuddenDeathBanner,
} from './RoundModifierBanner';
import { TactileCard } from '../ui/TactileCard';
import { SoundToggle } from '../ui/SoundToggle';
import { HowToPlayButton } from '../ui/HowToPlayModal';
import { LeaveRoomButton } from '../ui/LeaveRoomButton';
import { useRoundTimer } from '../../hooks/useRoundTimer';
import {
  playCardFlip,
  playPop,
  playPrankFlip,
  playSpecialRoundAlert,
  playSuddenDeathBell,
  playTick,
} from '../../utils/sound';
import {
  advanceToGrouping,
  returnToLobby,
  submitAnswer,
  swapRoundQuestion,
} from '../../services/gameActions';
import { isBotPlayer } from '../../utils/bots';
import { PRANK_FLIP_DURATION_MS, type PlayerMemeVisual } from '../../utils/chaosEngine';
import type { ImpostorRoundPayload, LeaderPrankPayload } from '../../hooks/useRoomReactions';
import type { PlayerStatusBadge } from '../../utils/playerMood';
import type { Answer, Player, Room, Round } from '../../types/game';

interface AnsweringViewProps {
  room: Room;
  players: Player[];
  currentPlayer: Player;
  currentRound: Round | null;
  answers: Answer[];
  onlineTokens: Set<string>;
  playerStatusBadges?: Record<string, PlayerStatusBadge>;
  playerMemeVisuals?: Record<string, PlayerMemeVisual>;
  activeLeaderPrank?: LeaderPrankPayload | null;
  activeImpostorRound?: ImpostorRoundPayload | null;
  isDisguisedRound?: boolean;
  onAnswerSaved: (saved: Answer) => void;
  onAllInUsed?: () => void;
  onQuestionSwapped?: () => void;
  onLeaveRoom: () => Promise<void>;
  onRoundOptimisticUpdate?: (round: Round) => void;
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

export const AnsweringView: React.FC<AnsweringViewProps> = ({
  room,
  players,
  currentPlayer,
  currentRound,
  answers,
  onlineTokens,
  playerStatusBadges = {},
  playerMemeVisuals = {},
  activeLeaderPrank = null,
  activeImpostorRound = null,
  isDisguisedRound = false,
  onAnswerSaved,
  onAllInUsed,
  onQuestionSwapped,
  onLeaveRoom,
  onRoundOptimisticUpdate,
  onRoomOptimisticUpdate,
}) => {
  const isDesktop = useIsDesktop();
  const isHost = room.host_token === currentPlayer.player_token;

  const [isEditing, setIsEditing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEndingEarly, setIsEndingEarly] = useState(false);
  const [isSwappingQuestion, setIsSwappingQuestion] = useState(false);
  const [hasSwappedThisRound, setHasSwappedThisRound] = useState(false);
  const [confirmLobby, setConfirmLobby] = useState(false);
  const [prankSecondsLeft, setPrankSecondsLeft] = useState(0);
  const playedPrankIdRef = useRef<string | null>(null);

  const isPrankDeferredByFastWind = Boolean(
    activeLeaderPrank &&
      currentRound &&
      activeLeaderPrank.targetPlayerId === currentPlayer.id &&
      activeLeaderPrank.forRoundNumber === currentRound.round_number &&
      currentRound.modifier === 'fast_wind'
  );

  const isPrankActiveForMe = Boolean(
    activeLeaderPrank &&
      currentRound &&
      activeLeaderPrank.targetPlayerId === currentPlayer.id &&
      activeLeaderPrank.forRoundNumber === currentRound.round_number &&
      currentRound.modifier !== 'fast_wind'
  );

  useEffect(() => {
    if (!isPrankActiveForMe || !activeLeaderPrank) {
      setPrankSecondsLeft(0);
      return;
    }
    if (playedPrankIdRef.current === activeLeaderPrank.id) return;
    playedPrankIdRef.current = activeLeaderPrank.id;
    playPrankFlip();
    const totalSec = Math.ceil(PRANK_FLIP_DURATION_MS / 1000);
    setPrankSecondsLeft(totalSec);

    const interval = window.setInterval(() => {
      setPrankSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isPrankActiveForMe, activeLeaderPrank]);

  const effectiveQuestionText = useMemo(() => {
    if (!currentRound) return '';
    if (
      activeImpostorRound &&
      activeImpostorRound.roundNumber === currentRound.round_number &&
      activeImpostorRound.impostorPlayerId === currentPlayer.id
    ) {
      return activeImpostorRound.impostorQuestionText;
    }
    return currentRound.question_text;
  }, [currentRound, activeImpostorRound, currentPlayer.id]);
  const [isReturningLobby, setIsReturningLobby] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const advancingRoundIdRef = useRef<string | null>(null);
  const flippedRoundIdRef = useRef<string | null>(null);
  const lastTickSecondRef = useRef<number | null>(null);

  // Privacidade: durante ANSWERING, lemos apenas a própria resposta e um Set booleano de quem já respondeu
  const myAnswer = useMemo(
    () => answers.find((a) => a.player_id === currentPlayer.id) ?? null,
    [answers, currentPlayer.id]
  );

  const answeredPlayerIds = useMemo(() => {
    const validIds = new Set(players.map((p) => p.id));
    const set = new Set<string>();
    answers.forEach((a) => {
      if (validIds.has(a.player_id)) {
        set.add(a.player_id);
      }
    });
    return set;
  }, [answers, players]);

  const answeredCount = answeredPlayerIds.size;
  const allAnswered = players.length > 0 && answeredCount >= players.length;

  const roundModifier = currentRound?.modifier ?? 'normal';
  const effectiveTimerSeconds =
    roundModifier === 'fast_wind' ? 12 : room.timer_seconds;
  const isSuddenDeath = Boolean(
    currentRound &&
      ((room.mode === 'POOL' && room.birds_pool <= 0) ||
        (room.mode === 'ROUNDS' && currentRound.round_number > room.total_rounds))
  );
  const canUseAllIn = Boolean(
    !isSuddenDeath && !currentPlayer.all_in_used && !myAnswer?.is_all_in
  );

  const timer = useRoundTimer(currentRound?.ends_at ?? null, effectiveTimerSeconds);

  // Reseta estado de edição ao iniciar nova rodada e toca som de carta / alerta especial
  useEffect(() => {
    setIsEditing(false);
    setErrorMsg(null);
    setConfirmLobby(false);
    setHasSwappedThisRound(false);
    lastTickSecondRef.current = null;

    if (currentRound?.id && flippedRoundIdRef.current !== currentRound.id) {
      flippedRoundIdRef.current = currentRound.id;
      if (isSuddenDeath) {
        playSuddenDeathBell();
      } else if (currentRound.modifier && currentRound.modifier !== 'normal') {
        playSpecialRoundAlert(currentRound.modifier);
      } else {
        playCardFlip();
      }
    }
  }, [currentRound?.id, currentRound?.modifier, isSuddenDeath]);

  // Tic-tac nos últimos 5 segundos do cronômetro
  useEffect(() => {
    if (
      currentRound &&
      !allAnswered &&
      timer.secondsLeft > 0 &&
      timer.secondsLeft <= 5 &&
      lastTickSecondRef.current !== timer.secondsLeft
    ) {
      lastTickSecondRef.current = timer.secondsLeft;
      playTick();
    }
  }, [currentRound, allAnswered, timer.secondsLeft]);

  // Avanço automático controlado exclusivamente pelo Host
  useEffect(() => {
    if (!isHost || room.status !== 'ANSWERING' || !currentRound) return;
    if (currentRound.round_number !== room.current_round) return;
    if (advancingRoundIdRef.current === currentRound.id) return;

    const shouldAdvanceAllReady = allAnswered;
    const shouldAdvanceExpired = timer.isExpired;

    if (!shouldAdvanceAllReady && !shouldAdvanceExpired) return;

    const delayMs = shouldAdvanceAllReady ? 700 : 400;
    const targetRoundId = currentRound.id;

    const timeoutId = window.setTimeout(async () => {
      if (advancingRoundIdRef.current === targetRoundId) return;
      advancingRoundIdRef.current = targetRoundId;
      try {
        await advanceToGrouping(room.id, targetRoundId);
        onRoomOptimisticUpdate({ status: 'GROUPING' });
      } catch (err) {
        advancingRoundIdRef.current = null;
        console.error('Erro ao avançar rodada:', err);
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    isHost,
    room.id,
    room.status,
    room.current_round,
    currentRound,
    allAnswered,
    timer.isExpired,
    onRoomOptimisticUpdate,
  ]);

  const handleSubmitAnswer = async (text: string, isAllIn: boolean) => {
    if (!currentRound || isSubmitting || timer.isExpired) return;
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const saved = await submitAnswer(
        currentRound.id,
        currentPlayer.id,
        text,
        isAllIn
      );
      playPop();
      onAnswerSaved(saved);
      if (isAllIn) {
        onAllInUsed?.();
      }
      setIsEditing(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar resposta.';
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEndTimeEarly = async () => {
    if (!isHost || isEndingEarly || !currentRound) return;
    setIsEndingEarly(true);
    setErrorMsg(null);
    try {
      advancingRoundIdRef.current = currentRound.id;
      await advanceToGrouping(room.id, currentRound.id);
      onRoomOptimisticUpdate({ status: 'GROUPING' });
    } catch (err) {
      advancingRoundIdRef.current = null;
      const msg = err instanceof Error ? err.message : 'Erro ao encerrar o tempo.';
      setErrorMsg(msg);
    } finally {
      setIsEndingEarly(false);
    }
  };

  const handleReturnToLobby = async () => {
    if (!isHost || isReturningLobby) return;
    setIsReturningLobby(true);
    setErrorMsg(null);
    try {
      await returnToLobby(room.id);
      onRoomOptimisticUpdate({ status: 'LOBBY', current_round: 0 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao voltar para o Lobby.';
      setErrorMsg(msg);
      setIsReturningLobby(false);
    }
  };

  const canSwapQuestion = Boolean(
    isHost &&
      currentRound &&
      answeredCount === 0 &&
      !isSuddenDeath &&
      !hasSwappedThisRound &&
      !timer.isExpired
  );

  const handleSwapQuestion = async () => {
    if (!canSwapQuestion || !currentRound || isSwappingQuestion) return;
    setIsSwappingQuestion(true);
    setErrorMsg(null);
    try {
      const { round: swappedRound, room: updatedRoom } = await swapRoundQuestion(
        room,
        currentRound,
        players
      );
      playCardFlip();
      setHasSwappedThisRound(true);
      onQuestionSwapped?.();
      onRoundOptimisticUpdate?.(swappedRound);
      onRoomOptimisticUpdate({ used_question_ids: updatedRoom.used_question_ids });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao trocar a carta.';
      setErrorMsg(msg);
    } finally {
      setIsSwappingQuestion(false);
    }
  };

  // Enquanto a rodada recém-criada carrega do banco
  if (!currentRound) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-4">
        <TactileCard className="p-6 max-w-xs w-full flex flex-col items-center gap-3 text-center">
          <Loader2 size={28} className="animate-spin text-nest" />
          <p className="font-display font-bold text-base text-ink">
            Abrindo carta da Rodada {room.current_round || 1}...
          </p>
        </TactileCard>
      </div>
    );
  }

  const splitIdx = Math.ceil(players.length / 2);
  const leftPlayers = players.slice(0, splitIdx);
  const rightPlayers = players.slice(splitIdx);
  const lockedText = !isEditing && myAnswer ? myAnswer.raw_text : null;

  return (
    <div className="min-h-[100dvh] flex flex-col bg-paper overflow-x-hidden">
      {/* Cabeçalho da Rodada */}
      <header className="w-full bg-surface border-b-2 border-ink shadow-hard-xs sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
          {/* Badges de Rodada + Progresso */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 bg-nest text-ink border-2 border-ink rounded-full shadow-hard-xs font-display font-extrabold text-xs shrink-0">
              <Feather size={12} strokeWidth={2.5} />
              <span>
                Rodada {room.current_round}
                {room.mode === 'ROUNDS' ? ` / ${room.total_rounds}` : ''}
              </span>
            </span>

            <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 bg-sand border-2 border-ink rounded-full font-display font-bold text-xs text-ink tabular-nums shrink-0">
              <Users size={12} className="text-flow-green" />
              <span>
                {answeredCount}/{players.length}
                <span className="hidden sm:inline"> prontos</span>
              </span>
            </span>

            {!isDesktop && room.mode === 'POOL' && (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-surface border border-ink rounded-full font-display font-bold text-[11px] text-ink-muted tabular-nums shrink-0">
                Ninho: {room.birds_pool}
              </span>
            )}
          </div>

          {/* Controles discretos do Host + Utilitários */}
          <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-1.5 max-w-full ml-auto">
            {isHost && (
              <>
                <button
                  type="button"
                  onClick={handleEndTimeEarly}
                  disabled={isEndingEarly || allAnswered}
                  title="Encerrar tempo e revelar respostas agora"
                  className="inline-flex items-center gap-1 h-8 sm:h-9 px-2 sm:px-2.5 rounded-btn bg-surface hover:bg-nest/30 text-ink border-2 border-ink shadow-hard-xs active:translate-y-[2px] active:shadow-none font-display font-bold text-[11px] transition-all cursor-pointer touch-manipulation disabled:opacity-45 disabled:pointer-events-none shrink-0"
                >
                  {isEndingEarly ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <FastForward size={12} />
                  )}
                  <span>
                    Encerrar<span className="hidden sm:inline"> tempo</span>
                  </span>
                </button>

                {confirmLobby ? (
                  <div className="inline-flex items-center gap-1 h-8 sm:h-9 px-2 rounded-btn bg-rebel-coral-soft border-2 border-rebel-coral text-[11px] font-display font-bold text-ink shrink-0">
                    <span>Lobby?</span>
                    <button
                      type="button"
                      onClick={handleReturnToLobby}
                      disabled={isReturningLobby}
                      className="px-1.5 py-0.5 bg-rebel-coral text-white rounded border border-ink cursor-pointer"
                    >
                      {isReturningLobby ? '...' : 'Sim'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmLobby(false)}
                      className="px-1.5 py-0.5 bg-surface text-ink rounded border border-ink cursor-pointer"
                    >
                      Não
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmLobby(true)}
                    title="Voltar para o Lobby"
                    aria-label="Voltar para o Lobby"
                    className="inline-flex items-center justify-center gap-1 h-8 w-8 sm:h-9 sm:w-auto sm:px-2 rounded-btn bg-surface hover:bg-nest/30 text-ink-muted hover:text-ink border-2 border-ink shadow-hard-xs active:translate-y-[2px] active:shadow-none font-display font-bold text-[11px] transition-all cursor-pointer touch-manipulation shrink-0"
                  >
                    <RotateCcw size={13} />
                    <span className="hidden sm:inline">Lobby</span>
                  </button>
                )}
              </>
            )}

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

      {/* ================================================================
          MESA DESKTOP (>= 768px): colunas laterais + centro
          ================================================================ */}
      {isDesktop ? (
        <div className="flex flex-1 gap-4 p-4 max-w-6xl w-full mx-auto items-center">
          {/* Coluna Esquerda */}
          <div className="flex flex-col gap-2 w-36 shrink-0 justify-center">
            {leftPlayers.map((p) => {
              const mood = playerStatusBadges[p.id];
              return (
                <PlayerSeat
                  key={p.id}
                  player={{
                    id: p.id,
                    name: p.name,
                    birdId: p.avatar_bird,
                    birdCount: p.birds_count,
                    isHost: p.player_token === room.host_token,
                    isReady: answeredPlayerIds.has(p.id),
                    isConnected: p.is_connected,
                    isLeader: mood?.isLeader,
                    isLastPlace: mood?.isLastPlace,
                    hasHotStreak: mood?.hasHotStreak,
                    streakCount: mood?.streak,
                    memeVisual: playerMemeVisuals[p.id],
                  }}
                  isCurrentPlayer={p.id === currentPlayer.id}
                  isOnline={p.id === currentPlayer.id || isBotPlayer(p) || onlineTokens.has(p.player_token)}
                />
              );
            })}
          </div>

          {/* Centro: Ninho + Banners + Pergunta + Lousinha */}
          <div className="flex-1 flex flex-col items-center justify-center gap-3.5 min-w-0">
            <CentralNest
              birdCount={room.birds_pool}
              totalPlayers={players.length}
              mode={room.mode}
              roundNumber={room.current_round}
              totalRounds={room.total_rounds}
              modifier={roundModifier}
            />

            {(isSuddenDeath || roundModifier !== 'normal' || currentRound.author_name || isDisguisedRound) && (
              <div className="w-full max-w-md flex flex-col items-center gap-1.5">
                {isSuddenDeath && <SuddenDeathBanner compact />}
                <RoundModifierBanner
                  modifier={roundModifier}
                  forbiddenWord={currentRound.forbidden_word}
                  compact
                />
                {isDisguisedRound && (
                  <div className="w-full rounded-btn border-2 border-ink bg-sand shadow-hard-xs px-3 py-1.5 flex items-center justify-center gap-2 text-center text-xs font-display font-extrabold text-ink">
                    <EyeOff size={14} className="shrink-0 text-sky" strokeWidth={2.6} />
                    <span>Bando Disfarçado: as identidades ficarão ocultas no julgamento!</span>
                  </div>
                )}
                <SecretAuthorBadge authorName={currentRound.author_name} revealed={false} />
              </div>
            )}

            {prankSecondsLeft > 0 && activeLeaderPrank && (
              <div className="px-3 py-1 rounded-full bg-rebel-coral-soft border-2 border-rebel-coral text-xs font-display font-extrabold text-ink shadow-hard-xs">
                Susto de {activeLeaderPrank.fromName}! Desvirando em {prankSecondsLeft}s...
              </div>
            )}
            {isPrankDeferredByFastWind && (
              <div className="px-3 py-1 rounded-full bg-sky/15 border border-sky text-xs font-display font-bold text-ink">
                Susto adiado por causa do Vento Forte (12s) — vale na próxima rodada!
              </div>
            )}

            <motion.div
              animate={{ rotate: prankSecondsLeft > 0 ? 180 : 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 20 }}
              className="w-full flex justify-center"
            >
              <QuestionCard
                question={effectiveQuestionText}
                category={currentRound.question_category}
                durationSeconds={effectiveTimerSeconds}
                endsAt={currentRound.ends_at}
                round={currentRound.round_number}
                totalRounds={room.mode === 'ROUNDS' ? room.total_rounds : undefined}
                timer={timer}
              />
            </motion.div>

            {canSwapQuestion && (
              <button
                type="button"
                onClick={handleSwapQuestion}
                disabled={isSwappingQuestion}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface hover:bg-sand text-ink-muted hover:text-ink border border-sepia/50 shadow-hard-xs font-display font-bold text-[11px] transition-all cursor-pointer touch-manipulation disabled:opacity-50"
              >
                {isSwappingQuestion ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <RefreshCw size={12} />
                )}
                <span>Trocar carta</span>
              </button>
            )}

            <AnswerSlate
              resetKey={currentRound.id}
              onSubmit={handleSubmitAnswer}
              lockedAnswer={lockedText}
              lockedAllIn={Boolean(myAnswer?.is_all_in)}
              canUseAllIn={canUseAllIn}
              forbiddenWord={currentRound.forbidden_word}
              onUnlock={() => setIsEditing(true)}
              canEdit={!allAnswered && !timer.isExpired}
              timeUp={timer.isExpired}
              isSubmitting={isSubmitting}
            />

            {allAnswered && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-flow-green-soft border-2 border-flow-green rounded-full text-xs font-display font-bold text-flow-green">
                <Check size={14} strokeWidth={3} />
                <span>Todo o bando respondeu! Revelando galhos...</span>
              </div>
            )}
          </div>

          {/* Coluna Direita */}
          <div className="flex flex-col gap-2 w-36 shrink-0 justify-center">
            {rightPlayers.map((p) => {
              const mood = playerStatusBadges[p.id];
              return (
                <PlayerSeat
                  key={p.id}
                  player={{
                    id: p.id,
                    name: p.name,
                    birdId: p.avatar_bird,
                    birdCount: p.birds_count,
                    isHost: p.player_token === room.host_token,
                    isReady: answeredPlayerIds.has(p.id),
                    isConnected: p.is_connected,
                    isLeader: mood?.isLeader,
                    isLastPlace: mood?.isLastPlace,
                    hasHotStreak: mood?.hasHotStreak,
                    streakCount: mood?.streak,
                    memeVisual: playerMemeVisuals[p.id],
                  }}
                  isCurrentPlayer={p.id === currentPlayer.id}
                  isOnline={p.id === currentPlayer.id || isBotPlayer(p) || onlineTokens.has(p.player_token)}
                />
              );
            })}
          </div>
        </div>
      ) : (
        /* ================================================================
           MESA MOBILE (< 768px): grade compacta no topo + Carta + Lousinha
           ================================================================ */
        <div className="flex-1 flex flex-col gap-2.5 px-2.5 py-2.5 pb-6">
          {/* Grade compacta dos jogadores no topo (cabendo até 12 em 360px sem estourar) */}
          <div
            className={[
              'grid gap-1',
              players.length <= 6 ? 'grid-cols-3' : 'grid-cols-4',
              players.length > 8 ? 'max-h-[30dvh] overflow-y-auto scrollbar-hide' : '',
            ].join(' ')}
          >
            {players.map((p) => {
              const mood = playerStatusBadges[p.id];
              return (
                <PlayerSeat
                  key={p.id}
                  player={{
                    id: p.id,
                    name: p.name,
                    birdId: p.avatar_bird,
                    birdCount: p.birds_count,
                    isHost: p.player_token === room.host_token,
                    isReady: answeredPlayerIds.has(p.id),
                    isConnected: p.is_connected,
                    isLeader: mood?.isLeader,
                    isLastPlace: mood?.isLastPlace,
                    hasHotStreak: mood?.hasHotStreak,
                    streakCount: mood?.streak,
                    memeVisual: playerMemeVisuals[p.id],
                  }}
                  compact
                  isCurrentPlayer={p.id === currentPlayer.id}
                  isOnline={p.id === currentPlayer.id || isBotPlayer(p) || onlineTokens.has(p.player_token)}
                />
              );
            })}
          </div>

          {/* Banners de Rodada Especial / Pergunta Secreta / Desempate (Mobile) */}
          {(isSuddenDeath || roundModifier !== 'normal' || currentRound.author_name || isDisguisedRound) && (
            <div className="w-full max-w-md mx-auto flex flex-col items-center gap-1.5">
              {isSuddenDeath && <SuddenDeathBanner compact />}
              <RoundModifierBanner
                modifier={roundModifier}
                forbiddenWord={currentRound.forbidden_word}
                compact
              />
              {isDisguisedRound && (
                <div className="w-full rounded-btn border-2 border-ink bg-sand shadow-hard-xs px-2.5 py-1.5 flex items-center justify-center gap-1.5 text-center text-[11px] font-display font-extrabold text-ink">
                  <EyeOff size={13} className="shrink-0 text-sky" strokeWidth={2.6} />
                  <span>Bando Disfarçado: identidades ocultas no julgamento!</span>
                </div>
              )}
              <SecretAuthorBadge authorName={currentRound.author_name} revealed={false} />
            </div>
          )}

          {prankSecondsLeft > 0 && activeLeaderPrank && (
            <div className="mx-auto px-3 py-1 rounded-full bg-rebel-coral-soft border-2 border-rebel-coral text-[11px] font-display font-extrabold text-ink shadow-hard-xs text-center">
              Susto de {activeLeaderPrank.fromName}! Desvirando em {prankSecondsLeft}s...
            </div>
          )}
          {isPrankDeferredByFastWind && (
            <div className="mx-auto px-3 py-1 rounded-full bg-sky/15 border border-sky text-[11px] font-display font-bold text-ink text-center">
              Susto adiado por causa do Vento Forte (12s) — vale na próxima!
            </div>
          )}

          {/* Carta de Pergunta */}
          <motion.div
            animate={{ rotate: prankSecondsLeft > 0 ? 180 : 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 20 }}
            className="w-full flex justify-center"
          >
            <QuestionCard
              question={effectiveQuestionText}
              category={currentRound.question_category}
              durationSeconds={effectiveTimerSeconds}
              endsAt={currentRound.ends_at}
              round={currentRound.round_number}
              totalRounds={room.mode === 'ROUNDS' ? room.total_rounds : undefined}
              timer={timer}
            />
          </motion.div>

          {canSwapQuestion && (
            <button
              type="button"
              onClick={handleSwapQuestion}
              disabled={isSwappingQuestion}
              className="mx-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface hover:bg-sand text-ink-muted hover:text-ink border border-sepia/50 shadow-hard-xs font-display font-bold text-[11px] transition-all cursor-pointer touch-manipulation disabled:opacity-50"
            >
              {isSwappingQuestion ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <RefreshCw size={12} />
              )}
              <span>Trocar carta</span>
            </button>
          )}

          {/* Lousinha do Jogador — acessível acima do teclado virtual */}
          <AnswerSlate
            resetKey={currentRound.id}
            onSubmit={handleSubmitAnswer}
            lockedAnswer={lockedText}
            lockedAllIn={Boolean(myAnswer?.is_all_in)}
            canUseAllIn={canUseAllIn}
            forbiddenWord={currentRound.forbidden_word}
            onUnlock={() => setIsEditing(true)}
            canEdit={!allAnswered && !timer.isExpired}
            timeUp={timer.isExpired}
            isSubmitting={isSubmitting}
          />

          {allAnswered && (
            <div className="mx-auto inline-flex items-center gap-1.5 px-3 py-1.5 bg-flow-green-soft border-2 border-flow-green rounded-full text-xs font-display font-bold text-flow-green">
              <Check size={14} strokeWidth={3} />
              <span>Todo o bando respondeu! Revelando...</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
