import React from 'react';
import { AnimatedBirdSprite } from './AnimatedBirdSprite';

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

/**
 * Camada viva em aquarela no plano de fundo:
 * 5 aves com profundidade (parallax) fazendo voo em arco (3 batidas + planada)
 * e galhinhos em aquarela emoldurando os cantos em desktop/tablet.
 */
export const AmbientBirdsLayer: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-0 select-none"
    >
      {/* Aves voando continuamente ao fundo */}
      {AMBIENT_BIRDS.map((bird) => (
        <div
          key={bird.id}
          style={{
            top: bird.top,
            opacity: bird.opacity,
            animationDuration: `${bird.crossDurationSec}s`,
            animationDelay: `${bird.crossDelaySec}s`,
          }}
          className={
            bird.direction === 'ltr'
              ? 'ambient-bird-track ambient-fly-ltr'
              : 'ambient-bird-track ambient-fly-rtl'
          }
        >
          <div
            className={bird.direction === 'ltr' ? 'ambient-bound-ltr' : 'ambient-bound-rtl'}
            style={{
              animationDuration: `${bird.cycleMs}ms`,
              animationDelay: `${bird.cycleDelayMs}ms`,
            }}
          >
            <AnimatedBirdSprite
              variant={bird.variant}
              size={bird.size}
              direction={bird.direction === 'rtl' ? 'left' : 'right'}
              mode="ambient"
              flapDurationMs={bird.cycleMs}
              animationDelayMs={bird.cycleDelayMs}
            />
          </div>
        </div>
      ))}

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
