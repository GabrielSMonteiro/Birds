import React from 'react';
import { useThemePalette, type ThemePalette } from '../../hooks/useThemePalette';
import { playPop } from '../../utils/sound';

interface ThemeToggleProps {
  className?: string;
}

const SWATCHES: {
  id: ThemePalette;
  label: string;
  color: string;
  isNight?: boolean;
}[] = [
  { id: 'blue', label: 'Tema Azul Céu', color: '#A7D3F0' },
  { id: 'pink', label: 'Tema Rosa Chá', color: '#F3B7C9' },
  { id: 'green', label: 'Tema Verde Piquenique', color: '#A6D6B3' },
  { id: 'night', label: 'Tema Noite Estrelada', color: '#2C3B5E', isNight: true },
];

/**
 * Seletor tátil compacto com as 4 bolinhas de tema de papelaria
 * (Azul Céu, Rosa Chá, Verde Piquenique e Noite Estrelada Pastel).
 */
export const ThemeToggle: React.FC<ThemeToggleProps> = ({ className = '' }) => {
  const { theme, selectTheme } = useThemePalette();

  return (
    <div
      role="group"
      aria-label="Escolher tema de papelaria"
      className={[
        'inline-flex items-center justify-center gap-1 h-8 sm:h-9 px-1.5 py-1 rounded-btn',
        'bg-surface border-[1.5px] border-sepia shadow-hard-xs shrink-0',
        className,
      ].join(' ')}
    >
      {SWATCHES.map((swatch) => {
        const active = theme === swatch.id;
        return (
          <button
            key={swatch.id}
            type="button"
            onClick={() => {
              if (!active) {
                playPop();
                selectTheme(swatch.id);
              }
            }}
            title={swatch.label}
            aria-label={swatch.label}
            aria-pressed={active}
            style={{ backgroundColor: swatch.color }}
            className={[
              'relative w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full border border-sepia transition-transform cursor-pointer touch-manipulation flex items-center justify-center',
              active
                ? 'scale-[1.15] ring-2 ring-nest/70'
                : 'opacity-70 hover:opacity-100 hover:scale-105',
            ].join(' ')}
          >
            {swatch.isNight && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#F7D060] block"
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
    </div>
  );
};
