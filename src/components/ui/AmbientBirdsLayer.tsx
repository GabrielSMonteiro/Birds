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

interface SkyMotifSpec {
  id: string;
  top: string;
  left: string;
  size: number;
  durationSec: number;
  delaySec: number;
  kind: 'primary' | 'spark';
  tone: 'a' | 'b';
}

// Tema Azul Céu: nuvenzinhas delicadas + brilhos de céu claro
const BLUE_SKY_MOTIFS: SkyMotifSpec[] = [
  { id: 'bl-1', top: '7%', left: '14%', size: 46, durationSec: 7.4, delaySec: -1.1, kind: 'primary', tone: 'a' },
  { id: 'bl-2', top: '12%', left: '78%', size: 54, durationSec: 8.6, delaySec: -3.8, kind: 'primary', tone: 'b' },
  { id: 'bl-3', top: '31%', left: '6%', size: 40, durationSec: 7.9, delaySec: -2.4, kind: 'primary', tone: 'b' },
  { id: 'bl-4', top: '42%', left: '89%', size: 48, durationSec: 8.2, delaySec: -5.0, kind: 'primary', tone: 'a' },
  { id: 'bl-5', top: '67%', left: '8%', size: 44, durationSec: 7.1, delaySec: -0.7, kind: 'primary', tone: 'a' },
  { id: 'bl-6', top: '76%', left: '86%', size: 42, durationSec: 8.8, delaySec: -4.2, kind: 'primary', tone: 'b' },
  { id: 'bl-7', top: '9%', left: '36%', size: 9, durationSec: 3.8, delaySec: -0.6, kind: 'spark', tone: 'a' },
  { id: 'bl-8', top: '16%', left: '62%', size: 7, durationSec: 4.5, delaySec: -2.1, kind: 'spark', tone: 'b' },
  { id: 'bl-9', top: '24%', left: '92%', size: 8, durationSec: 3.6, delaySec: -1.4, kind: 'spark', tone: 'a' },
  { id: 'bl-10', top: '53%', left: '5%', size: 8, durationSec: 4.9, delaySec: -3.0, kind: 'spark', tone: 'b' },
  { id: 'bl-11', top: '60%', left: '93%', size: 9, durationSec: 4.1, delaySec: -0.9, kind: 'spark', tone: 'a' },
  { id: 'bl-12', top: '87%', left: '28%', size: 7, durationSec: 4.4, delaySec: -2.7, kind: 'spark', tone: 'b' },
  { id: 'bl-13', top: '90%', left: '68%', size: 8, durationSec: 3.9, delaySec: -1.8, kind: 'spark', tone: 'a' },
];

// Tema Rosa Primavera: pétalas de cerejeira e florzinhas sutis
const PINK_BLOSSOM_MOTIFS: SkyMotifSpec[] = [
  { id: 'pk-1', top: '8%', left: '16%', size: 15, durationSec: 5.4, delaySec: -0.9, kind: 'primary', tone: 'a' },
  { id: 'pk-2', top: '14%', left: '31%', size: 12, durationSec: 6.2, delaySec: -2.6, kind: 'spark', tone: 'b' },
  { id: 'pk-3', top: '9%', left: '58%', size: 13, durationSec: 5.8, delaySec: -1.4, kind: 'primary', tone: 'b' },
  { id: 'pk-4', top: '12%', left: '81%', size: 16, durationSec: 6.4, delaySec: -3.5, kind: 'spark', tone: 'a' },
  { id: 'pk-5', top: '26%', left: '7%', size: 14, durationSec: 5.6, delaySec: -2.0, kind: 'spark', tone: 'a' },
  { id: 'pk-6', top: '34%', left: '91%', size: 15, durationSec: 6.0, delaySec: -0.5, kind: 'primary', tone: 'a' },
  { id: 'pk-7', top: '48%', left: '5%', size: 13, durationSec: 5.2, delaySec: -3.1, kind: 'primary', tone: 'b' },
  { id: 'pk-8', top: '56%', left: '93%', size: 14, durationSec: 6.5, delaySec: -1.7, kind: 'spark', tone: 'b' },
  { id: 'pk-9', top: '69%', left: '11%', size: 15, durationSec: 5.9, delaySec: -4.1, kind: 'primary', tone: 'a' },
  { id: 'pk-10', top: '74%', left: '87%', size: 13, durationSec: 5.5, delaySec: -2.3, kind: 'primary', tone: 'b' },
  { id: 'pk-11', top: '86%', left: '24%', size: 14, durationSec: 6.1, delaySec: -1.1, kind: 'spark', tone: 'a' },
  { id: 'pk-12', top: '90%', left: '48%', size: 11, durationSec: 5.3, delaySec: -3.4, kind: 'primary', tone: 'a' },
  { id: 'pk-13', top: '87%', left: '73%', size: 15, durationSec: 6.3, delaySec: -0.8, kind: 'spark', tone: 'b' },
  { id: 'pk-14', top: '21%', left: '94%', size: 11, durationSec: 5.7, delaySec: -2.9, kind: 'primary', tone: 'b' },
];

