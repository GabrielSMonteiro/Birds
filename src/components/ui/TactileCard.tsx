import React from 'react';

interface TactileCardProps {
  children: React.ReactNode;
  className?: string;
  rotate?: number;      // graus de inclinação orgânica (ex: -1)
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
  id?: string;
}

export const TactileCard: React.FC<TactileCardProps> = ({
  children,
  className = '',
  rotate = 0,
  size = 'md',
  onClick,
  id,
}) => {
  const shadowClasses = {
    sm: 'shadow-hard',
    md: 'shadow-hard-lg',
    lg: 'shadow-hard-xl',
  };

  return (
    <div
      id={id}
      onClick={onClick}
      style={{ transform: rotate ? `rotate(${rotate}deg)` : undefined }}
      className={[
        'bg-surface border-2 border-ink rounded-card',
        shadowClasses[size],
        onClick ? 'cursor-pointer transition-transform duration-75 hover:scale-[1.01] active:scale-[0.99]' : '',
        className,
      ].join(' ')}
    >
      {children}
    </div>
  );
};
