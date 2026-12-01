import React, { useEffect, useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import { Clock, Check, Users, Feather, Loader2 } from 'lucide-react';
import { TactileCard } from '../ui/TactileCard';
import { BirdAvatar } from '../birds/BirdAvatar';
import { CentralNest } from '../game/CentralNest';
import {
  RoundModifierBanner,
  SecretAuthorBadge,
  SuddenDeathBanner,
} from '../game/RoundModifierBanner';
import { useRoundTimer } from '../../hooks/useRoundTimer';
import { isSuddenDeathRound } from '../../utils/forbiddenWords';
import {
  playCardFlip,
  playSpecialRoundAlert,
  playSuddenDeathBell,
  playTick,
} from '../../utils/sound';
import type { PlayerStatusBadge } from '../../utils/playerMood';
import type { Answer, Player, Room, Round } from '../../types/game';

interface TvAnsweringViewProps {
  room: Room;
  players: Player[];
  currentRound: Round | null;
  answers: Answer[];
  playerStatusBadges: Record<string, PlayerStatusBadge>;
  onUrgentChange?: (isUrgent: boolean) => void;
}

export const TvAnsweringView: React.FC<TvAnsweringViewProps> = ({
  room,
  players,
  currentRound,
  answers,
  playerStatusBadges,
  onUrgentChange,
}) => {
  const flippedRoundIdRef = useRef<string | null>(null);
  const lastTickSecondRef = useRef<number | null>(null);

  const answeredPlayerIds = useMemo(() => {
    const validIds = new Set(players.map((p) => p.id));
    const set = new Set<string>();
    answers.forEach((a) => {
      if (validIds.has(a.player_id)) set.add(a.player_id);
    });
    return set;
  }, [answers, players]);

  const answeredCount = answeredPlayerIds.size;
  const allAnswered = players.length > 0 && answeredCount >= players.length;

  const roundModifier = currentRound?.modifier ?? 'normal';
  const isSuddenDeath = isSuddenDeathRound(room, currentRound?.round_number);
  const effectiveTimerSeconds =
    roundModifier === 'fast_wind' ? 12 : room.timer_seconds;
  const timer = useRoundTimer(currentRound?.ends_at ?? null, effectiveTimerSeconds);

  useEffect(() => {
    lastTickSecondRef.current = null;
    if (currentRound?.id && flippedRoundIdRef.current !== currentRound.id) {
      flippedRoundIdRef.current = currentRound.id;
      if (isSuddenDeath) {
        playSuddenDeathBell();
      } else if (currentRound.modifier && currentRound.modifier !== 'normal') {
        playSpecialRoundAlert();
      } else {
        playCardFlip();
      }
    }
  }, [currentRound?.id, currentRound?.modifier, isSuddenDeath]);

  useEffect(() => {
    if (!onUrgentChange) return;
    const urgent = Boolean(
      currentRound && !allAnswered && timer.secondsLeft > 0 && timer.secondsLeft <= 10
    );
    onUrgentChange(urgent);
    return () => onUrgentChange(false);
  }, [currentRound, allAnswered, timer.secondsLeft, onUrgentChange]);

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

  if (!currentRound) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-6">
        <TactileCard className="p-8 flex flex-col items-center gap-4 text-center max-w-md w-full">
          <Loader2 size={36} className="animate-spin text-nest" />
          <p className="font-display font-extrabold text-2xl text-ink">
            Abrindo carta da Rodada {room.current_round || 1}...
          </p>
        </TactileCard>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col justify-between px-6 lg:px-10 py-14 gap-5 max-w-7xl mx-auto w-full">
      {/* TOPO: Rodada + Modificador Especial + Pergunta Gigante */}
      <div className="flex flex-col items-center gap-3">
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 bg-nest text-[#262322] border-2 border-ink rounded-full shadow-hard-xs font-display font-extrabold text-sm">
            <Feather size={14} strokeWidth={2.5} />
            <span>
              Rodada {currentRound.round_number}
              {room.mode === 'ROUNDS' ? ` / ${room.total_rounds}` : ''}
            </span>
          </span>

          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 bg-sky text-white border-2 border-ink rounded-full shadow-hard-xs font-display font-bold text-sm uppercase tracking-wide">
            {currentRound.question_category}
          </span>

          <SecretAuthorBadge authorName={currentRound.author_name} revealed={false} />
        </div>

        <div className="w-full max-w-3xl space-y-2">
          {isSuddenDeath && <SuddenDeathBanner />}
          <RoundModifierBanner
            modifier={roundModifier}
            forbiddenWord={currentRound.forbidden_word}
          />
        </div>

        <motion.div
          key={currentRound.id}
          initial={{ scale: 0.94, opacity: 0, y: -12 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 240, damping: 22 }}
          className="w-full max-w-4xl"
        >
          <TactileCard className="px-8 py-7 lg:px-12 lg:py-9 text-center" size="lg">
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl lg:text-5xl text-ink leading-tight tracking-tight">
              {currentRound.question_text}
            </h1>
          </TactileCard>
        </motion.div>
      </div>

      {/* MEIO: Cronômetro Gigante + Ninho Central */}
      <div className="flex flex-wrap items-center justify-center gap-8 lg:gap-14">
        <TactileCard className="px-8 py-5 min-w-[290px] sm:min-w-[360px] space-y-3" size="md">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Clock
                size={24}
                className={
                  timer.isUrgent ? 'text-rebel-coral animate-pulse' : 'text-ink-muted'
                }
              />
              <span className="font-display font-bold text-base text-ink-muted">
                {allAnswered
                  ? 'Todos responderam!'
                  : timer.secondsLeft === 0
                  ? 'Tempo esgotado!'
                  : roundModifier === 'fast_wind'
                  ? 'Vento Forte!'
                  : 'Tempo restante'}
              </span>
            </div>

            <motion.span
              animate={timer.isUrgent && !allAnswered ? { scale: [1, 1.12, 1] } : {}}
              transition={{ duration: 0.5, repeat: Infinity }}
              className={[
                'font-display font-extrabold text-5xl lg:text-6xl tabular-nums leading-none',
                timer.isUrgent ? 'text-rebel-coral' : 'text-ink',
              ].join(' ')}
            >
              {timer.secondsLeft}s
            </motion.span>
          </div>

          <div className="h-4 bg-ink/10 rounded-full overflow-hidden border-2 border-ink/30">
            <motion.div
              className={`h-full rounded-full ${
                timer.isUrgent ? 'bg-rebel-coral' : 'bg-flow-green'
              }`}
              animate={{ width: `${timer.progress}%` }}
              transition={{ duration: 0.2, ease: 'linear' }}
            />
          </div>

          <div className="flex items-center justify-center gap-2 text-sm font-display font-bold text-ink">
            <Users size={16} className="text-flow-green" />
            <span className="tabular-nums">
              {answeredCount} / {players.length} prontos na mesa
            </span>
          </div>
        </TactileCard>

        <div className="scale-110">
          <CentralNest birdCount={room.birds_pool} totalPlayers={players.length} />
        </div>
      </div>

      {/* BASE: Grade horizontal de todos os jogadores (Pensando... vs Pronto!) */}
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
        {players.map((p) => {
          const isReady = answeredPlayerIds.has(p.id);
          const mood = playerStatusBadges[p.id];

          return (
            <motion.div
              key={p.id}
              data-player-seat-id={p.id}
              layout
              className={[
                'flex flex-col items-center gap-1.5 p-3 rounded-card border-2 shadow-hard transition-colors',
                isReady
                  ? 'bg-flow-green-soft border-flow-green'
                  : 'bg-surface border-ink',
              ].join(' ')}
            >
              <BirdAvatar
                birdId={p.avatar_bird}
                size="md"
                birdCount={p.birds_count}
                isHost={p.player_token === room.host_token}
                isLeader={mood?.isLeader}
                isLastPlace={mood?.isLastPlace}
                hasHotStreak={mood?.hasHotStreak}
                streakCount={mood?.streak}
              />

              <span className="font-display font-extrabold text-sm text-ink truncate max-w-full">
                {p.name}
              </span>

              <span
                className={[
                  'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-display font-bold',
                  isReady
                    ? 'bg-flow-green text-white border-ink'
                    : 'bg-sand text-ink-muted border-sepia/40',
                ].join(' ')}
              >
                {isReady ? (
                  <>
                    <Check size={12} strokeWidth={3} />
                    <span>Pronto!</span>
                  </>
                ) : (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-ink-muted animate-pulse" />
                    <span>Pensando...</span>
                  </>
                )}
              </span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};
