import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Edit2, Send, Loader2, Clock } from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';

interface AnswerSlateProps {
  onSubmit: (text: string) => void | Promise<void>;
  disabled?: boolean;
  lockedAnswer?: string | null;
  onUnlock?: () => void;
  timeUp?: boolean;
  canEdit?: boolean;
  isSubmitting?: boolean;
  /** Altere este valor a cada nova rodada para limpar o input automaticamente */
  resetKey?: string | number;
}

/** Lousinha tátil onde o jogador escreve e trava a resposta */
export const AnswerSlate: React.FC<AnswerSlateProps> = ({
  onSubmit,
  disabled = false,
  lockedAnswer = null,
  onUnlock,
  timeUp = false,
  canEdit = true,
  isSubmitting = false,
  resetKey,
}) => {
  const [text, setText] = useState('');
  const slateContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isLocked = lockedAnswer !== null;

  // Limpa o texto quando muda de rodada
  useEffect(() => {
    setText('');
  }, [resetKey]);

  // Foca automaticamente quando entra em modo de escrita
  useEffect(() => {
    if (!isLocked && inputRef.current && !disabled && !timeUp) {
      inputRef.current.focus();
    }
  }, [isLocked, disabled, timeUp]);

  const handleSubmit = () => {
    const trimmed = text.trim();
    if (!trimmed || isLocked || disabled || timeUp || isSubmitting) return;
    onSubmit(trimmed);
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
    // Em celulares, garante que a lousinha e o botão "Travar Resposta" fiquem visíveis acima do teclado virtual
    window.setTimeout(() => {
      slateContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 180);
  };

  return (
    <div ref={slateContainerRef} className="w-full max-w-md mx-auto">
      {/* Frame da lousinha */}
      <div
        className={`relative bg-surface border-2 border-ink rounded-card shadow-hard-lg overflow-hidden transition-all duration-200 ${
          isLocked ? 'ring-2 ring-flow-green ring-offset-1' : ''
        }`}
      >
        {/* Título da lousinha */}
        <div className="flex items-center justify-between border-b-2 border-ink bg-sand px-4 py-2">
          <span className="font-display font-bold text-xs text-ink uppercase tracking-wide">
            Sua Lousinha
          </span>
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
                <span className="font-hand text-2xl sm:text-[26px] text-ink flex-1 leading-snug break-words">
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
                  'w-full font-hand text-2xl sm:text-[26px] text-ink bg-transparent outline-none',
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
              disabled={!text.trim() || disabled || timeUp || isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Travando...
                </>
              ) : (
                <>
                  <Send size={14} />
                  Travar Resposta
                </>
              )}
            </TactileButton>
          )}
        </div>
      </div>

      {timeUp && !isLocked && (
        <div className="mt-2 flex items-center justify-center gap-1.5 px-3 py-1.5 bg-rebel-coral-soft border-2 border-rebel-coral rounded-btn text-rebel-coral text-xs font-display font-bold">
          <Clock size={13} />
          <span>Tempo esgotado! Aguardando revelação...</span>
        </div>
      )}
    </div>
  );
};
