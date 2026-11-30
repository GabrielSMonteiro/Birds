import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HelpCircle,
  ThumbsUp,
  AlertTriangle,
  Sparkles,
  Users,
} from 'lucide-react';
import { BirdAvatar } from '../birds/BirdAvatar';
import {
  REACTION_LIST,
  type FloatingReaction,
  type ReactionKey,
} from '../../hooks/useRoomReactions';
import { playPop } from '../../utils/sound';

const REACTION_MAP = Object.fromEntries(
  REACTION_LIST.map((r) => [r.key, r])
) as Record<ReactionKey, (typeof REACTION_LIST)[number]>;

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

interface ReactionBarProps {
  onSendReaction: (key: ReactionKey) => void;
  isThrottled?: boolean;
  className?: string;
}

/** Barra compacta de 5 selos/adesivos táteis para reações rápidas ao vivo */
export const ReactionBar: React.FC<ReactionBarProps> = ({
  onSendReaction,
  isThrottled = false,
  className = '',
}) => {
  return (
    <div
      className={[
        'flex flex-wrap items-center justify-center gap-1.5',
        className,
      ].join(' ')}
    >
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
