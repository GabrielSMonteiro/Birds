import React from 'react';
import { motion } from 'framer-motion';
import { Clock, Lightbulb } from 'lucide-react';
import { useRoundTimer, type RoundTimerState } from '../../hooks/useRoundTimer';

interface QuestionCardProps {
  question: string;
  category: string;
  durationSeconds: number;
  /** Timestamp ISO quando o cronômetro termina (sincronizado) */
  endsAt?: string | null;
  /** Rodada atual */
  round?: number;
  /** Total de rodadas (quando modo ROUNDS) */
  totalRounds?: number;
  /** Permite compartilhar o estado do hook useRoundTimer já calculado no pai */
  timer?: RoundTimerState;
}

/** Carta física levemente inclinada com carimbo de categoria e barra de cronômetro */
export const QuestionCard: React.FC<QuestionCardProps> = ({
  question,
  category,
  durationSeconds,
  endsAt = null,
  round,
  totalRounds,
  timer: externalTimer,
}) => {
  const internalTimer = useRoundTimer(externalTimer ? null : endsAt, durationSeconds);
  const { secondsLeft, progress, isUrgent } = externalTimer ?? internalTimer;

  return (
    <motion.div
      key={question}
      initial={{ rotateZ: -1, scale: 0.95, opacity: 0, y: -10 }}
      animate={{ rotateZ: -1, scale: 1, opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
      className="relative w-full max-w-md mx-auto"
      style={{ transformOrigin: 'center center' }}
    >
      {/* Carta física */}
      <div className="bg-surface border-2 border-ink rounded-card shadow-hard-lg overflow-hidden">
        {/* Topo — carimbo da categoria e rodada */}
        <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2 pr-8">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-sky text-white rounded-full border border-ink shadow-hard-xs text-[11px] font-display font-bold uppercase tracking-wide truncate max-w-[70%]">
            <span className="w-1.5 h-1.5 rounded-full bg-white opacity-75 shrink-0" />
            <span className="truncate">{category}</span>
          </div>
          {round !== undefined && (
            <span className="text-xs font-display font-bold text-ink-muted shrink-0">
              Rodada {round}
              {totalRounds !== undefined ? ` / ${totalRounds}` : ''}
            </span>
          )}
        </div>

        {/* Pergunta */}
        <div className="px-5 pb-4 pt-1.5">
          <p className="font-display font-extrabold text-xl sm:text-2xl leading-snug text-ink tracking-tight">
            {question}
          </p>
          <p className="mt-2 text-xs font-sans text-ink-muted flex items-center gap-1.5">
            <Lightbulb size={13} className="text-nest shrink-0" />
            <span>
              Escreva o que a <strong className="text-ink">maioria</strong> vai responder!
            </span>
          </p>
        </div>

        {/* Barra de cronômetro */}
        <div className="border-t-2 border-ink bg-sand px-4 py-2.5">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-1.5">
              <Clock
                size={13}
                className={isUrgent ? 'text-rebel-coral animate-pulse' : 'text-ink-muted'}
              />
              <span className="text-[11px] font-sans font-semibold text-ink-muted">
                {secondsLeft === 0 ? 'Tempo esgotado!' : 'Tempo restante'}
              </span>
            </div>
            <span
              className={`font-display font-extrabold text-sm tabular-nums ${
                isUrgent ? 'text-rebel-coral' : 'text-ink'
              }`}
            >
              {secondsLeft}s
            </span>
          </div>
          <div className="h-2.5 bg-ink/10 rounded-full overflow-hidden border border-ink/30">
            <motion.div
              className={`h-full rounded-full ${isUrgent ? 'bg-rebel-coral' : 'bg-flow-green'}`}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.2, ease: 'linear' }}
            />
          </div>
        </div>
      </div>

      {/* Detalhe de dobra de papel no canto superior direito */}
      <div
        className="absolute top-0 right-0 w-5 h-5 bg-sand border-l-2 border-b-2 border-ink pointer-events-none"
        style={{ borderRadius: '0 0.75rem 0 0.5rem' }}
      />
    </motion.div>
  );
};
