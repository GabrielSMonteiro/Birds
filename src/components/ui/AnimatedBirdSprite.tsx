import React from 'react';

export interface AnimatedBirdSpriteProps {
  variant: 'gold' | 'blue';
  size: number;
  direction?: 'right' | 'left';
  mode?: 'ambient' | 'flight';
  flapDurationMs?: number;
  animationDelayMs?: number;
  className?: string;
}

const SPRITE_SRC: Record<'gold' | 'blue', string> = {
  gold: '/art/fly-gold-sprite.webp',
  blue: '/art/fly-blue-sprite.webp',
};

/**
 * Sprite animado em aquarela (4 quadros horizontais 896x224) renderizado via
 * background-image + CSS steps(1, end), sem flicker e leve na GPU.
 */
export const AnimatedBirdSprite: React.FC<AnimatedBirdSpriteProps> = ({
  variant,
  size,
  direction = 'right',
  mode = 'flight',
  flapDurationMs,
  animationDelayMs,
  className = '',
}) => {
  const durationMs = flapDurationMs ?? (mode === 'ambient' ? 3000 : 340);
  const spriteClass = mode === 'ambient' ? 'bird-sprite-ambient' : 'bird-sprite-flight';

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
