import React from 'react';
import { motion } from 'framer-motion';

interface FlyingBirdProps {
  flipX?: boolean;    // vira o pássaro para a esquerda
  size?: number;      // tamanho em px (default 48)
  className?: string;
}

/** Passarinho travesso voando de perfil com asas batendo */
export const FlyingBird: React.FC<FlyingBirdProps> = ({
  flipX = false,
  size = 48,
  className = '',
}) => {
  return (
    <svg
      viewBox="0 0 80 56"
      width={size}
      height={size * 0.7}
      style={{ transform: flipX ? 'scaleX(-1)' : undefined, overflow: 'visible' }}
      className={className}
      aria-hidden
    >
      {/* Corpo do passarinho */}
      <ellipse cx="40" cy="36" rx="18" ry="10" fill="#7C7CA0" />
      {/* Papo/barriga clara */}
      <ellipse cx="38" cy="40" rx="10" ry="6" fill="#E4E2EB" />

      {/* Cabeça */}
      <circle cx="54" cy="28" r="10" fill="#7C7CA0" />

      {/* Bico */}
      <path d="M 62 28 L 74 26 L 72 32 L 62 32 Z" fill="#D4C5A9" stroke="#262322" strokeWidth="1.5" />

      {/* Olho */}
      <circle cx="58" cy="26" r="3" fill="#262322" />
      <circle cx="59" cy="25" r="1.2" fill="white" />

      {/* Cauda */}
      <path d="M 22 36 L 10 28 L 12 38 L 10 46 L 22 42 Z" fill="#6A6A90" stroke="#262322" strokeWidth="1.5" />

      {/* Asa superior (animada) */}
      <motion.path
        d="M 32 32 Q 36 12 54 20 Q 44 24 38 32 Z"
        fill="#6A6A90"
        stroke="#262322"
        strokeWidth="1.5"
        animate={{
          d: [
            'M 32 32 Q 36 12 54 20 Q 44 24 38 32 Z',   // asa para cima
            'M 32 36 Q 36 56 54 48 Q 44 44 38 36 Z',   // asa para baixo
            'M 32 32 Q 36 12 54 20 Q 44 24 38 32 Z',   // asa para cima
          ],
        }}
        transition={{ duration: 0.28, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Asa inferior (sombra, oposta) */}
      <motion.path
        d="M 32 36 Q 36 56 54 48 Q 44 44 38 36 Z"
        fill="#5A5A80"
        stroke="#262322"
        strokeWidth="1.5"
        opacity={0.5}
        animate={{
          d: [
            'M 32 36 Q 36 56 54 48 Q 44 44 38 36 Z',
            'M 32 32 Q 36 12 54 20 Q 44 24 38 32 Z',
            'M 32 36 Q 36 56 54 48 Q 44 44 38 36 Z',
          ],
        }}
        transition={{ duration: 0.28, repeat: Infinity, ease: 'easeInOut' }}
      />
    </svg>
  );
};
