import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Music } from 'lucide-react';
import type {
  ChoirBurstPayload,
  SeagullEventState,
  SeagullOutcomePayload,
} from '../../hooks/useRoomReactions';

interface ChaosOverlayProps {
  seagullEvent: SeagullEventState | null;
  seagullOutcome: SeagullOutcomePayload | null;
  onClickSeagull: () => void;
  choirBurst: ChoirBurstPayload | null;
}

const CHOIR_NOTES = [
  { id: 1, left: '12%', delay: 0, glyph: '♪', color: '#EAB308' },
  { id: 2, left: '24%', delay: 0.12, glyph: '♫', color: '#4A8FE7' },
  { id: 3, left: '38%', delay: 0.06, glyph: '♬', color: '#E05A47' },
  { id: 4, left: '52%', delay: 0.18, glyph: '♪', color: '#2E8B57' },
  { id: 5, left: '66%', delay: 0.08, glyph: '♫', color: '#EAB308' },
  { id: 6, left: '78%', delay: 0.22, glyph: '♬', color: '#4A8FE7' },
  { id: 7, left: '88%', delay: 0.14, glyph: '♪', color: '#E05A47' },
];

/**
 * Camada leve de eventos caóticos ao vivo:
 * 1) Gaivota Ladrã clicável cruzando o céu
 * 2) Coro do Bando (notas musicais voando quando 3+ jogadores cantam juntos)
 */
export const ChaosOverlay: React.FC<ChaosOverlayProps> = ({
  seagullEvent,
  seagullOutcome,
  onClickSeagull,
  choirBurst,
}) => {
  return (
    <div
      className="fixed inset-0 pointer-events-none z-40 overflow-hidden"
      aria-live="polite"
    >
      {/* 1. Gaivota Ladrã em aquarela voando pela tela (mantém visível até o Host bater o martelo) */}
      <AnimatePresence>
        {seagullEvent && (
          <motion.div
            key={seagullEvent.id}
            initial={{ x: '-16vw', y: '18vh', opacity: 0 }}
            animate={{
              x: ['4vw', '34vw', '62vw', '74vw'],
              y: ['20vh', '12vh', '24vh', '17vh'],
              opacity: 1,
            }}
            exit={{ y: '-24vh', opacity: 0, scale: 0.7 }}
            transition={{
              duration: Math.max(3.6, (seagullEvent.durationMs - 400) / 1000),
              ease: 'easeInOut',
            }}
            className="fixed top-0 left-0 pointer-events-auto"
          >
            <motion.button
              type="button"
              onClick={onClickSeagull}
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.88, rotate: -12 }}
              aria-label="Espantar Gaivota Ladrã"
              className="group relative flex flex-col items-center gap-1 px-3 py-2 rounded-card bg-surface/95 border-2 border-ink shadow-hard cursor-pointer touch-manipulation"
            >
              {/* Arte artesanal em aquarela da Gaivota Ladrã */}
              <img
                src="/art/seagull-thief.webp"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="w-24 h-20 -mt-3 -mb-1 object-contain drop-shadow-[0_3px_5px_rgba(58,47,42,0.22)]"
              />

              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="font-display font-extrabold text-[11px] text-rebel-coral">
                  CLICA PRA ESPANTAR!
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-nest text-[#262322] border border-sepia/60 font-display font-extrabold text-[10px] tabular-nums">
                  {seagullEvent.clicks}/{seagullEvent.clicksNeeded}
                </span>
              </div>
              <span className="text-[10px] font-sans font-semibold text-ink-muted leading-none">
                Mirando em {seagullEvent.leaderName} (+1 pássaro)
              </span>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Resultado da Gaivota Ladrã */}
      <AnimatePresence>
        {seagullOutcome && (
          <motion.div
            key={seagullOutcome.id}
            initial={{ opacity: 0, y: -16, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.94 }}
            className="fixed top-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full border-2 border-ink shadow-hard text-center max-w-[92vw]"
            style={{
              backgroundColor: seagullOutcome.scaredOff ? 'var(--flow-green-soft)' : 'var(--rebel-coral-soft)',
            }}
          >
            <span className="font-display font-extrabold text-xs sm:text-sm text-ink">
              {seagullOutcome.scaredOff
                ? 'Gaivota Ladrã espantada! O bando está salvo!'
                : `A Gaivota Ladrã escapou e largou +1 pássaro em ${seagullOutcome.leaderName}!`}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. Coro do Bando (notas musicais voando + faixa alegre) */}
      <AnimatePresence>
        {choirBurst && (
          <motion.div
            key={choirBurst.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 pointer-events-none"
          >
            <motion.div
              initial={{ opacity: 0, y: -18, scale: 0.88 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -14 }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              className="fixed top-16 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-nest-soft border-2 border-ink shadow-hard"
            >
              <Music size={15} className="text-amber-700 shrink-0" strokeWidth={2.6} />
              <span className="font-display font-extrabold text-xs sm:text-sm text-ink whitespace-nowrap">
                Coro do Bando! ({choirBurst.singerCount} aves afinadas... ou quase!)
              </span>
            </motion.div>

            {CHOIR_NOTES.map((n) => (
              <motion.span
                key={n.id}
                initial={{ opacity: 0, y: '85vh', scale: 0.6, rotate: -14 }}
                animate={{
                  opacity: [0, 1, 1, 0],
                  y: ['82vh', '52vh', '22vh'],
                  scale: [0.7, 1.25, 1],
                  rotate: [-12, 14, -8],
                }}
                transition={{ duration: 2.3, delay: n.delay, ease: 'easeOut' }}
                style={{ left: n.left, color: n.color }}
                className="fixed top-0 font-display font-black text-3xl sm:text-4xl drop-shadow-[0_2px_4px_rgba(38,35,34,0.28)]"
              >
                {n.glyph}
              </motion.span>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
