import React, { useEffect, useState } from 'react';
import { useThemePalette } from '../../hooks/useThemePalette';
import type { RoundModifier } from '../../types/game';

interface SpecialRoundAtmosphereProps {
  modifier?: RoundModifier;
}

type VisualAtmosphereModifier = 'fast_wind' | 'golden_nest' | 'double_flock';

function isVisualModifier(mod?: RoundModifier): mod is VisualAtmosphereModifier {
  return mod === 'fast_wind' || mod === 'golden_nest' || mod === 'double_flock';
}

interface RainDropSpec {
  id: string;
  left: string;
  height: number;
  width: number;
  durationSec: number;
  delaySec: number;
  opacity: number;
}

// 28 riscos finos de chuva diagonal distribuídos por toda a tela (GPU-only)
const RAIN_DROPS: RainDropSpec[] = [
  { id: 'r-1', left: '2%', height: 28, width: 1.5, durationSec: 0.78, delaySec: -0.12, opacity: 0.44 },
  { id: 'r-2', left: '6%', height: 36, width: 2, durationSec: 0.64, delaySec: -0.45, opacity: 0.52 },
  { id: 'r-3', left: '10%', height: 24, width: 1.5, durationSec: 0.92, delaySec: -0.28, opacity: 0.34 },
  { id: 'r-4', left: '14%', height: 40, width: 2, durationSec: 0.68, delaySec: -0.61, opacity: 0.5 },
  { id: 'r-5', left: '18%', height: 30, width: 1.5, durationSec: 0.84, delaySec: -0.05, opacity: 0.38 },
  { id: 'r-6', left: '22%', height: 34, width: 1.5, durationSec: 0.72, delaySec: -0.52, opacity: 0.48 },
  { id: 'r-7', left: '26%', height: 22, width: 1.5, durationSec: 0.98, delaySec: -0.33, opacity: 0.32 },
  { id: 'r-8', left: '30%', height: 38, width: 2, durationSec: 0.66, delaySec: -0.19, opacity: 0.54 },
  { id: 'r-9', left: '34%', height: 26, width: 1.5, durationSec: 0.88, delaySec: -0.71, opacity: 0.36 },
  { id: 'r-10', left: '38%', height: 42, width: 2, durationSec: 0.62, delaySec: -0.41, opacity: 0.52 },
  { id: 'r-11', left: '42%', height: 30, width: 1.5, durationSec: 0.8, delaySec: -0.08, opacity: 0.4 },
  { id: 'r-12', left: '46%', height: 34, width: 1.5, durationSec: 0.74, delaySec: -0.56, opacity: 0.46 },
  { id: 'r-13', left: '50%', height: 26, width: 1.5, durationSec: 0.94, delaySec: -0.24, opacity: 0.34 },
  { id: 'r-14', left: '54%', height: 40, width: 2, durationSec: 0.65, delaySec: -0.63, opacity: 0.54 },
  { id: 'r-15', left: '58%', height: 28, width: 1.5, durationSec: 0.82, delaySec: -0.16, opacity: 0.4 },
  { id: 'r-16', left: '62%', height: 36, width: 2, durationSec: 0.7, delaySec: -0.48, opacity: 0.48 },
  { id: 'r-17', left: '66%', height: 24, width: 1.5, durationSec: 0.96, delaySec: -0.31, opacity: 0.32 },
  { id: 'r-18', left: '70%', height: 44, width: 2, durationSec: 0.63, delaySec: -0.58, opacity: 0.55 },
  { id: 'r-19', left: '74%', height: 30, width: 1.5, durationSec: 0.86, delaySec: -0.1, opacity: 0.38 },
  { id: 'r-20', left: '78%', height: 34, width: 1.5, durationSec: 0.72, delaySec: -0.44, opacity: 0.46 },
  { id: 'r-21', left: '82%', height: 26, width: 1.5, durationSec: 0.9, delaySec: -0.22, opacity: 0.36 },
  { id: 'r-22', left: '86%', height: 38, width: 2, durationSec: 0.67, delaySec: -0.55, opacity: 0.5 },
  { id: 'r-23', left: '90%', height: 28, width: 1.5, durationSec: 0.84, delaySec: -0.36, opacity: 0.42 },
  { id: 'r-24', left: '94%', height: 36, width: 2, durationSec: 0.71, delaySec: -0.14, opacity: 0.48 },
  { id: 'r-25', left: '98%', height: 24, width: 1.5, durationSec: 0.95, delaySec: -0.66, opacity: 0.35 },
  { id: 'r-26', left: '103%', height: 34, width: 2, durationSec: 0.69, delaySec: -0.29, opacity: 0.46 },
  { id: 'r-27', left: '108%', height: 30, width: 1.5, durationSec: 0.79, delaySec: -0.49, opacity: 0.4 },
  { id: 'r-28', left: '113%', height: 38, width: 2, durationSec: 0.66, delaySec: -0.18, opacity: 0.48 },
];

