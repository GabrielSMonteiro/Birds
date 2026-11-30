import React from 'react';

interface AmbientBirdConfig {
  id: string;
  src: string;
  top: string;
  size: number;
  opacity: number;
  durationSec: number;
  delaySec: number;
  bobDurationSec: number;
  direction: 'ltr' | 'rtl';
}

const AMBIENT_BIRDS: AmbientBirdConfig[] = [
  {
    id: 'bird-1',
    src: '/art/fly-gold.webp',
    top: '8%',
    size: 46,
    opacity: 0.56,
    durationSec: 32,
    delaySec: -6,
    bobDurationSec: 3.6,
    direction: 'ltr',
  },
  {
    id: 'bird-2',
    src: '/art/fly-blue.webp',
    top: '22%',
    size: 38,
    opacity: 0.45,
    durationSec: 42,
    delaySec: -19,
    bobDurationSec: 4.1,
    direction: 'rtl',
  },
  {
    id: 'bird-3',
    src: '/art/fly-gold.webp',
    top: '48%',
    size: 56,
    opacity: 0.42,
    durationSec: 38,
    delaySec: -28,
    bobDurationSec: 3.9,
    direction: 'ltr',
  },
  {
    id: 'bird-4',
    src: '/art/fly-blue.webp',
    top: '74%',
    size: 62,
    opacity: 0.62,
    durationSec: 26,
    delaySec: -11,
    bobDurationSec: 3.3,
    direction: 'rtl',
  },
  {
    id: 'bird-5',
    src: '/art/fly-gold.webp',
    top: '88%',
    size: 42,
    opacity: 0.5,
    durationSec: 46,
    delaySec: -34,
    bobDurationSec: 4.4,
    direction: 'ltr',
  },
];

/**
 * Camada viva em aquarela no plano de fundo:
 * 5 aves cruzando lentamente com flutuação senoidal (CSS GPU puro)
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
            animationDuration: `${bird.durationSec}s`,
            animationDelay: `${bird.delaySec}s`,
          }}
          className={
            bird.direction === 'ltr'
              ? 'ambient-bird-track ambient-fly-ltr'
              : 'ambient-bird-track ambient-fly-rtl'
          }
        >
          <div
            className="ambient-bird-bob"
            style={{ animationDuration: `${bird.bobDurationSec}s` }}
          >
            <img
              src={bird.src}
              alt=""
              draggable={false}
              width={bird.size}
              height={bird.size}
              style={{
                width: bird.size,
                height: bird.size,
                transform: bird.direction === 'rtl' ? 'scaleX(-1)' : undefined,
              }}
              className="object-contain"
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
