import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Edit2, Send } from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';

interface AnswerSlateProps {
  onSubmit: (text: string) => void;
  disabled?: boolean;
  lockedAnswer?: string | null;
  onUnlock?: () => void;
  timeUp?: boolean;
}

/** Lousinha tátil onde o jogador escreve e trava a resposta */
export const AnswerSlate: React.FC<AnswerSlateProps> = ({
  onSubmit,
  disabled = false,
  lockedAnswer = null,
  onUnlock,
  timeUp = false,
}) => {
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const isLocked = lockedAnswer !== null;

  useEffect(() => {
    if (!isLocked && inputRef.current && !disabled) {
      inputRef.current.focus();
    }
  }, [isLocked, disabled]);

  const handleSubmit = () => {
    const trimmed = text.trim();
    if (!trimmed || isLocked || disabled) return;
    onSubmit(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSubmit();
  };

  return (
    <div className="w-full max-w-sm mx-auto">
      {/* Frame da lousinha */}
      <div
        className={`relative bg-surface border-2 border-ink rounded-card shadow-hard-lg overflow-hidden transition-all duration-200 ${
          isLocked ? 'ring-2 ring-flow-green ring-offset-1' : ''
        }`}
      >
        {/* Título da lousinha */}
        <div className="flex items-center justify-between border-b-2 border-ink bg-sand px-4 py-2">
          <span className="font-display font-bold text-xs text-ink uppercase tracking-wide">
            Sua Resposta
          </span>
          <span className="text-[10px] font-sans text-ink-muted tabular-nums">
            {isLocked ? lockedAnswer?.length : text.length}/40
          </span>
        </div>

        {/* Área de escrita */}
        <div className="relative min-h-[72px] flex items-center px-4 py-3">
          <AnimatePresence mode="wait">
            {isLocked ? (
              /* Estado travado: exibe a resposta escrita à mão */
              <motion.div
                key="locked"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                className="flex items-center gap-2 w-full"
              >
                <span className="font-hand text-2xl text-ink flex-1 leading-snug">
                  {lockedAnswer}
                </span>
                {/* Carimbo ✓ */}
                <motion.div
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 20, delay: 0.1 }}
                  className="flex-shrink-0 w-9 h-9 rounded-full bg-flow-green border-2 border-ink shadow-hard-xs flex items-center justify-center"
                >
                  <Check size={18} strokeWidth={3} className="text-white" />
                </motion.div>
              </motion.div>
            ) : (
              /* Estado de escrita */
              <motion.input
                key="writing"
                ref={inputRef}
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, 40))}
                onKeyDown={handleKeyDown}
                disabled={disabled || timeUp}
                placeholder="Escreva aqui..."
                className={[
                  'w-full font-hand text-2xl text-ink bg-transparent outline-none',
                  'placeholder:text-ink-muted placeholder:text-lg',
                  'disabled:opacity-50',
                ].join(' ')}
                autoComplete="off"
                spellCheck={false}
              />
            )}
          </AnimatePresence>

          {/* Linhas de lousinha decorativas */}
          {!isLocked && (
            <div className="absolute bottom-0 left-4 right-4 pointer-events-none">
              <div className="border-b border-dashed border-ink/20" />
            </div>
          )}
        </div>

        {/* Rodapé com botão de ação */}
        <div className="border-t-2 border-ink bg-sand px-3 py-2 flex gap-2">
          {isLocked ? (
            <>
              <div className="flex-1 flex items-center gap-1.5 text-flow-green text-sm font-display font-bold">
                <Check size={14} />
                Resposta na mesa!
              </div>
              {onUnlock && !timeUp && (
                <button
                  onClick={onUnlock}
                  className="flex items-center gap-1 text-xs text-ink-muted hover:text-ink transition-colors font-sans font-semibold"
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
              disabled={!text.trim() || disabled || timeUp}
            >
              <Send size={14} />
              Travar Resposta
            </TactileButton>
          )}
        </div>
      </div>

      {timeUp && !isLocked && (
        <p className="text-center text-rebel-coral text-xs font-display font-bold mt-2 animate-pulse">
          Tempo esgotado! +2 pássaros penalidade
        </p>
      )}
    </div>
  );
};
