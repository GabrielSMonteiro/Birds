import React from 'react';
import { motion } from 'framer-motion';

interface FlyingBirdProps {
  flipX?: boolean;
  size?: number;
  variant?: 'gold' | 'blue';
  className?: string;
}

/** Ilustração em aquarela do pássaro voando com leve oscilação de batida de asa */
export const FlyingBird: React.FC<FlyingBirdProps> = ({
  flipX = false,
  size = 56,
  variant = 'gold',
  className = '',
}) => {
  const src = variant === 'blue' ? '/art/fly-blue.webp' : '/art/fly-gold.webp';

  return (
    <motion.div
      animate={{
        y: [0, -5, 0],
        rotate: flipX ? [4, -5, 4] : [-4, 5, -4],
        scaleY: [1, 0.92, 1],
      }}
      transition={{
        duration: 0.28,
        repeat: Infinity,
        ease: 'easeInOut',
      }}
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <img
        src={src}
        alt=""
        draggable={false}
        style={{ transform: flipX ? 'scaleX(-1)' : undefined }}
        className="w-full h-full object-contain drop-shadow-[0_4px_6px_rgba(90,74,66,0.22)]"
      />
    </motion.div>
  );
};
