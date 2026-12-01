import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { LogOut, Loader2, X } from 'lucide-react';
import { TactileButton } from './TactileButton';
import { playPop } from '../../utils/sound';

interface LeaveRoomButtonProps {
  onConfirmLeave: () => Promise<void> | void;
  /** Em telas de partida ativa, pede confirmação rápida antes de sair */
  requireConfirm?: boolean;
  showLabelOnDesktop?: boolean;
  className?: string;
}

export const LeaveRoomButton: React.FC<LeaveRoomButtonProps> = ({
  onConfirmLeave,
  requireConfirm = true,
  showLabelOnDesktop = false,
  className = '',
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    if (!confirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLeaving) {
        setConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmOpen, isLeaving]);

  const executeLeave = async () => {
    if (isLeaving) return;
    setIsLeaving(true);
    try {
      await onConfirmLeave();
    } catch {
      setIsLeaving(false);
      setConfirmOpen(false);
    }
  };

  const handleClick = () => {
    if (isLeaving) return;
    playPop();
    if (!requireConfirm) {
      executeLeave();
      return;
    }
    setConfirmOpen(true);
  };

  const modal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {confirmOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => !isLeaving && setConfirmOpen(false)}
                className="fixed inset-0 z-[90] bg-ink/55 flex items-center justify-center p-4"
                role="dialog"
                aria-modal="true"
                aria-labelledby="leave-room-modal-title"
              >
                <motion.div
                  initial={{ scale: 0.92, y: 10, opacity: 0 }}
                  animate={{ scale: 1, y: 0, opacity: 1 }}
                  exit={{ scale: 0.94, y: 6, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-xs bg-surface border-2 border-ink rounded-card shadow-hard-lg p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <h3
                        id="leave-room-modal-title"
                        className="font-display font-extrabold text-lg text-ink leading-tight"
                      >
                        Sair da sala?
                      </h3>
                      <p className="text-xs font-sans text-ink-muted leading-relaxed">
                        Seu pássaro será removido da partida.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => !isLeaving && setConfirmOpen(false)}
                      disabled={isLeaving}
                      aria-label="Cancelar"
                      className="p-1 rounded-btn bg-sand hover:bg-nest/30 text-ink border-2 border-ink cursor-pointer touch-manipulation"
                    >
                      <X size={14} />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <TactileButton
                      variant="secondary"
                      size="sm"
                      fullWidth
                      onClick={() => setConfirmOpen(false)}
                      disabled={isLeaving}
                    >
                      Cancelar
                    </TactileButton>
                    <TactileButton
                      variant="danger"
                      size="sm"
                      fullWidth
                      onClick={executeLeave}
                      disabled={isLeaving}
                    >
                      {isLeaving ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          Saindo...
                        </>
                      ) : (
                        <>
                          <LogOut size={14} />
                          Sair
                        </>
                      )}
                    </TactileButton>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={isLeaving}
        title="Sair da sala"
        aria-label="Sair da sala"
        className={[
          'inline-flex items-center justify-center gap-1 h-8 sm:h-9 rounded-btn',
          showLabelOnDesktop ? 'w-8 sm:w-auto sm:px-2.5' : 'w-8 sm:w-9',
          'bg-surface hover:bg-rebel-coral-soft text-ink-muted hover:text-rebel-coral',
          'border-2 border-ink shadow-hard-xs active:translate-y-[2px] active:shadow-none',
          'font-display font-bold text-xs transition-all cursor-pointer shrink-0 touch-manipulation disabled:opacity-50',
          className,
        ].join(' ')}
      >
        {isLeaving ? <Loader2 size={15} className="animate-spin" /> : <LogOut size={15} />}
        {showLabelOnDesktop && <span className="hidden sm:inline">Sair</span>}
      </button>
      {modal}
    </>
  );
};
