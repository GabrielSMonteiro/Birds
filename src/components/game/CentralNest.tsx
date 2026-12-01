import React, { forwardRef, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { GameMode, RoundModifier } from '../../types/game';

interface CentralNestProps {
  birdCount: number;
  totalPlayers?: number;
  mode?: GameMode;
  roundNumber?: number;
  totalRounds?: number;
  modifier?: RoundModifier;
  className?: string;
}

/** Ninho central em aquarela com selo de papelaria para o contador do bando ou progresso das rodadas */
export const CentralNest = forwardRef<HTMLDivElement, CentralNestProps>(
  ({ birdCount, mode = 'POOL', roundNumber, totalRounds, modifier = 'normal', className = '' }, ref) => {
    const isRoundsMode =
      mode === 'ROUNDS' && typeof roundNumber === 'number' && typeof totalRounds === 'number';
    const isGolden = modifier === 'golden_nest';
    const [isBouncing, setIsBouncing] = useState(false);
    const prevValueRef = useRef(isRoundsMode ? roundNumber : birdCount);

    useEffect(() => {
      const currentValue = isRoundsMode ? roundNumber : birdCount;
      if (currentValue !== prevValueRef.current) {
        prevValueRef.current = currentValue;
        setIsBouncing(true);
        const timer = setTimeout(() => setIsBouncing(false), 460);
        return () => clearTimeout(timer);
      }
    }, [birdCount, roundNumber, isRoundsMode]);

    return (
      <div ref={ref} className={`relative inline-flex flex-col items-center select-none ${className}`}>
        {/* Aura dourada pulsante ao redor do ninho durante Ninho Dourado */}
        {isGolden && (
          <div
            aria-hidden="true"
            className="golden-nest-aura pointer-events-none absolute -inset-4 rounded-full"
          />
        )}

        {/* Ilustração em aquarela do ninho com respiro suave e pulo ao disparar */}
        <motion.div
          animate={
            isBouncing
              ? { scale: [1, 1.1, 0.94, 1], rotate: [0, -3, 3, 0] }
              : { scale: [1, 1.02, 1] }
          }
          transition={
            isBouncing
              ? { duration: 0.44, ease: 'easeInOut' }
              : { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
          }
          className="relative z-10 w-32 h-28 sm:w-36 sm:h-32 flex items-center justify-center"
        >
          <img
            src="/art/nest.webp"
            alt="Ninho Central"
            draggable={false}
            className={[
              'w-full h-full object-contain transition-[filter] duration-500',
              isGolden
                ? 'drop-shadow-[0_0_16px_rgba(245,197,66,0.75)]'
                : 'drop-shadow-[0_6px_10px_rgba(90,74,66,0.18)]',
            ].join(' ')}
          />
        </motion.div>

        {/* Selo de papelaria colado na base do ninho */}
        <div
          className={[
            '-mt-4 relative z-20 inline-flex items-center gap-2 px-3.5 py-1.5 bg-surface rounded-full shadow-hard transition-colors duration-500',
            isGolden
              ? 'border-2 border-amber-500 ring-2 ring-amber-400/45'
              : 'border-[1.5px] border-sepia',
          ].join(' ')}
        >
          {isRoundsMode ? (
            <>
              <span className="font-display font-bold text-xs text-ink-muted leading-none">
                Rodada
              </span>
              <AnimatePresence mode="popLayout">
                <motion.span
                  key={`round-${roundNumber}`}
                  initial={{ y: -6, opacity: 0, scale: 0.85 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  exit={{ y: 6, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                  className="font-display font-extrabold text-xl text-ink tabular-nums leading-none"
                >
                  {roundNumber}
                </motion.span>
              </AnimatePresence>
              <span className="font-display font-bold text-xs text-ink-muted leading-none tabular-nums">
                de {totalRounds}
              </span>
            </>
          ) : (
            <>
              <AnimatePresence mode="popLayout">
                <motion.span
                  key={birdCount}
                  initial={{ y: -6, opacity: 0, scale: 0.85 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  exit={{ y: 6, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                  className="font-display font-extrabold text-xl text-ink tabular-nums leading-none"
                >
                  {birdCount}
                </motion.span>
              </AnimatePresence>
              <span className="font-display font-bold text-xs text-ink-muted leading-none">
                {birdCount === 1 ? 'pássaro no bando' : 'pássaros no bando'}
              </span>
            </>
          )}
        </div>
      </div>
    );
  }
);

CentralNest.displayName = 'CentralNest';
