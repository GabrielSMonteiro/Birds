import React, { forwardRef, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface CentralNestProps {
  birdCount: number;
  totalPlayers?: number;
  className?: string;
}

/** Ninho central estilizado com galhos, ovos e contador de pássaros */
export const CentralNest = forwardRef<HTMLDivElement, CentralNestProps>(
  ({ birdCount, totalPlayers, className = '' }, ref) => {
    const [isBouncing, setIsBouncing] = useState(false);
    const prevCountRef = useRef(birdCount);

    useEffect(() => {
      if (birdCount !== prevCountRef.current) {
        prevCountRef.current = birdCount;
        setIsBouncing(true);
        const timer = setTimeout(() => setIsBouncing(false), 450);
        return () => clearTimeout(timer);
      }
    }, [birdCount]);

    return (
      <div ref={ref} className={`relative inline-flex flex-col items-center select-none ${className}`}>
        <motion.div
          animate={isBouncing ? { scale: [1, 1.09, 0.96, 1] } : { scale: 1 }}
          transition={{ duration: 0.42, ease: 'easeInOut' }}
          className="relative"
        >
          {/* Ninho SVG ilustrado */}
          <svg viewBox="0 0 148 112" width={148} height={112} className="drop-shadow-sm overflow-visible">
            {/* Galhos do ninho */}
            <path d="M 16 90 Q 32 70 52 80 Q 42 90 22 100 Z" fill="#8B6240" stroke="#262322" strokeWidth="2" />
            <path d="M 132 90 Q 116 70 96 80 Q 106 90 126 100 Z" fill="#8B6240" stroke="#262322" strokeWidth="2" />
            <path d="M 26 95 Q 74 65 122 95 Q 106 110 74 108 Q 42 110 26 95 Z" fill="#A07850" stroke="#262322" strokeWidth="2.5" />
            {/* Galhinhos internos */}
            <path d="M 32 92 Q 54 82 74 88 Q 94 82 116 92" fill="none" stroke="#8B6240" strokeWidth="2" strokeLinecap="round" />
            <path d="M 38 98 Q 58 86 74 92 Q 90 86 110 98" fill="none" stroke="#6E4F2A" strokeWidth="1.5" strokeLinecap="round" />
            {/* Interior do ninho */}
            <ellipse cx="74" cy="88" rx="38" ry="20" fill="#D4A86A" />
            {/* Folhinha decorativa */}
            <path d="M 52 76 Q 64 66 74 72 Q 64 72 52 76" fill="#66B890" />
            <path d="M 96 76 Q 84 66 74 72 Q 84 72 96 76" fill="#66B890" />
            {/* Ovinhos */}
            <ellipse cx="66" cy="86" rx="6" ry="5" fill="#FFFDF8" stroke="#262322" strokeWidth="1.5" />
            <ellipse cx="82" cy="86" rx="6" ry="5" fill="#FFE4B5" stroke="#262322" strokeWidth="1.5" />
            {/* Plaquinha do contador */}
            <rect x="26" y="28" width="96" height="44" rx="10" fill="#FFFDF8" stroke="#262322" strokeWidth="2.5" />
            <rect x="29" y="31" width="90" height="38" rx="7" fill="#FFF3B0" stroke="none" />
          </svg>

          {/* Contador de pássaros — sobreposto à plaquinha */}
          <div className="absolute top-[33px] left-1/2 -translate-x-1/2 flex flex-col items-center leading-none w-[90px]">
            <AnimatePresence mode="popLayout">
              <motion.span
                key={birdCount}
                initial={{ y: -8, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 8, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 400, damping: 20 }}
                className="font-display font-black text-2xl text-ink tabular-nums"
              >
                {birdCount}
              </motion.span>
            </AnimatePresence>
            <span className="font-sans text-[9px] text-ink-muted font-bold mt-0.5 whitespace-nowrap">
              pássaros no bando
            </span>
          </div>
        </motion.div>

        {/* Label inferior */}
        <div className="mt-1 px-3 py-0.5 bg-nest text-ink border-2 border-ink rounded-full shadow-hard-xs text-[11px] font-display font-bold flex items-center gap-1.5">
          <span>Ninho Central</span>
          {totalPlayers !== undefined && (
            <span className="text-[10px] opacity-75">• {totalPlayers} aves</span>
          )}
        </div>
      </div>
    );
  }
);

CentralNest.displayName = 'CentralNest';