interface GoldParticleSpec {
  id: string;
  left: string;
  size: number;
  durationSec: number;
  delaySec: number;
  star: boolean;
}

// 20 partículas/estrelinhas douradas subindo lentamente
const GOLDEN_PARTICLES: GoldParticleSpec[] = [
  { id: 'gp-1', left: '5%', size: 8, durationSec: 7.4, delaySec: -0.8, star: true },
  { id: 'gp-2', left: '11%', size: 5, durationSec: 8.6, delaySec: -3.2, star: false },
  { id: 'gp-3', left: '16%', size: 10, durationSec: 6.8, delaySec: -5.1, star: true },
  { id: 'gp-4', left: '21%', size: 6, durationSec: 9.1, delaySec: -1.6, star: false },
  { id: 'gp-5', left: '27%', size: 9, durationSec: 7.9, delaySec: -4.4, star: true },
  { id: 'gp-6', left: '32%', size: 5, durationSec: 6.4, delaySec: -2.3, star: false },
  { id: 'gp-7', left: '38%', size: 11, durationSec: 8.2, delaySec: -6.0, star: true },
  { id: 'gp-8', left: '43%', size: 6, durationSec: 7.1, delaySec: -0.4, star: false },
  { id: 'gp-9', left: '49%', size: 8, durationSec: 9.4, delaySec: -3.9, star: true },
  { id: 'gp-10', left: '54%', size: 5, durationSec: 6.9, delaySec: -5.5, star: false },
  { id: 'gp-11', left: '60%', size: 10, durationSec: 7.7, delaySec: -1.9, star: true },
  { id: 'gp-12', left: '65%', size: 6, durationSec: 8.9, delaySec: -4.8, star: false },
  { id: 'gp-13', left: '70%', size: 9, durationSec: 6.5, delaySec: -2.7, star: true },
  { id: 'gp-14', left: '76%', size: 5, durationSec: 9.2, delaySec: -6.3, star: false },
  { id: 'gp-15', left: '81%', size: 11, durationSec: 7.5, delaySec: -1.1, star: true },
  { id: 'gp-16', left: '86%', size: 6, durationSec: 8.4, delaySec: -3.6, star: false },
  { id: 'gp-17', left: '91%', size: 8, durationSec: 6.7, delaySec: -5.2, star: true },
  { id: 'gp-18', left: '95%', size: 5, durationSec: 9.6, delaySec: -2.0, star: false },
  { id: 'gp-19', left: '24%', size: 7, durationSec: 8.0, delaySec: -6.8, star: true },
  { id: 'gp-20', left: '73%', size: 7, durationSec: 7.2, delaySec: -4.1, star: true },
];

/**
 * Atmosfera visual em CSS puro (GPU) para Rodadas Especiais:
 * - fast_wind: céu tempestuoso, chuva diagonal e relâmpagos sutis
 * - golden_nest: vinheta quente e partículas/estrelinhas douradas subindo
 * - double_flock: marca d'água 2× estilizada e vinheta coral/âmbar de tensão
 */
