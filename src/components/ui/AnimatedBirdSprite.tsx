import React from 'react';

export type BirdSpriteVariant =
  | 'gold'
  | 'blue'
  | 'arara'
  | 'tucano'
  | 'beija-flor'
  | 'coruja';

export type BirdFlapStyle = 'ambient' | 'flight' | 'soar' | 'flutter' | 'glide';

export interface AnimatedBirdSpriteProps {
  variant: BirdSpriteVariant;
  size: number;
  direction?: 'right' | 'left';
  mode?: 'ambient' | 'flight';
  flapStyle?: BirdFlapStyle;
  flapDurationMs?: number;
  animationDelayMs?: number;
  className?: string;
}

const SPRITE_SRC: Record<BirdSpriteVariant, string> = {
  gold: '/art/fly-gold-sprite.webp',
  blue: '/art/fly-blue-sprite.webp',
  arara: '/art/fly-arara-sprite.webp',
  tucano: '/art/fly-tucano-sprite.webp',
  'beija-flor': '/art/fly-beija-flor-sprite.webp',
  coruja: '/art/fly-coruja-sprite.webp',
};

const SPRITE_CLASS_MAP: Record<BirdFlapStyle, string> = {
  ambient: 'bird-sprite-ambient',
  flight: 'bird-sprite-flight',
  soar: 'bird-sprite-soar',
  flutter: 'bird-sprite-flutter',
  glide: 'bird-sprite-glide',
};

const DEFAULT_DURATION_MS: Record<BirdFlapStyle, number> = {
  ambient: 2800,
  flight: 340,
  soar: 3200,
  flutter: 260,
  glide: 3800,
};

/**
 * Sprite animado em aquarela (4 quadros sequenciais distintos 1024x256) renderizado via
 * background-image + CSS steps(1, end), leve na GPU e com ritmos naturais por espécie.
 */
export const AnimatedBirdSprite: React.FC<AnimatedBirdSpriteProps> = ({
  variant,
  size,
  direction = 'right',
  mode = 'flight',
  flapStyle,
  flapDurationMs,
  animationDelayMs,
  className = '',
}) => {
  const resolvedStyle: BirdFlapStyle = flapStyle ?? mode;
  const durationMs = flapDurationMs ?? DEFAULT_DURATION_MS[resolvedStyle];
  const spriteClass = SPRITE_CLASS_MAP[resolvedStyle];

  return (
    <div
      aria-hidden="true"
      className={`inline-block shrink-0 pointer-events-none select-none ${className}`}
      style={{
        width: size,
        height: size,
        transform: direction === 'left' ? 'scaleX(-1)' : undefined,
      }}
    >
      <div
        className={`w-full h-full ${spriteClass}`}
        style={{
          backgroundImage: `url(${SPRITE_SRC[variant]})`,
          backgroundSize: '400% 100%',
          backgroundPosition: '0% 0%',
          backgroundRepeat: 'no-repeat',
          animationDuration: `${durationMs}ms`,
          animationDelay: animationDelayMs !== undefined ? `${animationDelayMs}ms` : undefined,
        }}
      />
    </div>
  );
};
