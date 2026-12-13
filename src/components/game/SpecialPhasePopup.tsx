import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles, Wind, Flame, Ban, EyeOff, VenetianMask, Trophy, HelpCircle } from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';
import { playPop } from '../../utils/sound';
import type { RoundModifier } from '../../types/game';

export type SpecialPhaseKind =
  | 'impostor'
  | 'disguised'
  | 'golden_nest'
  | 'fast_wind'
  | 'double_flock'
  | 'forbidden_word'
  | 'secret_hat'
  | 'sudden_death';

export interface SpecialPhasePopupData {
  key: string;
  kind: SpecialPhaseKind;
  forbiddenWord?: string | null;
  secondaryModifier?: Exclude<RoundModifier, 'normal'> | null;
}

interface SpecialPhasePopupProps {
  phase: SpecialPhasePopupData | null;
  onClose: () => void;
}

interface PhaseMeta {
  badge: string;
  title: string;
  summary: string;
  bullets: string[];
  artSrc: string;
  accentBg: string;
  accentBorder: string;
  icon: React.ReactNode;
  autoCloseMs: number;
}

function getPhaseMeta(kind: SpecialPhaseKind, forbiddenWord?: string | null): PhaseMeta {
  switch (kind) {
    case 'impostor':
      return {
        badge: 'Modo Ave Impostora',
        title: 'Há uma Ave Impostora na mesa!',
        summary:
          'Um jogador secreto recebeu uma pergunta parecida, mas diferente da maioria — e nem ele sabe ainda!',
        bullets: [
          'Respondam normalmente agora; nos Galhos, votem em quem parece ser a Impostora (com acusação curta opcional).',
          'Se a Impostora for a mais votada: ela leva +1 pássaro extra!',
          'Se escapar (sem ser a mais votada): devolve 1 pássaro (-1) e escapa da penalidade de isolado!',
        ],
        artSrc: '/art/spy-bird.webp',
        accentBg: 'bg-rebel-coral-soft',
        accentBorder: 'border-rebel-coral',
        icon: <VenetianMask size={14} strokeWidth={2.6} />,
        autoCloseMs: 7500,
      };
    case 'disguised':
      return {
        badge: 'Rodada Especial',
        title: 'Bando Disfarçado!',
        summary:
          'Na Mesa de Julgamento, todo mundo vira a mesma Ave Espiã (Ave Suspeita #1..#N) para um julgamento 100% no escuro.',
        bullets: [
          'Escreva sua resposta normalmente agora.',
          'Ninguém saberá quem escreveu o quê na hora de julgar e protestar!',
          'As identidades só são reveladas na Revoada.',
        ],
        artSrc: '/art/spy-bird.webp',
        accentBg: 'bg-sand',
        accentBorder: 'border-sky',
        icon: <EyeOff size={14} strokeWidth={2.6} />,
        autoCloseMs: 6500,
      };
    case 'golden_nest':
      return {
        badge: 'Rodada Especial',
        title: 'Ninho Dourado!',
        summary:
          'Hora de limpar o placar! Quem acertar a maioria nesta rodada devolve 1 pássaro de volta pro Ninho.',
        bullets: [
          'Ficou na maioria: -1 pássaro do seu placar!',
          'Combine com "Aposto Tudo!" para devolver até 3 pássaros de uma vez.',
        ],
        artSrc: '/art/phase-golden-nest.webp',
        accentBg: 'bg-nest-soft',
        accentBorder: 'border-nest',
        icon: <Sparkles size={14} strokeWidth={2.6} />,
        autoCloseMs: 5500,
      };
    case 'fast_wind':
      return {
        badge: 'Rodada Relâmpago',
        title: 'Vento Forte — 12 segundos!',
        summary:
          'Pense rápido! O cronômetro desta rodada é super curto e quem deixar estourar leva +2 pássaros.',
        bullets: ['Escreva a primeira resposta óbvia que vier à cabeça e trave já!'],
        artSrc: '/art/phase-fast-wind.webp',
        accentBg: 'bg-sand',
        accentBorder: 'border-sky',
        icon: <Wind size={14} strokeWidth={2.6} />,
        autoCloseMs: 2800,
      };
    case 'double_flock':
      return {
        badge: 'Rodada Especial',
        title: 'Bando Dobrado (2x)!',
        summary:
          'Risco em dobro! Quem fugir da maioria nesta rodada leva o dobro de pássaros.',
        bullets: [
          'Maioria continua segura (0 pássaros).',
          'Minoria ou Caos: +2 pássaros. Resposta única ou tempo esgotado: +4 pássaros!',
        ],
        artSrc: '/art/phase-double-flock.webp',
        accentBg: 'bg-rebel-coral-soft',
        accentBorder: 'border-rebel-coral',
        icon: <Flame size={14} strokeWidth={2.6} />,
        autoCloseMs: 5500,
      };
    case 'forbidden_word':
      return {
        badge: 'Rodada Especial',
        title: 'Bico Calado!',
        summary: forbiddenWord
          ? `A resposta mais óbvia ("${forbiddenWord}") está bloqueada nesta rodada!`
          : 'A resposta mais óbvia da pergunta está bloqueada nesta rodada!',
        bullets: [
          'O campo não deixa enviar a palavra proibida.',
          'Pensem na 2ª opção mais óbvia que a maioria da mesa vai escolher!',
        ],
        artSrc: '/art/phase-forbidden-word.webp',
        accentBg: 'bg-rebel-coral-soft',
        accentBorder: 'border-rebel-coral',
        icon: <Ban size={14} strokeWidth={2.6} />,
        autoCloseMs: 6000,
      };
    case 'secret_hat':
      return {
        badge: 'Cartola Secreta',
        title: 'Pergunta da Cartola Secreta!',
        summary:
          'Alguém da sala escreveu esta pergunta escondido no Lobby — o autor só será revelado na Mesa de Julgamento!',
        bullets: [
          'Tente adivinhar o que a maioria vai responder para a pergunta secreta.',
          'Nos Galhos revelamos quem colocou a pergunta na Cartola!',
        ],
        artSrc: '/art/icon-hat.webp',
        accentBg: 'bg-nest-soft',
        accentBorder: 'border-nest',
        icon: <HelpCircle size={14} strokeWidth={2.6} />,
        autoCloseMs: 5200,
      };
    case 'sudden_death':
      return {
        badge: 'Desempate',
        title: 'Morte Súbita!',
        summary:
          'Empate no 1º lugar! Esta rodada decide quem fica com a coroa do Pódio Final.',
        bullets: ['Quem escapar dos pássaros enquanto o rival erra leva a vitória!'],
        artSrc: '/art/badge-crown.webp',
        accentBg: 'bg-nest-soft',
        accentBorder: 'border-nest',
        icon: <Trophy size={14} strokeWidth={2.6} />,
        autoCloseMs: 5000,
      };
  }
}