export const SpecialRoundAtmosphere: React.FC<SpecialRoundAtmosphereProps> = ({
  modifier = 'normal',
}) => {
  const { theme } = useThemePalette();
  const isNight = theme === 'night';
  const activeVisual = isVisualModifier(modifier) ? modifier : null;

  // Mantém o último clima montado durante os 700ms de fade-out ao voltar para 'normal'
  const [renderedModifier, setRenderedModifier] = useState<VisualAtmosphereModifier | null>(
    activeVisual
  );

  useEffect(() => {
    if (activeVisual) {
      setRenderedModifier(activeVisual);
      return;
    }
    const timer = window.setTimeout(() => {
      setRenderedModifier(null);
    }, 720);
    return () => window.clearTimeout(timer);
  }, [activeVisual]);

  if (!renderedModifier) return null;

  const isVisible = Boolean(activeVisual);

  return (
    <div
      aria-hidden="true"
      data-atmosphere={renderedModifier}
      className={[
        'fixed inset-0 pointer-events-none z-[5] overflow-hidden select-none transition-opacity duration-700',
        isVisible ? 'opacity-100' : 'opacity-0',
      ].join(' ')}
    >
      {renderedModifier === 'fast_wind' && (
        <>
          {/* Céu tempestuoso translúcido */}
          <div
            className={[
              'absolute inset-0 transition-colors duration-700',
              isNight ? 'bg-slate-950/35' : 'bg-slate-900/20',
            ].join(' ')}
          />

          {/* Vinheta fria superior para reforçar nuvens carregadas */}
          <div
            className="absolute inset-x-0 top-0 h-44"
            style={{
              background: isNight
                ? 'linear-gradient(to bottom, rgba(15, 23, 42, 0.45), transparent)'
                : 'linear-gradient(to bottom, rgba(30, 41, 59, 0.24), transparent)',
            }}
          />

          {/* Chuva diagonal em CSS puro (GPU translate3d) */}
          <div className="absolute inset-0 overflow-hidden">
            {RAIN_DROPS.map((drop) => (
              <span
                key={drop.id}
                style={{
                  left: drop.left,
                  width: `${drop.width}px`,
                  height: `${drop.height}px`,
                  opacity: isNight ? Math.min(0.75, drop.opacity + 0.18) : drop.opacity,
                  animationDuration: `${drop.durationSec}s`,
                  animationDelay: `${drop.delaySec}s`,
                }}
                className={[
                  'special-rain-drop absolute top-0 rounded-full',
                  isNight
                    ? 'bg-gradient-to-b from-transparent via-sky-200/90 to-white/90'
                    : 'bg-gradient-to-b from-transparent via-slate-600/50 to-sky-800/60',
                ].join(' ')}
              />
            ))}
          </div>

          {/* Silhuetas sutis de relâmpago nos cantos superiores */}
          <svg
            viewBox="0 0 64 140"
            className="special-bolt-a absolute top-6 left-[5%] sm:left-[9%] w-12 sm:w-16 h-28 sm:h-36 drop-shadow-[0_0_12px_rgba(186,230,253,0.85)]"
            fill="none"
          >
            <path
              d="M36 4 L18 54 L34 54 L14 134 L48 64 L32 64 L48 4 Z"
              fill={isNight ? '#E0F2FE' : '#F8FAFC'}
            />
          </svg>
          <svg
            viewBox="0 0 64 140"
            className="special-bolt-b absolute top-10 right-[6%] sm:right-[10%] w-10 sm:w-14 h-24 sm:h-32 drop-shadow-[0_0_10px_rgba(186,230,253,0.75)]"
            fill="none"
          >
            <path
              d="M28 6 L44 50 L30 50 L48 128 L16 62 L30 62 L18 6 Z"
              fill={isNight ? '#BAE6FD' : '#F0F9FF'}
            />
          </svg>

          {/* Flash rápido e suave de relâmpago */}
          <div className="special-lightning-flash absolute inset-0 bg-[#DCEEFF]" />
        </>
      )}

      {renderedModifier === 'golden_nest' && (
        <>
          {/* Vinheta radial dourada quente nas bordas */}
          <div
            className="absolute inset-0"
            style={{
              background: isNight
                ? 'radial-gradient(circle at 50% 45%, rgba(245, 197, 66, 0.03) 34%, rgba(245, 197, 66, 0.24) 100%)'
                : 'radial-gradient(circle at 50% 45%, rgba(245, 197, 66, 0.02) 38%, rgba(245, 197, 66, 0.22) 100%)',
            }}
          />

          {/* Partículas e estrelinhas douradas subindo lentamente */}
          <div className="absolute inset-0 overflow-hidden">
            {GOLDEN_PARTICLES.map((p) => (
              <span
                key={p.id}
                style={{
                  left: p.left,
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  animationDuration: `${p.durationSec}s`,
                  animationDelay: `${p.delaySec}s`,
                }}
                className="special-gold-particle absolute top-0 flex items-center justify-center"
              >
                {p.star ? (
                  <svg
                    width={p.size}
                    height={p.size}
                    viewBox="0 0 12 12"
                    className="drop-shadow-[0_0_6px_rgba(245,197,66,0.8)]"
                  >
                    <path
                      d="M6 0.4 L7.3 4.7 L11.6 6 L7.3 7.3 L6 11.6 L4.7 7.3 L0.4 6 L4.7 4.7 Z"
                      fill={isNight ? '#FDE68A' : '#EAB308'}
                    />
                  </svg>
                ) : (
                  <span
                    className="w-full h-full rounded-full"
                    style={{
                      backgroundColor: isNight ? '#FDE047' : '#F5C542',
                      boxShadow: '0 0 8px rgba(245, 197, 66, 0.85)',
                    }}
                  />
                )}
              </span>
            ))}
          </div>
        </>
      )}

      {renderedModifier === 'double_flock' && (
        <>
          {/* Vinheta coral/âmbar nas bordas para clima de aposta alta */}
          <div
            className="absolute inset-0"
            style={{
              background: isNight
                ? 'radial-gradient(circle at 50% 50%, transparent 45%, rgba(242, 120, 102, 0.2) 82%, rgba(238, 188, 62, 0.24) 100%)'
                : 'radial-gradient(circle at 50% 50%, transparent 48%, rgba(224, 90, 71, 0.14) 82%, rgba(234, 179, 8, 0.2) 100%)',
            }}
          />

          {/* Marca d'água tipográfica 2× grande, estilizada e suave ao fundo (visível ao redor dos cards) */}
          <div className="absolute inset-0 flex items-center justify-center">
            <span
              className={[
                'special-double-pulse font-display font-extrabold tracking-tighter leading-none select-none',
                'text-[min(82vw,600px)]',
                isNight ? 'text-[#F27866] opacity-[0.12]' : 'text-rebel-coral opacity-[0.09]',
              ].join(' ')}
            >
              2×
            </span>
          </div>
        </>
      )}
    </div>
  );
};
