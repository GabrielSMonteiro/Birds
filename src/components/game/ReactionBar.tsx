import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HelpCircle,
  ThumbsUp,
  AlertTriangle,
  Sparkles,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { BirdAvatar, type BirdId } from '../birds/BirdAvatar';
import {
  REACTION_LIST,
  type FloatingReaction,
  type ReactionKey,
  type ThrowableItem,
} from '../../hooks/useRoomReactions';
import { BIRD_CALL_LABELS, playPop } from '../../utils/sound';

const REACTION_MAP = Object.fromEntries(
  REACTION_LIST.map((r) => [r.key, r])
) as Record<ReactionKey, (typeof REACTION_LIST)[number]>;

export const THROWABLE_ITEMS: {
  id: ThrowableItem;
  label: string;
  src: string;
}[] = [
  { id: 'tomato', label: 'Tomate', src: '/art/tomato.webp' },
  { id: 'paper', label: 'Bolinha de papel', src: '/art/paper-ball.webp' },
  { id: 'flower', label: 'Florzinha', src: '/art/flower.webp' },
];

function ReactionIcon({ reactionKey, size = 13 }: { reactionKey: ReactionKey; size?: number }) {
  switch (reactionKey) {
    case 'que':
      return <HelpCircle size={size} strokeWidth={2.5} />;
    case 'obvio':
      return <ThumbsUp size={size} strokeWidth={2.5} />;
    case 'traidor':
      return <AlertTriangle size={size} strokeWidth={2.5} />;
    case 'genio':
      return <Sparkles size={size} strokeWidth={2.5} />;
    case 'nobando':
    default:
      return <Users size={size} strokeWidth={2.5} />;
  }
}

interface ThrowablePickerProps {
  armedItem: ThrowableItem | null;
  onSelectItem: (item: ThrowableItem | null) => void;
  isThrottled?: boolean;
  compact?: boolean;
  className?: string;
}

/** Seletor tátil compacto "Tacar em alguém" com tomate, bolinha de papel e florzinha */
export const ThrowablePicker: React.FC<ThrowablePickerProps> = ({
  armedItem,
  onSelectItem,
  isThrottled = false,
  compact = false,
  className = '',
}) => {
  return (
    <div
      className={[
        'inline-flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-1 rounded-full bg-surface/95 border border-sepia/40 shadow-hard-xs',
        className,
      ].join(' ')}
    >
      <span className="font-display font-bold text-[11px] text-ink-muted whitespace-nowrap">
        Tacar em alguém:
      </span>

      <div className="flex items-center gap-1">
        {THROWABLE_ITEMS.map((item) => {
          const isArmed = armedItem === item.id;
          return (
            <motion.button
              key={item.id}
              type="button"
              whileTap={{ scale: 0.9 }}
              disabled={isThrottled}
              onClick={() => {
                playPop();
                onSelectItem(isArmed ? null : item.id);
              }}
              title={isArmed ? `Desmarcar ${item.label}` : `Selecionar ${item.label}`}
              aria-pressed={isArmed}
              className={[
                'inline-flex items-center justify-center rounded-full border-[1.5px] transition-all cursor-pointer touch-manipulation disabled:opacity-55',
                compact ? 'w-7 h-7 p-0.5' : 'w-8 h-8 p-0.5',
                isArmed
                  ? 'bg-nest/35 border-sepia shadow-hard-xs scale-110 ring-2 ring-nest/50'
                  : 'bg-sand/70 border-sepia/25 hover:border-sepia hover:bg-surface',
              ].join(' ')}
            >
              <img
                src={item.src}
                alt={item.label}
                draggable={false}
                className="w-full h-full object-contain"
              />
            </motion.button>
          );
        })}
      </div>

      {armedItem ? (
        <span className="inline-flex items-center gap-1 pl-1 text-[11px] font-display font-bold text-rebel-coral whitespace-nowrap">
          <span>Toque num amigo!</span>
          <button
            type="button"
            onClick={() => onSelectItem(null)}
            aria-label="Cancelar arremesso"
            className="w-4 h-4 rounded-full bg-rebel-coral-soft hover:bg-rebel-coral hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={10} strokeWidth={3} />
          </button>
        </span>
      ) : (
        <span className="text-[10px] font-sans text-ink-muted hidden sm:inline whitespace-nowrap">
          Toque num amigo!
        </span>
      )}
    </div>
  );
};

interface BirdCallButtonProps {
  birdId: BirdId;
  onCall: () => void;
  disabled?: boolean;
  showPrefix?: boolean;
  className?: string;
}

