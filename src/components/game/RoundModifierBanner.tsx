import React from 'react';
import { motion } from 'framer-motion';
import { EyeOff } from 'lucide-react';
import type { RoundModifier } from '../../types/game';

interface RoundModifierBannerProps {
  modifier?: RoundModifier;
  forbiddenWord?: string | null;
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
  forbidden_word: {
    title: 'Bico Calado',
    description: 'A resposta mais óbvia foi proibida nesta rodada!',
    bgClass: 'bg-rebel-coral-soft border-rebel-coral text-ink',
    iconColor: 'text-rebel-coral',
  },
};

export const RoundModifierBanner: React.FC<RoundModifierBannerProps> = ({
  modifier = 'normal',
  forbiddenWord,
  compact = false,
  className = '',
}) => {
  if (!modifier || modifier === 'normal') return null;

  const meta = MODIFIER_META[modifier];
  if (!meta) return null;

  const renderIcon = () => {
    const imgClass = compact
      ? 'w-5 h-5 object-contain shrink-0'
      : 'w-6 h-6 object-contain shrink-0';

    if (modifier === 'golden_nest') {
      return (
        <img
          src="/art/phase-golden-nest.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          className={imgClass}
        />
      );
    }
    if (modifier === 'fast_wind') {
      return (
        <img
          src="/art/phase-fast-wind.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          className={imgClass}
        />
      );
    }
    if (modifier === 'forbidden_word') {
      return (
        <img
          src="/art/phase-forbidden-word.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          className={imgClass}
        />
      );
    }
    return (
      <span className="inline-flex items-center gap-1 shrink-0">
        <img
          src="/art/phase-double-flock.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          className={imgClass}
        />
        <span className="px-1.5 py-0.5 rounded-md bg-rebel-coral text-white border border-ink/40 font-display font-extrabold text-[10px] leading-none tracking-tight">
          2×
        </span>
      </span>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className={[
        'w-full rounded-btn border-2 shadow-hard-xs flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center',
        compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm',
        meta.bgClass,
        className,
      ].join(' ')}
    >
      {renderIcon()}
      <span className="font-display font-extrabold shrink-0">{meta.title}:</span>
      {modifier === 'forbidden_word' && forbiddenWord ? (
        <span className="font-sans font-semibold leading-snug">
          Proibido escrever{' '}
          <strong className="px-1.5 py-0.5 rounded bg-surface border border-rebel-coral text-rebel-coral font-display font-extrabold">
            {forbiddenWord}
          </strong>
        </span>
      ) : (
        <span className="font-sans font-semibold leading-snug">{meta.description}</span>
      )}
    </motion.div>
  );
};

interface SuddenDeathBannerProps {
  compact?: boolean;
  className?: string;
}

/** Banner dramático exibido quando a rodada atual é um Voo de Desempate (Morte Súbita) */
export const SuddenDeathBanner: React.FC<SuddenDeathBannerProps> = ({
  compact = false,
  className = '',
}) => (
  <motion.div
    initial={{ opacity: 0, scale: 0.95, y: -6 }}
    animate={{ opacity: 1, scale: 1, y: 0 }}
    transition={{ type: 'spring', stiffness: 320, damping: 22 }}
    className={[
      'w-full rounded-btn border-2 border-amber-500 bg-nest text-[#262322] shadow-hard hot-streak-aura flex flex-wrap items-center justify-center gap-1.5 text-center',
      compact ? 'px-2.5 py-1.5 text-xs' : 'px-4 py-2 text-xs sm:text-sm',
      className,
    ].join(' ')}
  >
    <img
      src="/art/badge-crown.webp"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={compact ? 'w-4 h-4 object-contain shrink-0' : 'w-5 h-5 object-contain shrink-0'}
    />
    <span className="font-display font-extrabold uppercase tracking-wide shrink-0">
      Voo de Desempate!
    </span>
    <span className="font-sans font-bold leading-snug">
      Morte Súbita pelo 1º lugar. Quem sair do bando pode perder o troféu!
    </span>
  </motion.div>
);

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
        <img
          src="/art/icon-hat.webp"
          alt=""
          aria-hidden="true"
          draggable={false}
          className="w-4 h-4 object-contain shrink-0"
        />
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
