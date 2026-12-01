import React from 'react';
import { AnimatedBirdSprite } from './AnimatedBirdSprite';
import { useThemePalette } from '../../hooks/useThemePalette';
import type { RoundModifier } from '../../types/game';

interface NightStarSpec {
  id: string;
  top: string;
  left: string;
  size: number;
  durationSec: number;
  delaySec: number;
  warm: boolean;
}

const NIGHT_STARS: NightStarSpec[] = [
  { id: 'st-1', top: '6%', left: '8%', size: 8, durationSec: 3.4, delaySec: -0.4, warm: true },
  { id: 'st-2', top: '12%', left: '24%', size: 5, durationSec: 4.6, delaySec: -1.8, warm: false },
  { id: 'st-3', top: '8%', left: '42%', size: 7, durationSec: 3.9, delaySec: -2.5, warm: true },
  { id: 'st-4', top: '15%', left: '61%', size: 5, durationSec: 5.1, delaySec: -0.9, warm: false },
  { id: 'st-5', top: '7%', left: '79%', size: 9, durationSec: 4.2, delaySec: -3.1, warm: true },
  { id: 'st-6', top: '19%', left: '92%', size: 6, durationSec: 3.7, delaySec: -1.2, warm: false },
  { id: 'st-7', top: '28%', left: '14%', size: 6, durationSec: 4.8, delaySec: -2.2, warm: false },
  { id: 'st-8', top: '34%', left: '86%', size: 8, durationSec: 3.5, delaySec: -0.7, warm: true },
  { id: 'st-9', top: '44%', left: '6%', size: 7, durationSec: 5.2, delaySec: -3.6, warm: true },
  { id: 'st-10', top: '52%', left: '93%', size: 5, durationSec: 4.1, delaySec: -1.5, warm: false },
  { id: 'st-11', top: '63%', left: '11%', size: 5, durationSec: 4.5, delaySec: -2.8, warm: false },
  { id: 'st-12', top: '68%', left: '88%', size: 7, durationSec: 3.8, delaySec: -0.3, warm: true },
  { id: 'st-13', top: '78%', left: '19%', size: 8, durationSec: 4.9, delaySec: -1.9, warm: true },
  { id: 'st-14', top: '82%', left: '74%', size: 5, durationSec: 3.6, delaySec: -2.4, warm: false },
  { id: 'st-15', top: '89%', left: '37%', size: 6, durationSec: 5.0, delaySec: -1.1, warm: true },
  { id: 'st-16', top: '86%', left: '91%', size: 6, durationSec: 4.3, delaySec: -3.0, warm: false },
];

interface AmbientBirdConfig {
  id: string;
  variant: 'gold' | 'blue';
  top: string;
  size: number;
  opacity: number;
  /** Tempo (s) para cruzar a tela de ponta a ponta */
  crossDurationSec: number;
  /** Delay negativo (s) para distribuir as aves pelo céu logo ao carregar */
  crossDelaySec: number;
  /** Ciclo sincronizado (ms) de 3 batidas de asa + planada em arco */
  cycleMs: number;
  /** Defasagem (ms) do ciclo de batida/arco para nunca baterem asas juntas */
  cycleDelayMs: number;
  direction: 'ltr' | 'rtl';
}

const AMBIENT_BIRDS: AmbientBirdConfig[] = [
  // Ave distante (menor, mais lenta e translúcida)
  {
    id: 'bird-far-1',
    variant: 'blue',
    top: '11%',
    size: 36,
    opacity: 0.4,
    crossDurationSec: 46,
    crossDelaySec: -14,
    cycleMs: 3300,
    cycleDelayMs: -900,
    direction: 'rtl',
  },
  // Ave mais próxima (maior, um pouco mais ágil)
  {
    id: 'bird-near-1',
    variant: 'gold',
    top: '20%',
    size: 54,
    opacity: 0.6,
    crossDurationSec: 25,
    crossDelaySec: -5,
    cycleMs: 2700,
    cycleDelayMs: -350,
    direction: 'ltr',
  },
  // Ave distante intermediária
  {
    id: 'bird-far-2',
    variant: 'gold',
    top: '48%',
    size: 40,
    opacity: 0.46,
    crossDurationSec: 38,
    crossDelaySec: -27,
    cycleMs: 3150,
    cycleDelayMs: -1850,
    direction: 'ltr',
  },
  // Ave mais próxima inferior
  {
    id: 'bird-near-2',
    variant: 'blue',
    top: '72%',
    size: 60,
    opacity: 0.64,
    crossDurationSec: 23,
    crossDelaySec: -11,
    cycleMs: 2650,
    cycleDelayMs: -1200,
    direction: 'rtl',
  },
  // Ave média-próxima na base
  {
    id: 'bird-near-3',
    variant: 'gold',
    top: '87%',
    size: 50,
    opacity: 0.56,
    crossDurationSec: 29,
    crossDelaySec: -20,
    cycleMs: 2950,
    cycleDelayMs: -2200,
    direction: 'ltr',
  },
];

