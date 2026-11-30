import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, Lightbulb } from 'lucide-react';

interface QuestionCardProps {
  question: string;
  category: string;
  durationSeconds: number;
  /** Timestamp ISO quando o cronômetro termina (sincronizado) */
  endsAt?: string;
  /** Rodada atual */
  round?: number;
}

/** Carta física levemente inclinada com carimbo de categoria e barra de cronômetro */
export const QuestionCard: React.FC<QuestionCardProps> = ({
  question,
  category,
  durationSeconds,
  endsAt,
  round,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(durationSeconds);

  useEffect(() => {
    setSecondsLeft(durationSeconds);
  }, [question, durationSeconds]);

  useEffect(() => {
    if (!endsAt) return;

    const tick = () => {
      const remaining = Math.max(0, (new Date(endsAt).getTime() - Date.now()) / 1000);
      setSecondsLeft(Math.ceil(remaining));
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [endsAt]);

  const pct = Math.min(100, Math.max(0, (secondsLeft / durationSeconds) * 100));
  const isUrgent = secondsLeft <= 10;

  return (
    <motion.div
      initial={{ rotateZ: -1, scale: 0.95, opacity: 0, y: -12 }}
      animate={{ rotateZ: -1, scale: 1, opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
      className="relative w-full max-w-sm mx-auto"
      style={{ transformOrigin: 'center center' }}
    >
      {/* Carta física */}
      <div className="bg-surface border-2 border-ink rounded-card shadow-hard-lg overflow-hidden">
        {/* Topo — carimbo da categoria e rodada */}
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-sky text-white rounded-full border border-ink shadow-hard-xs text-xs font-display font-bold uppercase tracking-wide">
            <span className="w-1.5 h-1.5 rounded-full bg-white opacity-70" />
            {category}
          </div>
          {round !== undefined && (
            <span className="text-xs font-sans text-ink-muted font-semibold">
              Rodada {round}
            </span>
          )}
        </div>

        {/* Pergunta */}
        <div className="px-5 pb-4 pt-2">
          <p className="font-display font-bold text-xl leading-snug text-ink">
            {question}
          </p>
          <p className="mt-2 text-xs font-sans text-ink-muted flex items-center gap-1.5">
            <Lightbulb size={13} className="text-nest shrink-0" />
            <span>Escreva o que a <strong className="text-ink">maioria</strong> vai responder!</span>
          </p>
        </div>

        {/* Barra de cronômetro */}
        <div className="border-t-2 border-ink bg-sand px-4 py-2.5">
          <div className="flex items-center justify-between mb-1.5">
            <Clock
              size={13}
              className={isUrgent ? 'text-rebel-coral' : 'text-ink-muted'}
            />
            <span
              className={`font-display font-bold text-sm tabular-nums ${
                isUrgent ? 'text-rebel-coral' : 'text-ink'
              }`}
            >
              {secondsLeft}s
            </span>
          </div>
          <div className="h-2 bg-ink/10 rounded-full overflow-hidden border border-ink/20">
            <motion.div
              className={`h-full rounded-full ${isUrgent ? 'bg-rebel-coral' : 'bg-flow-green'}`}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.4, ease: 'linear' }}
            />
          </div>
        </div>
      </div>

      {/* Detalhe de dobra de papel no canto superior direito */}
      <div
        className="absolute top-0 right-0 w-5 h-5 bg-sand border-l-2 border-b-2 border-ink"
        style={{ borderRadius: '0 0.75rem 0 0.5rem' }}
      />
    </motion.div>
  );
};
