import React from 'react';
import { motion } from 'framer-motion';

type Variant = 'primary' | 'secondary' | 'success' | 'danger';
type Size = 'sm' | 'md' | 'lg';

interface TactileButtonProps {
  variant?: Variant;
  size?: Size;
  children: React.ReactNode;
  fullWidth?: boolean;
  disabled?: boolean;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  type?: 'button' | 'submit' | 'reset';
  className?: string;
  title?: string;
}

const variantClasses: Record<Variant, string> = {
  primary:   'bg-nest text-ink',
  secondary: 'bg-surface text-ink',
  success:   'bg-flow-green text-white',
  danger:    'bg-rebel-coral text-white',
};

const sizeClasses: Record<Size, string> = {
  sm: 'px-4 py-2 text-sm gap-1.5',
  md: 'px-5 py-3 text-base gap-2',
  lg: 'px-7 py-4 text-lg gap-2.5',
};

export const TactileButton: React.FC<TactileButtonProps> = ({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  children,
  className = '',
  disabled = false,
  onClick,
  type = 'button',
  title,
}) => {
  return (
    <motion.button
      type={type}
      whileTap={disabled ? {} : { y: 3, boxShadow: '0 1px 0 var(--theme-shadow)' }}
      transition={{ duration: 0.07 }}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={[
        'inline-flex items-center justify-center font-display font-bold',
        'border-[1.5px] border-sepia rounded-btn shadow-hard',
        'transition-[transform,filter,background-color,box-shadow] duration-100',
        'hover:brightness-[1.04] hover:-translate-y-[0.5px]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nest focus-visible:ring-offset-2 focus-visible:ring-offset-paper',
        'disabled:opacity-50 disabled:pointer-events-none',
        'select-none cursor-pointer touch-manipulation',
        variantClasses[variant],
        sizeClasses[size],
        fullWidth ? 'w-full' : '',
        className,
      ].join(' ')}
    >
      {children}
    </motion.button>
  );
};