const SECONDARY_MODIFIER_BADGES: Record<
  Exclude<RoundModifier, 'normal'>,
  { label: string; artSrc: string }
> = {
  golden_nest: {
    label: 'Também ativo: Ninho Dourado (maioria devolve 1 pássaro)',
    artSrc: '/art/phase-golden-nest.webp',
  },
  fast_wind: {
    label: 'Também ativo: Vento Forte (apenas 12 segundos!)',
    artSrc: '/art/phase-fast-wind.webp',
  },
  double_flock: {
    label: 'Também ativo: Bando Dobrado (penalidades em 2x!)',
    artSrc: '/art/phase-double-flock.webp',
  },
  forbidden_word: {
    label: 'Também ativo: Bico Calado (palavra óbvia bloqueada!)',
    artSrc: '/art/phase-forbidden-word.webp',
  },
};

export const SpecialPhasePopup: React.FC<SpecialPhasePopupProps> = ({ phase, onClose }) => {
  const meta = phase ? getPhaseMeta(phase.kind, phase.forbiddenWord) : null;
  const secondaryMeta =
    phase?.secondaryModifier && phase.secondaryModifier !== phase.kind
      ? SECONDARY_MODIFIER_BADGES[phase.secondaryModifier]
      : null;
  const effectiveAutoCloseMs =
    meta && phase?.secondaryModifier === 'fast_wind'
      ? Math.min(meta.autoCloseMs, 2800)
      : (meta?.autoCloseMs ?? 5500);

  useEffect(() => {
    if (!phase || !meta) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const timerId = window.setTimeout(() => {
      onClose();
    }, effectiveAutoCloseMs);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.clearTimeout(timerId);
    };
  }, [phase, meta, effectiveAutoCloseMs, onClose]);

  return (
    <AnimatePresence>
      {phase && meta && (
        <motion.div
          key={phase.key}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[75] bg-ink/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="special-phase-popup-title"
        >
          <motion.div
            initial={{ scale: 0.9, y: 14, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 340, damping: 25 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm bg-surface border-2 border-ink rounded-card shadow-hard-lg p-5 space-y-3.5 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => {
                playPop();
                onClose();
              }}
              aria-label="Fechar aviso da rodada especial"
              className="absolute top-3 right-3 p-1.5 rounded-btn bg-sand hover:bg-nest/30 text-ink border-2 border-ink shadow-hard-xs transition-all cursor-pointer touch-manipulation"
            >
              <X size={15} />
            </button>

            <div className="flex flex-col items-center text-center gap-2 pt-1">
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border-[1.5px] ${meta.accentBg} ${meta.accentBorder} font-display font-extrabold text-[11px] text-ink uppercase tracking-wide`}
              >
                {meta.icon}
                <span>{meta.badge}</span>
              </div>

              <img
                src={meta.artSrc}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="w-24 h-24 object-contain drop-shadow-[0_4px_8px_rgba(58,47,42,0.2)]"
              />

              <h2
                id="special-phase-popup-title"
                className="font-display font-extrabold text-xl text-ink leading-tight"
              >
                {meta.title}
              </h2>

              <p className="text-xs sm:text-sm font-sans text-ink-muted leading-relaxed">
                {meta.summary}
              </p>

              {phase.kind === 'forbidden_word' && phase.forbiddenWord && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rebel-coral text-white border-2 border-ink shadow-hard-xs font-display font-extrabold text-xs">
                  <Ban size={13} strokeWidth={2.8} />
                  <span>Proibida: {phase.forbiddenWord}</span>
                </div>
              )}
            </div>

            <ul className="space-y-1.5 bg-sand/65 border border-sepia/35 rounded-btn p-3 text-left">
              {meta.bullets.map((line, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-xs font-sans text-ink leading-snug"
                >
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-nest border border-sepia shrink-0" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>

            {secondaryMeta && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-btn bg-nest-soft border border-amber-500/70 text-left">
                <img
                  src={secondaryMeta.artSrc}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="w-7 h-7 object-contain shrink-0"
                />
                <span className="text-[11px] font-display font-bold text-ink leading-snug">
                  {secondaryMeta.label}
                  {phase.secondaryModifier === 'forbidden_word' && phase.forbiddenWord
                    ? ` (“${phase.forbiddenWord}”)`
                    : ''}
                </span>
              </div>
            )}

            <TactileButton
              variant="primary"
              size="md"
              fullWidth
              onClick={() => {
                playPop();
                onClose();
              }}
            >
              Entendi, bora!
            </TactileButton>

            {/* Barra discreta de fechamento automático */}
            <div className="h-1 w-full bg-sand rounded-full overflow-hidden">
              <motion.div
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: effectiveAutoCloseMs / 1000, ease: 'linear' }}
                style={{ transformOrigin: 'left center' }}
                className="h-full w-full bg-nest"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
