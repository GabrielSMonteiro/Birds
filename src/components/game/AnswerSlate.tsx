import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Ban, Check, Edit2, Send, Loader2, Clock } from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';
import { violatesForbiddenWord } from '../../utils/forbiddenWords';
import { playPop } from '../../utils/sound';

interface AnswerSlateProps {
  onSubmit: (text: string, isAllIn: boolean) => void | Promise<void>;
  disabled?: boolean;
  lockedAnswer?: string | null;
  lockedAllIn?: boolean;
  onUnlock?: () => void;
  timeUp?: boolean;
  canEdit?: boolean;
  isSubmitting?: boolean;
  /** Permite ativar a ficha "Aposto Tudo!" (1x por partida, fora de Morte Súbita) */
  canUseAllIn?: boolean;
  /** Palavra proibida da rodada Bico Calado */
  forbiddenWord?: string | null;
  /** Altere este valor a cada nova rodada para limpar o input automaticamente */
  resetKey?: string | number;
}

/** Lousinha tátil onde o jogador escreve e trava a resposta (com ficha opcional Aposto Tudo!) */
export const AnswerSlate: React.FC<AnswerSlateProps> = ({
  onSubmit,
  disabled = false,
  lockedAnswer = null,
  lockedAllIn = false,
  onUnlock,
  timeUp = false,
  canEdit = true,
  isSubmitting = false,
  canUseAllIn = false,
  forbiddenWord = null,
  resetKey,
}) => {
  const [text, setText] = useState('');
  const [allInArmed, setAllInArmed] = useState(false);
  const slateContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isLocked = lockedAnswer !== null;

  // Limpa texto e ficha armada ao mudar de rodada
  useEffect(() => {
    setText('');
    setAllInArmed(false);
  }, [resetKey]);

  // Se já travou com Aposto Tudo antes e abriu edição, mantém ativo
  useEffect(() => {
    if (lockedAllIn) {
      setAllInArmed(true);
    }
  }, [lockedAllIn]);

  // Foca automaticamente quando entra em modo de escrita
  useEffect(() => {
    if (!isLocked && inputRef.current && !disabled && !timeUp) {
      inputRef.current.focus();
    }
  }, [isLocked, disabled, timeUp]);

  const effectiveAllIn = lockedAllIn || (canUseAllIn && allInArmed);
  const isForbiddenViolation = !isLocked && violatesForbiddenWord(text, forbiddenWord);

  const handleSubmit = () => {
    const trimmed = text.trim();
    if (!trimmed || isLocked || disabled || timeUp || isSubmitting || isForbiddenViolation) return;
    onSubmit(trimmed, effectiveAllIn);
  };

  const handleUnlockClick = () => {
    if (!onUnlock || timeUp || !canEdit) return;
    if (lockedAnswer) {
      setText(lockedAnswer);
    }
    onUnlock();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFocus = () => {
    window.setTimeout(() => {
      slateContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 180);
  };

  return (
    <div ref={slateContainerRef} className="w-full max-w-md mx-auto space-y-2">
      {/* Frame da lousinha */}
      <div
        className={[
          'relative bg-surface border-2 rounded-card shadow-hard-lg overflow-hidden transition-all duration-200',
          isForbiddenViolation
            ? 'border-rebel-coral ring-2 ring-rebel-coral/60'
            : effectiveAllIn
            ? 'border-amber-500 ring-2 ring-amber-400/80 hot-streak-aura'
            : isLocked
            ? 'border-ink ring-2 ring-flow-green ring-offset-1'
            : 'border-ink',
        ].join(' ')}
      >
        {/* Título da lousinha */}
        <div
          className={[
            'flex items-center justify-between border-b-2 px-4 py-2 transition-colors',
            effectiveAllIn ? 'border-amber-500/70 bg-nest-soft' : 'border-ink bg-sand',
          ].join(' ')}
        >
          <div className="flex items-center gap-1.5">
            <span className="font-display font-bold text-xs text-ink uppercase tracking-wide">
              Sua Lousinha
            </span>
            {effectiveAllIn && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-nest text-[#262322] border border-sepia text-[10px] font-display font-extrabold">
                <img
                  src="/art/badge-allin.webp"
                  alt=""
                  draggable={false}
                  className="w-3.5 h-3.5 object-contain"
                />
                <span>Aposto Tudo!</span>
              </span>
            )}
          </div>
          <span className="text-[11px] font-sans font-semibold text-ink-muted tabular-nums">
            {isLocked ? lockedAnswer?.length : text.length}/40
          </span>
        </div>

        {/* Área de escrita */}
        <div className="relative min-h-[68px] flex items-center px-4 py-3">
          <AnimatePresence mode="wait">
            {isLocked ? (
              <motion.div
                key="locked"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                className="flex items-center gap-2.5 w-full"
              >
                <span className="font-display font-bold text-lg sm:text-xl text-ink flex-1 leading-snug break-words">
                  {lockedAnswer}
                </span>
                <motion.div
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 20, delay: 0.08 }}
                  className="flex-shrink-0 w-9 h-9 rounded-full bg-flow-green border-2 border-ink shadow-hard-xs flex items-center justify-center"
                >
                  <Check size={18} strokeWidth={3} className="text-white" />
                </motion.div>
              </motion.div>
            ) : (
              <motion.input
                key="writing"
                ref={inputRef}
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, 40))}
                onKeyDown={handleKeyDown}
                onFocus={handleFocus}
                disabled={disabled || timeUp || isSubmitting}
                placeholder={timeUp ? 'Tempo esgotado!' : 'Escreva sua resposta aqui...'}
                className={[
                  'w-full font-sans font-bold text-lg sm:text-xl text-ink bg-transparent outline-none',
                  'placeholder:text-ink-muted placeholder:text-base placeholder:font-sans',
                  'disabled:opacity-50',
                ].join(' ')}
                autoComplete="off"
                enterKeyHint="send"
                spellCheck={false}
              />
            )}
          </AnimatePresence>

          {/* Linha tracejada de caderno/lousa */}
          {!isLocked && (
            <div className="absolute bottom-2 left-4 right-4 pointer-events-none">
              <div className="border-b border-dashed border-ink/25" />
            </div>
          )}
        </div>

        {/* Rodapé com botão de ação */}
        {isForbiddenViolation && forbiddenWord && (
          <div className="px-3 py-1.5 bg-rebel-coral-soft border-t border-rebel-coral/50 flex items-center justify-center gap-1.5 text-xs font-display font-bold text-rebel-coral">
            <Ban size={13} strokeWidth={2.6} className="shrink-0" />
            <span>Bico calado! &ldquo;{forbiddenWord}&rdquo; está proibida nesta rodada.</span>
          </div>
        )}
        <div className="border-t-2 border-ink bg-sand px-3 py-2 flex items-center gap-2">
          {isLocked ? (
            <>
              <div className="flex-1 flex items-center gap-1.5 text-flow-green text-sm font-display font-bold">
                <Check size={15} strokeWidth={3} />
                <span>Resposta na mesa</span>
              </div>
              {onUnlock && canEdit && !timeUp && (
                <button
                  type="button"
                  onClick={handleUnlockClick}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-btn bg-surface hover:bg-nest/30 border border-ink text-xs text-ink font-display font-bold transition-colors cursor-pointer"
                >
                  <Edit2 size={12} />
                  Editar
                </button>
              )}
            </>
          ) : (
            <TactileButton
              variant="primary"
              size="sm"
              fullWidth
              onClick={handleSubmit}
              disabled={!text.trim() || disabled || timeUp || isSubmitting || isForbiddenViolation}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Travando...
                </>
              ) : (
                <>
                  <Send size={14} />
                  {effectiveAllIn ? 'Travar com Aposto Tudo!' : 'Travar Resposta'}
                </>
              )}
            </TactileButton>
          )}
        </div>
      </div>

      {/* Botão-ficha tátil "Aposto Tudo! (1x)" (disponível antes de travar, fora de Morte Súbita) */}
      {!isLocked && canUseAllIn && !lockedAllIn && !timeUp && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            playPop();
            setAllInArmed((prev) => !prev);
          }}
          aria-pressed={allInArmed}
          className={[
            'w-full flex items-center gap-2.5 px-3 py-2 rounded-btn border-2 shadow-hard-xs transition-all cursor-pointer touch-manipulation text-left',
            allInArmed
              ? 'bg-nest text-[#262322] border-ink'
              : 'bg-surface hover:bg-nest-soft border-sepia/60 text-ink',
          ].join(' ')}
        >
          <img
            src="/art/badge-allin.webp"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="w-8 h-8 object-contain shrink-0"
          />
          <div className="flex-1 min-w-0">
            <div className="font-display font-extrabold text-xs sm:text-sm leading-tight">
              {allInArmed ? 'Aposto Tudo! Ativado nesta rodada' : 'Aposto Tudo! (1x na partida)'}
            </div>
            <div
              className={[
                'text-[11px] font-sans leading-snug',
                allInArmed ? 'text-[#262322]/85 font-semibold' : 'text-ink-muted',
              ].join(' ')}
            >
              Maioria: devolve 2 pássaros | Errou: +2 extras
            </div>
          </div>
          <span
            className={[
              'px-2 py-0.5 rounded-full border border-sepia text-[10px] font-display font-extrabold shrink-0',
              allInArmed ? 'bg-surface text-ink' : 'bg-nest-soft text-ink',
            ].join(' ')}
          >
            {allInArmed ? 'ATIVO' : 'USAR'}
          </span>
        </motion.button>
      )}

      {timeUp && !isLocked && (
        <div className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-rebel-coral-soft border-2 border-rebel-coral rounded-btn text-rebel-coral text-xs font-display font-bold">
          <Clock size={13} />
          <span>Tempo esgotado! Aguardando revelação...</span>
        </div>
      )}
    </div>
  );
};