// Tema Verde Bosque: folhinhas em aquarela e pontinhos dourados de sol
const GREEN_FOREST_MOTIFS: SkyMotifSpec[] = [
  { id: 'gr-1', top: '8%', left: '15%', size: 16, durationSec: 5.6, delaySec: -0.7, kind: 'primary', tone: 'a' },
  { id: 'gr-2', top: '13%', left: '34%', size: 8, durationSec: 4.2, delaySec: -2.3, kind: 'spark', tone: 'b' },
  { id: 'gr-3', top: '9%', left: '60%', size: 14, durationSec: 6.1, delaySec: -1.5, kind: 'primary', tone: 'b' },
  { id: 'gr-4', top: '15%', left: '83%', size: 15, durationSec: 5.4, delaySec: -3.2, kind: 'primary', tone: 'a' },
  { id: 'gr-5', top: '27%', left: '6%', size: 9, durationSec: 3.9, delaySec: -1.9, kind: 'spark', tone: 'a' },
  { id: 'gr-6', top: '36%', left: '91%', size: 15, durationSec: 6.3, delaySec: -0.4, kind: 'primary', tone: 'b' },
  { id: 'gr-7', top: '49%', left: '5%', size: 14, durationSec: 5.8, delaySec: -2.8, kind: 'primary', tone: 'a' },
  { id: 'gr-8', top: '54%', left: '93%', size: 8, durationSec: 4.6, delaySec: -1.1, kind: 'spark', tone: 'b' },
  { id: 'gr-9', top: '68%', left: '10%', size: 16, durationSec: 6.0, delaySec: -3.7, kind: 'primary', tone: 'b' },
  { id: 'gr-10', top: '72%', left: '88%', size: 10, durationSec: 4.1, delaySec: -2.2, kind: 'spark', tone: 'a' },
  { id: 'gr-11', top: '85%', left: '22%', size: 14, durationSec: 5.5, delaySec: -0.9, kind: 'primary', tone: 'a' },
  { id: 'gr-12', top: '90%', left: '52%', size: 8, durationSec: 4.4, delaySec: -3.0, kind: 'spark', tone: 'b' },
  { id: 'gr-13', top: '87%', left: '75%', size: 15, durationSec: 5.9, delaySec: -1.6, kind: 'primary', tone: 'b' },
  { id: 'gr-14', top: '22%', left: '94%', size: 8, durationSec: 3.7, delaySec: -2.5, kind: 'spark', tone: 'a' },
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

      {/* Motivos delicados do tema Azul Céu (nuvenzinhas + brilhos solares) */}
      {theme === 'blue' &&
        BLUE_SKY_MOTIFS.map((item) =>
          item.kind === 'primary' ? (
            <svg
              key={item.id}
              width={item.size}
              height={Math.round(item.size * 0.6)}
              viewBox="0 0 48 28"
              style={{
                position: 'fixed',
                top: item.top,
                left: item.left,
                animationDuration: `${item.durationSec}s`,
                animationDelay: `${item.delaySec}s`,
              }}
              className="theme-cloud-float pointer-events-none drop-shadow-[0_2px_4px_rgba(143,190,235,0.28)]"
            >
              <path
                d="M12 24 H37 C41.5 24 45 20.8 45 16.8 C45 13 42.1 10 38.4 9.6 C37 5.2 32.8 2 27.8 2 C22.5 2 18.1 5.6 17 10.4 C16.3 10.2 15.6 10 14.8 10 C10.5 10 7 13.2 7 17.2 C7 21 9.2 24 12 24 Z"
                fill={item.tone === 'a' ? '#FFFFFF' : '#F4F9FF'}
                fillOpacity={item.tone === 'a' ? 0.94 : 0.86}
                stroke="#C5DFF6"
                strokeWidth="1.1"
              />
            </svg>
          ) : (
            <svg
              key={item.id}
              width={item.size}
              height={item.size}
              viewBox="0 0 12 12"
              style={{
                position: 'fixed',
                top: item.top,
                left: item.left,
                animationDuration: `${item.durationSec}s`,
                animationDelay: `${item.delaySec}s`,
              }}
              className="night-star pointer-events-none"
            >
              <path
                d="M6 0.5 L7.2 4.8 L11.5 6 L7.2 7.2 L6 11.5 L4.8 7.2 L0.5 6 L4.8 4.8 Z"
                fill={item.tone === 'a' ? '#FFFFFF' : '#F4D576'}
              />
            </svg>
          )
        )}

      {/* Motivos delicados do tema Rosa Primavera (pétalas de cerejeira + florzinhas) */}
      {theme === 'pink' &&
        PINK_BLOSSOM_MOTIFS.map((item) =>
          item.kind === 'primary' ? (
            <svg
              key={item.id}
              width={item.size}
              height={item.size}
              viewBox="0 0 16 16"
              style={{
                position: 'fixed',
                top: item.top,
                left: item.left,
                animationDuration: `${item.durationSec}s`,
                animationDelay: `${item.delaySec}s`,
              }}
              className="theme-petal-sway pointer-events-none"
            >
              <path
                d="M8 1.2 C11.6 2.8 13.8 7.2 11.4 11.8 C10.2 13.9 8.8 14.8 8 14.8 C7.2 14.8 5.8 13.9 4.6 11.8 C2.2 7.2 4.4 2.8 8 1.2 Z"
                fill={item.tone === 'a' ? '#F3A9C3' : '#F7C4D7'}
                fillOpacity="0.82"
              />
            </svg>
          ) : (
            <svg
              key={item.id}
              width={item.size}
              height={item.size}
              viewBox="0 0 18 18"
              style={{
                position: 'fixed',
                top: item.top,
                left: item.left,
                animationDuration: `${item.durationSec}s`,
                animationDelay: `${item.delaySec}s`,
              }}
              className="theme-petal-sway pointer-events-none"
            >
              <g fill={item.tone === 'a' ? '#F5B5CB' : '#FFFFFF'} fillOpacity="0.86">
                <circle cx="9" cy="4.2" r="2.9" />
                <circle cx="13.5" cy="7.5" r="2.9" />
                <circle cx="11.8" cy="12.8" r="2.9" />
                <circle cx="6.2" cy="12.8" r="2.9" />
                <circle cx="4.5" cy="7.5" r="2.9" />
              </g>
              <circle cx="9" cy="9" r="2" fill="#F4D37C" />
            </svg>
          )
        )}

      {/* Motivos delicados do tema Verde Bosque (folhinhas + pontinhos de sol) */}
      {theme === 'green' &&
        GREEN_FOREST_MOTIFS.map((item) =>
          item.kind === 'primary' ? (
            <svg
              key={item.id}
              width={item.size}
              height={item.size}
              viewBox="0 0 18 18"
              style={{
                position: 'fixed',
                top: item.top,
                left: item.left,
                animationDuration: `${item.durationSec}s`,
                animationDelay: `${item.delaySec}s`,
              }}
              className="theme-leaf-sway pointer-events-none"
            >
              <path
                d="M15.2 2.8 C9.4 2.8 4.4 6.2 3.2 14.8 C11.8 13.6 15.2 8.6 15.2 2.8 Z"
                fill={item.tone === 'a' ? '#8AC59A' : '#ABD9B7'}
                fillOpacity="0.8"
              />
              <path
                d="M4.2 13.8 L12.6 5.4"
                stroke="#5F9A70"
                strokeOpacity="0.45"
                strokeWidth="1.1"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <svg
              key={item.id}
              width={item.size}
              height={item.size}
              viewBox="0 0 12 12"
              style={{
                position: 'fixed',
                top: item.top,
                left: item.left,
                animationDuration: `${item.durationSec}s`,
                animationDelay: `${item.delaySec}s`,
              }}
              className="night-star pointer-events-none"
            >
              <path
                d="M6 0.5 L7.2 4.8 L11.5 6 L7.2 7.2 L6 11.5 L4.8 7.2 L0.5 6 L4.8 4.8 Z"
                fill={item.tone === 'a' ? '#E7CC72' : '#FFFFFF'}
              />
            </svg>
          )
        )}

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

      {/* Galhinhos de aquarela brotando das 4 bordas da tela (desktop/tablet) */}
      <img
        src="/art/twig.webp"
        alt=""
        draggable={false}
        style={{ transform: 'rotate(8deg)' }}
        className="hidden md:block fixed -bottom-9 -right-8 w-44 lg:w-56 opacity-80 object-contain"
      />
      <img
        src="/art/twig.webp"
        alt=""
        draggable={false}
        style={{ transform: 'scaleX(-1) rotate(8deg)' }}
        className="hidden md:block fixed -bottom-9 -left-8 w-44 lg:w-56 opacity-80 object-contain"
      />
      <img
        src="/art/twig.webp"
        alt=""
        draggable={false}
        style={{ transform: 'scaleY(-1) rotate(8deg)' }}
        className="hidden lg:block fixed -top-9 -right-8 w-44 lg:w-52 opacity-70 object-contain"
      />
      <img
        src="/art/twig.webp"
        alt=""
        draggable={false}
        style={{ transform: 'scale(-1, -1) rotate(8deg)' }}
        className="hidden lg:block fixed -top-9 -left-8 w-44 lg:w-52 opacity-70 object-contain"
      />
    </div>
  );
};
