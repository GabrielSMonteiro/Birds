import React, { forwardRef } from 'react';
import { BirdAvatar } from './BirdAvatar';

interface CentralNestProps {
  birdsPool: number;
  totalPlayers: number;
  className?: string;
}

export const CentralNest = forwardRef<HTMLDivElement, CentralNestProps>(({
  birdsPool,
  totalPlayers,
  className = '',
}, ref) => {
  return (
    <div
      ref={ref}
      id="central-nest-token"
      className={`relative inline-flex flex-col items-center justify-center p-6 bg-flock-sand rounded-3xl border-3 border-ink shadow-brutal select-none ${className}`}
    >
      {/* Decorative Nest Straw / Branches border SVG */}
      <div className="absolute -top-3.5 px-3 py-0.5 bg-flock-ochre rounded-full border-2 border-ink shadow-brutal-sm text-[11px] font-display font-black tracking-wider uppercase text-ink">
        Ninho Central
      </div>

      <div className="flex items-center gap-3">
        <div className="relative">
          <BirdAvatar type="pombo" size="lg" />
          <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-flock-ochre rounded-full border border-ink flex items-center justify-center text-ink shadow-brutal-sm">
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" stroke="none">
              <path d="M4 14 C4 18 8 20 12 20 C16 20 20 18 20 14 C18 15 14 16 12 16 C10 16 6 15 4 14 Z" />
              <ellipse cx="10" cy="13" rx="2" ry="3" fill="#FFFDF8" stroke="#262322" strokeWidth="1" />
              <ellipse cx="14" cy="13" rx="2" ry="3" fill="#FFFDF8" stroke="#262322" strokeWidth="1" />
            </svg>
          </div>
        </div>

        <div className="flex flex-col text-left">
          <span className="text-3xl md:text-4xl font-display font-black text-ink leading-none">
            {birdsPool}
          </span>
          <span className="text-xs font-semibold text-ink-light tracking-tight">
            pássaros no bando
          </span>
          <span className="text-[10px] text-ink-faint">
            {totalPlayers} na revoada
          </span>
        </div>
      </div>
    </div>
  );
});

CentralNest.displayName = 'CentralNest';
