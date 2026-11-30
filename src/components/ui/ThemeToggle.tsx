import React from 'react';
import { useThemePalette } from '../../hooks/useThemePalette';
import { playPop } from '../../utils/sound';

interface ThemeToggleProps {
  className?: string;
}

/**
 * Botão tátil discreto com duas bolinhas pastel (Azul Céu / Rosa Chá)
 * para alternar o fundo quadriculado em tempo real.
 */
export const ThemeToggle: React.FC<ThemeToggleProps> = ({ className = '' }) => {
  const { theme, toggleTheme } = useThemePalette();
  const isBlue = theme === 'blue';

  return (
    <button
      type="button"
      onClick={() => {
        playPop();
        toggleTheme();
      }}
      title={isBlue ? 'Trocar fundo para Rosa Chá' : 'Trocar fundo para Azul Céu'}
      aria-label={isBlue ? 'Trocar fundo para Rosa Chá' : 'Trocar fundo para Azul Céu'}
      className={[
        'inline-flex items-center justify-center gap-1 h-9 px-2 rounded-btn',
        'bg-surface hover:bg-sand border-[1.5px] border-sepia shadow-hard-xs',
        'active:translate-y-[2px] active:shadow-none transition-all cursor-pointer shrink-0 touch-manipulation',
        className,
      ].join(' ')}
    >
      <span
        className={[
          'w-3.5 h-3.5 rounded-full border border-sepia transition-transform',
          isBlue ? 'scale-110 ring-2 ring-sepia/30' : 'opacity-65 scale-90',
        ].join(' ')}
        style={{ backgroundColor: '#A7D3F0' }}
      />
      <span
        className={[
          'w-3.5 h-3.5 rounded-full border border-sepia transition-transform',
          !isBlue ? 'scale-110 ring-2 ring-sepia/30' : 'opacity-65 scale-90',
        ].join(' ')}
        style={{ backgroundColor: '#F3B7C9' }}
      />
    </button>
  );
};
