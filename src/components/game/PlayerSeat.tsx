import React, { forwardRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BirdAvatar } from '../birds/BirdAvatar';
import type { BirdId } from '../birds/BirdAvatar';

export interface PlayerSeatData {
  id: string;
  name: string;
  birdId: BirdId;
  birdCount: number;
  isHost?: boolean;
  isReady?: boolean;
  isConnected?: boolean;
}

interface PlayerSeatProps {
  player: PlayerSeatData;
  isShaking?: boolean;
  compact?: boolean;    // modo compacto para mobile (3-4 cols)
  isCurrentPlayer?: boolean;
}

/** Card de um jogador na mesa — aceita ref para medir posição do voo */
export const PlayerSeat = forwardRef<HTMLDivElement, PlayerSeatProps>(
  ({ player, isShaking = false, compact = false, isCurrentPlayer = false }, ref) => {
    const { name, birdId, birdCount, isHost, isReady, isConnected = true } = player;

    return (
      <motion.div
        ref={ref}
        animate={
          isShaking
            ? { x: [0, -6, 6, -4, 4, -2, 2, 0] }
            : {}
        }
        transition={{ duration: 0.4, ease: 'easeInOut' }}
        className={[
          'relative flex flex-col items-center gap-1',
          'bg-surface border-2 border-ink rounded-btn shadow-hard',
          'transition-shadow duration-150',
          compact ? 'p-1.5' : 'p-2.5',
          isCurrentPlayer ? 'ring-2 ring-nest ring-offset-1' : '',
          !isConnected ? 'opacity-50' : '',
        ].join(' ')}
      >
        {/* Avatar do pássaro com badges */}
        <BirdAvatar
          birdId={birdId}
          size={compact ? 'sm' : 'md'}
          birdCount={birdCount}
          isHost={isHost}
        />

        {/* Nome do jogador */}
        <span
          className={[
            'font-display font-bold text-ink text-center leading-none truncate w-full',
            compact ? 'text-[10px]' : 'text-xs',
          ].join(' ')}
        >
          {name}
        </span>

        {/* Selo de status */}
        <AnimatePresence>
          {isReady !== undefined && (
            <motion.div
              key={isReady ? 'ready' : 'writing'}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={
                isReady
                  ? { type: 'spring', stiffness: 500, damping: 20 }
                  : { duration: 0.15 }
              }
              className={[
                'flex items-center gap-0.5 rounded-full border border-ink font-display font-bold',
                compact ? 'text-[8px] px-1.5 py-0.5' : 'text-[9px] px-2 py-0.5',
                isReady
                  ? 'bg-flow-green-soft text-flow-green border-flow-green'
                  : 'bg-sand text-ink-muted',
              ].join(' ')}
            >
              {isReady ? (
                <>
                  <svg width="8" height="8" viewBox="0 0 10 10">
                    <circle cx="5" cy="5" r="4" fill="#2E8B57" />
                    <path d="M 2.5 5 L 4.5 7 L 7.5 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  </svg>
                  Pronto
                </>
              ) : (
                <>
                  <span className="inline-block w-1 h-1 rounded-full bg-ink-muted animate-pulse" />
                  Escrevendo...
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Peninhas SVG que caem quando um pássaro pousa */}
        <AnimatePresence>
          {isShaking && (
            <>
              {[-18, 2, 20].map((offsetX, i) => (
                <motion.div
                  key={`feather-${i}`}
                  initial={{
                    opacity: 1,
                    x: (i - 1) * 10,
                    y: 0,
                    rotate: i * 15 - 15,
                  }}
                  animate={{
                    opacity: 0,
                    x: offsetX,
                    y: 36,
                    rotate: i * 35 - 20,
                  }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.6, ease: 'easeOut', delay: i * 0.08 }}
                  className="absolute top-0 pointer-events-none z-20"
                >
                  {/* Peninha SVG */}
                  <svg width="10" height="20" viewBox="0 0 10 20" fill="none">
                    <path
                      d="M 5 2 Q 8 8 7 14 Q 5 18 5 20 Q 5 18 3 14 Q 2 8 5 2 Z"
                      fill="#A07850"
                      stroke="#262322"
                      strokeWidth="0.8"
                    />
                    <line x1="5" y1="2" x2="5" y2="20" stroke="#262322" strokeWidth="0.6" />
                  </svg>
                </motion.div>
              ))}
            </>
          )}
        </AnimatePresence>
      </motion.div>
    );
  }
);

PlayerSeat.displayName = 'PlayerSeat';
