import React from 'react';
import { motion } from 'framer-motion';
import { Sparkles, Wind, Zap, Wand2, EyeOff } from 'lucide-react';
import type { RoundModifier } from '../../types/game';

interface RoundModifierBannerProps {
  modifier?: RoundModifier;
  compact?: boolean;
  className?: string;
}

const MODIFIER_META: Record<
  Exclude<RoundModifier, 'normal'>,
  {
    title: string;
    description: string;
    bgClass: string;
    iconColor: string;
  }
> = {
  golden_nest: {
    title: 'Ninho Dourado',
    description: 'Quem ficar na maioria devolve 1 pássaro para o Ninho!',
    bgClass: 'bg-nest-soft border-nest text-ink',
    iconColor: 'text-amber-600',
  },
  fast_wind: {
    title: 'Vento Forte (12s)',
    description: 'Relógio relâmpago! Apenas 12 segundos para travar sua resposta!',
    bgClass: 'bg-sky/15 border-sky text-ink',
    iconColor: 'text-sky',
  },
  double_flock: {
    title: 'Bando Dobrado',
    description: 'Penalidade em dobro: +2 na minoria e +4 se ficar sozinho!',
    bgClass: 'bg-rebel-coral-soft border-rebel-coral text-ink',
    iconColor: 'text-rebel-coral',
  },
};

export const RoundModifierBanner: React.FC<RoundModifierBannerProps> = ({
  modifier = 'normal',
  compact = false,
  className = '',
}) => {
  if (!modifier || modifier === 'normal') return null;

  const meta = MODIFIER_META[modifier];
  if (!meta) return null;

  const renderIcon = () => {
    const size = compact ? 14 : 16;
    if (modifier === 'golden_nest') {
      return <Sparkles size={size} className={`${meta.iconColor} shrink-0`} strokeWidth={2.5} />;
    }
    if (modifier === 'fast_wind') {
      return <Wind size={size} className={`${meta.iconColor} shrink-0`} strokeWidth={2.5} />;
    }
    return <Zap size={size} className={`${meta.iconColor} shrink-0`} strokeWidth={2.5} />;
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className={[
        'w-full rounded-btn border-2 shadow-hard-xs flex items-center justify-center gap-2 text-center',
        compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm',
        meta.bgClass,
        className,
      ].join(' ')}
    >
      {renderIcon()}
      <span className="font-display font-extrabold shrink-0">{meta.title}:</span>
      <span className="font-sans font-semibold leading-snug">{meta.description}</span>
    </motion.div>
  );
};

interface SecretAuthorBadgeProps {
  authorName?: string | null;
  revealed?: boolean;
  className?: string;
}

/** Selo misterioso (Answering) ou revelado (Grouping / BirdsFlying) para perguntas da Cartola Secreta */
export const SecretAuthorBadge: React.FC<SecretAuthorBadgeProps> = ({
  authorName,
  revealed = false,
  className = '',
}) => {
  if (!authorName) return null;

  return (
    <div
      className={[
        'inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-sepia/50 shadow-hard-xs text-[11px] font-display font-bold',
        revealed
          ? 'bg-nest-soft text-ink'
          : 'bg-sand text-ink-muted',
        className,
      ].join(' ')}
    >
      {revealed ? (
        <Wand2 size={13} className="text-amber-600 shrink-0" />
      ) : (
        <EyeOff size={13} className="text-sky shrink-0" />
      )}
      <span>
        {revealed
          ? `Pergunta enviada por ${authorName}`
          : 'Pergunta secreta de alguém do bando...'}
      </span>
    </div>
  );
};
