import React, { forwardRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Pencil } from 'lucide-react';
import { BirdAvatar } from '../birds/BirdAvatar';
import type { BirdId } from '../birds/BirdAvatar';
import type { PlayerMemeVisual } from '../../utils/chaosEngine';

export interface PlayerSeatData {
  id: string;
  name: string;
  birdId: BirdId;
  birdCount: number;
  isHost?: boolean;
  isReady?: boolean;
  isConnected?: boolean;
  isLeader?: boolean;
  isLastPlace?: boolean;
  hasHotStreak?: boolean;
  streakCount?: number;
  memeVisual?: PlayerMemeVisual;
  disguised?: boolean;
}

interface PlayerSeatProps {
  player: PlayerSeatData;
  isShaking?: boolean;
  compact?: boolean;          // modo compacto para mobile (3-4 cols)
  isCurrentPlayer?: boolean;
  /** Bolinha discreta de presença em tempo real (verde = online, cinza = offline) */
  isOnline?: boolean;
  /** Permite clicar no avatar do próprio jogador para trocar de pássaro no lobby */
  onAvatarClick?: () => void;
  /** Botão discreto × visível apenas para o Host remover outro jogador */
  onKick?: () => void;
  /** Quando definido, torna o card clicável como alvo para arremessar tomate/papel/flor */
  onThrowTargetClick?: () => void;
  /** Destaca visualmente que o card está pronto para receber arremesso */
  isThrowTargetable?: boolean;
}

/** Card de um jogador na mesa ou lobby — aceita ref para medir posição do voo */
export const PlayerSeat = forwardRef<HTMLDivElement, PlayerSeatProps>(
  (
    {
      player,
      isShaking = false,
      compact = false,
      isCurrentPlayer = false,
      isOnline,
      onAvatarClick,
      onKick,
      onThrowTargetClick,
      isThrowTargetable = false,
    },
    ref
  ) => {
    const {
      name,
      birdId,
      birdCount,
      isHost,
      isReady,
      isConnected = true,
      isLeader = false,
      isLastPlace = false,
      hasHotStreak = false,
      streakCount,
      memeVisual,
      disguised = false,
    } = player;

    return (
      <motion.div
        ref={ref}
        data-player-seat-id={player.id}
        onClick={onThrowTargetClick}
        role={onThrowTargetClick ? 'button' : undefined}
        tabIndex={onThrowTargetClick ? 0 : undefined}
        onKeyDown={
          onThrowTargetClick
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onThrowTargetClick();
                }
              }
            : undefined
        }
        animate={
          isShaking
            ? { x: [0, -6, 6, -4, 4, -2, 2, 0] }
            : {}
        }
        transition={{ duration: 0.4, ease: 'easeInOut' }}
        className={[
          'relative flex flex-col items-center gap-1',
          'bg-surface border-2 border-ink rounded-btn shadow-hard',
          'transition-all duration-150',
          compact ? 'p-1.5' : 'p-2.5',
          isCurrentPlayer ? 'ring-2 ring-nest ring-offset-1' : '',
          isThrowTargetable
            ? 'cursor-crosshair ring-2 ring-rebel-coral/80 hover:scale-[1.03] hover:bg-rebel-coral-soft/35'
            : '',
          !isConnected ? 'opacity-60' : '',
        ].join(' ')}
      >
        {/* Indicador discreto de presença (online / offline) */}
        {isOnline !== undefined && (
          <span
            title={isOnline ? 'Online agora' : 'Reconectando / ausente'}
            className={[
              'absolute top-1.5 left-1.5 w-2.5 h-2.5 rounded-full border border-ink z-10 transition-colors',
              isOnline ? 'bg-flow-green' : 'bg-ink-muted/40',
            ].join(' ')}
          />
        )}

        {/* Botão discreto de expulsar (apenas Host em outros jogadores) */}
        {onKick && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onKick();
            }}
            title={`Remover ${name} da sala`}
            aria-label={`Remover ${name} da sala`}
            className="absolute top-1 right-1 z-20 w-5 h-5 rounded-full bg-surface hover:bg-rebel-coral hover:text-white text-ink-muted border border-ink/50 hover:border-ink flex items-center justify-center transition-colors"
          >
            <X size={11} strokeWidth={2.5} />
          </button>
        )}

        {/* Avatar do pássaro (clicável para o próprio jogador trocar no lobby) */}
        {onAvatarClick ? (
          <button
            type="button"
            onClick={onAvatarClick}
            title="Clique para trocar de pássaro"
            className="group relative rounded-full focus:outline-none focus:ring-2 focus:ring-sky cursor-pointer"
          >
            <BirdAvatar
              birdId={birdId}
              size={compact ? 'sm' : 'md'}
              birdCount={birdCount}
              isHost={isHost}
              isLeader={isLeader}
              isLastPlace={isLastPlace}
              hasHotStreak={hasHotStreak}
              streakCount={streakCount}
              tomatoSplattered={memeVisual?.tomatoSplattered}
              flowerCleansed={memeVisual?.flowerCleansed}
              shameAccessory={memeVisual?.shameAccessory}
              disguised={disguised}
            />
            <span
              className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-surface group-hover:bg-nest text-ink border border-ink shadow-hard-xs flex items-center justify-center transition-colors"
            >
              <Pencil size={10} strokeWidth={2.5} />
            </span>
          </button>
        ) : (
          <BirdAvatar
            birdId={birdId}
            size={compact ? 'sm' : 'md'}
            birdCount={birdCount}
            isHost={isHost}
            isLeader={isLeader}
            isLastPlace={isLastPlace}
            hasHotStreak={hasHotStreak}
            streakCount={streakCount}
            tomatoSplattered={memeVisual?.tomatoSplattered}
            flowerCleansed={memeVisual?.flowerCleansed}
            shameAccessory={memeVisual?.shameAccessory}
            disguised={disguised}
          />
        )}

        {/* Nome do jogador */}
        <div className="w-full text-center leading-tight">
          <span
            className={[
              'font-display font-bold text-ink block truncate',
              compact ? 'text-[10px]' : 'text-xs',
            ].join(' ')}
          >
            {name}
          </span>
          {isCurrentPlayer && isReady === undefined && (
            <span className="font-sans text-[9px] font-semibold text-sky block leading-none mt-0.5">
              você
            </span>
          )}
        </div>

        {/* Selo de status (usado na fase de respostas) */}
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