/** Botão tátil divertido para cantar o som exclusivo do seu pássaro */
export const BirdCallButton: React.FC<BirdCallButtonProps> = ({
  birdId,
  onCall,
  disabled = false,
  showPrefix = false,
  className = '',
}) => {
  const label = BIRD_CALL_LABELS[birdId] ?? 'Cantar!';
  return (
    <motion.button
      type="button"
      whileTap={disabled ? {} : { y: 2, scale: 0.95 }}
      disabled={disabled}
      onClick={onCall}
      title={`Cantar (${label})`}
      className={[
        'inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-btn border-2 border-ink bg-[#FEF5C3] hover:bg-nest/40 text-ink shadow-hard-xs font-display font-extrabold text-[11px] transition-all cursor-pointer touch-manipulation disabled:opacity-55',
        className,
      ].join(' ')}
    >
      <img
        src={`/art/${birdId}.webp`}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="w-5 h-5 object-contain shrink-0"
      />
      <Volume2 size={12} strokeWidth={2.5} className="text-ink shrink-0" />
      <span className="whitespace-nowrap">
        {showPrefix ? `Cantar: ${label}` : label}
      </span>
    </motion.button>
  );
};

interface ReactionBarProps {
  onSendReaction: (key: ReactionKey) => void;
  isThrottled?: boolean;
  currentBirdId?: BirdId;
  onSendBirdCall?: () => void;
  isBirdCallThrottled?: boolean;
  armedThrowItem?: ThrowableItem | null;
  onSelectThrowItem?: (item: ThrowableItem | null) => void;
  isThrowThrottled?: boolean;
  className?: string;
}

/** Barra compacta de reações rápidas + canto do pássaro + seletor de arremessáveis */
export const ReactionBar: React.FC<ReactionBarProps> = ({
  onSendReaction,
  isThrottled = false,
  currentBirdId,
  onSendBirdCall,
  isBirdCallThrottled = false,
  armedThrowItem = null,
  onSelectThrowItem,
  isThrowThrottled = false,
  className = '',
}) => {
  return (
    <div className={['flex flex-col items-center gap-2', className].join(' ')}>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {currentBirdId && onSendBirdCall && (
          <BirdCallButton
            birdId={currentBirdId}
            onCall={onSendBirdCall}
            disabled={isBirdCallThrottled}
          />
        )}

        {REACTION_LIST.map((r) => (
          <motion.button
            key={r.key}
            type="button"
            whileTap={isThrottled ? {} : { y: 2, scale: 0.96 }}
            disabled={isThrottled}
            onClick={() => {
              playPop();
              onSendReaction(r.key);
            }}
            style={{
              backgroundColor: r.bgColor,
              color: r.textColor,
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-btn border-2 border-ink shadow-hard-xs font-display font-extrabold text-[11px] tracking-wide transition-opacity cursor-pointer touch-manipulation disabled:opacity-55"
          >
            <ReactionIcon reactionKey={r.key} size={12} />
            <span>{r.label}</span>
          </motion.button>
        ))}
      </div>

      {onSelectThrowItem && (
        <ThrowablePicker
          armedItem={armedThrowItem}
          onSelectItem={onSelectThrowItem}
          isThrottled={isThrowThrottled}
        />
      )}
    </div>
  );
};

interface FloatingReactionsProps {
  reactions: FloatingReaction[];
}

/** Camada fixa de adesivos flutuantes subindo da base da tela */
export const FloatingReactions: React.FC<FloatingReactionsProps> = ({ reactions }) => {
  return (
    <div className="fixed inset-0 pointer-events-none z-40 overflow-hidden">
      <AnimatePresence>
        {reactions.map((item) => {
          const def = REACTION_MAP[item.reactionKey] ?? REACTION_LIST[0];
          return (
            <motion.div
              key={item.id}
              initial={{
                opacity: 0,
                y: 24,
                scale: 0.75,
                rotate: item.tiltDeg,
              }}
              animate={{
                opacity: [0, 1, 1, 0],
                y: [24, -80, -210, -280],
                scale: [0.75, 1.04, 1, 0.92],
              }}
              exit={{ opacity: 0 }}
              transition={{
                duration: 2.15,
                ease: 'easeOut',
                times: [0, 0.14, 0.75, 1],
              }}
              style={{ left: `${item.leftPercent}%` }}
              className="fixed bottom-20 -translate-x-1/2 flex items-center gap-1.5 pl-1.5 pr-3 py-1 bg-surface border-2 border-ink rounded-full shadow-hard whitespace-nowrap"
            >
              <BirdAvatar birdId={item.avatarBird} size="xs" />
              <div className="flex items-center gap-1.5">
                <span className="font-sans text-[11px] font-bold text-ink max-w-[78px] truncate">
                  {item.playerName}
                </span>
                <span
                  style={{
                    backgroundColor: def.bgColor,
                    color: def.textColor,
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-ink font-display font-extrabold text-[10px] tracking-wide"
                >
                  <ReactionIcon reactionKey={item.reactionKey} size={10} />
                  {def.label}
                </span>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
