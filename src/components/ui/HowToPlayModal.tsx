import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HelpCircle, X, Users, Feather, Trophy, Sparkles } from 'lucide-react';
import { TactileButton } from './TactileButton';
import { playPop } from '../../utils/sound';

interface HowToPlayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[80] bg-ink/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="how-to-play-title"
        >
          <motion.div
            initial={{ scale: 0.92, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-surface border-2 border-ink rounded-card shadow-hard-lg p-5 space-y-4"
          >
            {/* Cabeçalho */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-ink/15">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-btn bg-nest border-2 border-ink shadow-hard-xs flex items-center justify-center shrink-0">
                  <HelpCircle size={17} className="text-ink" strokeWidth={2.5} />
                </div>
                <h2
                  id="how-to-play-title"
                  className="font-display font-extrabold text-xl text-ink leading-none"
                >
                  Como Jogar
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar instruções"
                className="p-1.5 rounded-btn bg-sand hover:bg-nest/30 text-ink border-2 border-ink shadow-hard-xs active:translate-y-[2px] active:shadow-none transition-all cursor-pointer touch-manipulation"
              >
                <X size={16} />
              </button>
            </div>

            {/* 3 passos visuais e curtos */}
            <div className="space-y-3">
              {/* Passo 1 */}
              <div className="p-3 bg-sand/55 border border-sepia/35 rounded-btn flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-sky text-white border-2 border-ink flex items-center justify-center shrink-0 mt-0.5">
                  <Users size={15} strokeWidth={2.5} />
                </div>
                <div className="space-y-0.5">
                  <h3 className="font-display font-extrabold text-sm text-ink">
                    1. Pense como o bando
                  </h3>
                  <p className="text-xs font-sans text-ink-muted leading-relaxed">
                    Escreva o que você acha que a <strong className="text-ink">maioria da sala</strong> vai responder. Não existe resposta certa.
                  </p>
                </div>
              </div>

              {/* Passo 2 */}
              <div className="p-3 bg-sand/55 border border-sepia/35 rounded-btn space-y-2">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-rebel-coral text-white border-2 border-ink flex items-center justify-center shrink-0">
                    <Feather size={15} strokeWidth={2.5} />
                  </div>
                  <h3 className="font-display font-extrabold text-sm text-ink">
                    2. Fugiu da maioria? Ganha pássaro
                  </h3>
                </div>

                <div className="space-y-1.5 pl-1">
                  <div className="flex items-start gap-2 text-xs font-sans">
                    <span className="px-2 py-0.5 rounded-full bg-flow-green text-white border border-ink font-display font-extrabold text-[10px] shrink-0 mt-0.5">
                      0 pássaros
                    </span>
                    <span className="text-ink-muted leading-snug">
                      Ficou na <strong className="text-ink">maioria</strong> (ou empatou no topo).
                    </span>
                  </div>

                  <div className="flex items-start gap-2 text-xs font-sans">
                    <span className="px-2 py-0.5 rounded-full bg-nest text-ink border border-ink font-display font-extrabold text-[10px] shrink-0 mt-0.5">
                      +1 pássaro
                    </span>
                    <span className="text-ink-muted leading-snug">
                      Respondeu igual a alguém, mas perdeu da maioria (ou se todo mundo deu resposta diferente).
                    </span>
                  </div>

                  <div className="flex items-start gap-2 text-xs font-sans">
                    <span className="px-2 py-0.5 rounded-full bg-rebel-coral text-white border border-ink font-display font-extrabold text-[10px] shrink-0 mt-0.5">
                      +2 pássaros
                    </span>
                    <span className="text-ink-muted leading-snug">
                      <strong className="text-ink">Resposta única</strong> (ninguém mais escreveu igual) ou tempo esgotado.
                    </span>
                  </div>
                </div>
              </div>

              {/* Passo 3 */}
              <div className="p-3 bg-sand/55 border border-sepia/35 rounded-btn flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-nest text-ink border-2 border-ink flex items-center justify-center shrink-0 mt-0.5">
                  <Trophy size={15} strokeWidth={2.5} />
                </div>
                <div className="space-y-0.5">
                  <h3 className="font-display font-extrabold text-sm text-ink">
                    3. Menos pássaros vence
                  </h3>
                  <p className="text-xs font-sans text-ink-muted leading-relaxed">
                    A partida acaba quando o <strong className="text-ink">Ninho Central zera</strong> (ou ao fim das rodadas) e vence quem acumulou <strong className="text-ink">menos pássaros</strong>.
                  </p>
                </div>
              </div>

              {/* Passo 4: Fases especiais & Caos */}
              <div className="p-3 bg-sand/55 border border-sepia/35 rounded-btn space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-flow-green text-white border-2 border-ink flex items-center justify-center shrink-0">
                    <Sparkles size={13} strokeWidth={2.5} />
                  </div>
                  <h3 className="font-display font-extrabold text-sm text-ink">
                    4. Fases Especiais &amp; Caos
                  </h3>
                </div>
                <ul className="text-xs font-sans text-ink-muted leading-relaxed space-y-1 pl-1">
                  <li>
                    <strong className="text-ink">Ave Impostora:</strong> 1 jogador secreto recebe uma pergunta diferente e a sala vota nos Galhos (com acusação curta) para descobri-la. Descoberta = +1 extra; se escapar = -1 pássaro e sem penalidade de isolado!
                  </li>
                  <li>
                    <strong className="text-ink">Bando Disfarçado:</strong> no Julgamento todos viram a mesma Ave Espiã — ninguém sabe quem escreveu o quê!
                  </li>
                  <li>
                    <strong className="text-ink">Poleiros &amp; Gaivota Ladrã:</strong> sacudam os poleiros no ranking lateral (80% da sala = chance de derrubar 1x por partida) e cliquem juntos na Gaivota antes que ela largue +1 em alguém aleatório!
                  </li>
                </ul>
              </div>
            </div>

            <TactileButton variant="primary" size="md" fullWidth onClick={onClose}>
              Entendi, bora voar!
            </TactileButton>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface HowToPlayButtonProps {
  className?: string;
}

export const HowToPlayButton: React.FC<HowToPlayButtonProps> = ({ className = '' }) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          playPop();
          setOpen(true);
        }}
        title="Como jogar"
        aria-label="Como jogar"
        className={[
          'inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-btn',
          'bg-surface hover:bg-sand text-ink border-2 border-ink shadow-hard-xs',
          'active:translate-y-[2px] active:shadow-none transition-all cursor-pointer shrink-0 touch-manipulation',
          className,
        ].join(' ')}
      >
        <HelpCircle size={16} strokeWidth={2.4} />
      </button>

      <HowToPlayModal isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
};
