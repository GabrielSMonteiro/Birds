import React from 'react';
import { AnimatedBirdSprite } from '../ui/AnimatedBirdSprite';

interface FlyingBirdProps {
  flipX?: boolean;
  size?: number;
  variant?: 'gold' | 'blue';
  className?: string;
}

/** Ilustração em aquarela do pássaro voando com batida real de asas em 4 quadros */
export const FlyingBird: React.FC<FlyingBirdProps> = ({
  flipX = false,
  size = 56,
  variant = 'gold',
  className = '',
}) => {
  return (
    <AnimatedBirdSprite
      variant={variant}
      size={size}
      direction={flipX ? 'left' : 'right'}
      mode="flight"
      flapDurationMs={340}
      className={`drop-shadow-[0_4px_6px_rgba(90,74,66,0.22)] ${className}`}
    />
  );
};
