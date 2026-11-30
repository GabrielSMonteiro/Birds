import React from 'react';

interface FlyingBirdProps {
  className?: string;
  size?: number;
  rotation?: number;
}

export const FlyingBird: React.FC<FlyingBirdProps> = ({
  className = '',
  size = 48,
  rotation = 0,
}) => {
  return (
    <div
      className={`relative inline-block pointer-events-none ${className}`}
      style={{
        width: size,
        height: size,
        transform: `rotate(${rotation}deg)`,
      }}
    >
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full drop-shadow-[0_4px_6px_rgba(0,0,0,0.35)]"
      >
        {/* Animated flapping wings */}
        <g className="animate-pulse">
          {/* Top Wing */}
          <path
            d="M 38 48 C 24 16, 52 14, 62 38 Z"
            fill="#E05A47"
            stroke="#262322"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        </g>
        {/* Bird Body */}
        <ellipse
          cx="52"
          cy="52"
          rx="22"
          ry="15"
          fill="#FAF5E9"
          stroke="#262322"
          strokeWidth="3.5"
        />
        {/* Tail feathers */}
        <path
          d="M 30 52 L 14 46 L 16 54 L 12 60 L 30 56 Z"
          fill="#E05A47"
          stroke="#262322"
          strokeWidth="3"
        />
        {/* Beak */}
        <path
          d="M 72 49 L 88 53 L 72 57 Z"
          fill="#EAB308"
          stroke="#262322"
          strokeWidth="3"
        />
        {/* Chaotic Eye */}
        <circle cx="64" cy="48" r="4.5" fill="#FFFDF8" stroke="#262322" strokeWidth="2.5" />
        <circle cx="64.5" cy="47.5" r="2.2" fill="#262322" />
        {/* Under Wing */}
        <path
          d="M 44 56 C 36 78, 56 82, 60 58 Z"
          fill="#C8412F"
          stroke="#262322"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