const EXTRA_DOUBLE_FLOCK_BIRDS: AmbientBirdConfig[] = [
  {
    id: 'bird-double-1',
    variant: 'gold',
    top: '15%',
    size: 46,
    opacity: 0.56,
    crossDurationSec: 27,
    crossDelaySec: -8,
    cycleMs: 2800,
    cycleDelayMs: -600,
    direction: 'ltr',
  },
  {
    id: 'bird-double-2',
    variant: 'blue',
    top: '31%',
    size: 52,
    opacity: 0.58,
    crossDurationSec: 24,
    crossDelaySec: -16,
    cycleMs: 2600,
    cycleDelayMs: -1450,
    direction: 'rtl',
  },
  {
    id: 'bird-double-3',
    variant: 'gold',
    top: '58%',
    size: 44,
    opacity: 0.52,
    crossDurationSec: 32,
    crossDelaySec: -4,
    cycleMs: 3000,
    cycleDelayMs: -1100,
    direction: 'rtl',
  },
  {
    id: 'bird-double-4',
    variant: 'blue',
    top: '64%',
    size: 38,
    opacity: 0.45,
    crossDurationSec: 36,
    crossDelaySec: -22,
    cycleMs: 3200,
    cycleDelayMs: -2000,
    direction: 'ltr',
  },
  {
    id: 'bird-double-5',
    variant: 'gold',
    top: '80%',
    size: 56,
    opacity: 0.6,
    crossDurationSec: 22,
    crossDelaySec: -13,
    cycleMs: 2700,
    cycleDelayMs: -800,
    direction: 'rtl',
  },
];

interface AmbientBirdsLayerProps {
  modifier?: RoundModifier;
}

/**
 * Camada viva em aquarela no plano de fundo:
 * aves com profundidade (parallax) fazendo voo em arco (3 batidas + planada)
 * e reagindo às Rodadas Especiais (vento forte, ninho dourado, bando dobrado).
 */
export const AmbientBirdsLayer: React.FC<AmbientBirdsLayerProps> = ({
  modifier = 'normal',
}) => {
  const { theme } = useThemePalette();
  const isNight = theme === 'night';
  const isFastWind = modifier === 'fast_wind';
  const isGoldenNest = modifier === 'golden_nest';
  const isDoubleFlock = modifier === 'double_flock';

  const birdsToRender = isDoubleFlock
    ? [...AMBIENT_BIRDS, ...EXTRA_DOUBLE_FLOCK_BIRDS]
    : AMBIENT_BIRDS;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-0 select-none"
    >
      {/* Estrelinhas suaves piscando no tema Noite Estrelada Pastel */}
      {isNight &&
        NIGHT_STARS.map((star) => (
          <svg
            key={star.id}
            width={star.size}
            height={star.size}
            viewBox="0 0 12 12"
            style={{
              position: 'fixed',
              top: star.top,
              left: star.left,
              animationDuration: `${star.durationSec}s`,
              animationDelay: `${star.delaySec}s`,
            }}
            className="night-star pointer-events-none"
          >
            <path
              d="M6 0.5 L7.2 4.8 L11.5 6 L7.2 7.2 L6 11.5 L4.8 7.2 L0.5 6 L4.8 4.8 Z"
              fill={star.warm ? '#F7E7B4' : '#DCE8FF'}
            />
          </svg>
        ))}

      {/* Aves voando continuamente ao fundo */}
      {birdsToRender.map((bird) => {
        const crossDurationSec = isFastWind
          ? Number((bird.crossDurationSec / 2.2).toFixed(2))
          : bird.crossDurationSec;
        const crossDelaySec = isFastWind
          ? Number((bird.crossDelaySec / 2.2).toFixed(2))
          : bird.crossDelaySec;
        const cycleMs = isFastWind ? Math.round(bird.cycleMs / 1.45) : bird.cycleMs;
        const variant = isGoldenNest ? 'gold' : bird.variant;
        const boundClass = isFastWind
          ? bird.direction === 'ltr'
            ? 'ambient-bound-ltr-wind'
            : 'ambient-bound-rtl-wind'
          : bird.direction === 'ltr'
          ? 'ambient-bound-ltr'
          : 'ambient-bound-rtl';

        return (
          <div
            key={bird.id}
            style={{
              top: bird.top,
              opacity: isGoldenNest ? Math.min(0.85, bird.opacity + 0.14) : bird.opacity,
              animationDuration: `${crossDurationSec}s`,
              animationDelay: `${crossDelaySec}s`,
            }}
            className={
              bird.direction === 'ltr'
                ? 'ambient-bird-track ambient-fly-ltr'
                : 'ambient-bird-track ambient-fly-rtl'
            }
          >
            <div
              className={[
                boundClass,
                isGoldenNest ? 'drop-shadow-[0_0_8px_rgba(245,197,66,0.75)]' : '',
              ].join(' ')}
              style={{
                animationDuration: `${cycleMs}ms`,
                animationDelay: `${bird.cycleDelayMs}ms`,
              }}
            >
              <AnimatedBirdSprite
                variant={variant}
                size={bird.size}
                direction={bird.direction === 'rtl' ? 'left' : 'right'}
                mode="ambient"
                flapDurationMs={cycleMs}
                animationDelayMs={bird.cycleDelayMs}
              />
            </div>
          </div>
        );
      })}

      {/* Galhinhos de aquarela emoldurando os cantos (desktop/tablet) */}
      <img
        src="/art/twig.webp"
        alt=""
        draggable={false}
        className="hidden md:block fixed bottom-1 right-1 w-36 lg:w-44 opacity-75 object-contain"
      />
      <img
        src="/art/twig.webp"
        alt=""
        draggable={false}
        className="hidden md:block fixed bottom-1 left-1 w-36 lg:w-44 opacity-75 object-contain -scale-x-100"
      />
      <img
        src="/art/twig.webp"
        alt=""
        draggable={false}
        className="hidden lg:block fixed top-14 right-1 w-32 opacity-60 object-contain -scale-y-100"
      />
      <img
        src="/art/twig.webp"
        alt=""
        draggable={false}
        className="hidden lg:block fixed top-14 left-1 w-32 opacity-60 object-contain -scale-x-100 -scale-y-100"
      />
    </div>
  );
};
