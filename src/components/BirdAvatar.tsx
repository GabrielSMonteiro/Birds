import React from 'react';
import { BirdType } from '../types';
import { BIRDS } from '../constants/birds';

interface BirdAvatarProps {
  type: BirdType;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  showBadge?: boolean;
  birdsCount?: number;
}

export const BirdAvatar: React.FC<BirdAvatarProps> = ({
  type,
  size = 'md',
  className = '',
  showBadge = false,
  birdsCount = 0,
}) => {
  const bird = BIRDS[type] || BIRDS.pombo;

  const sizeClasses = {
    sm: 'w-10 h-10',
    md: 'w-14 h-14',
    lg: 'w-20 h-20',
    xl: 'w-28 h-28',
  };

  const badgeSizeClasses = {
    sm: 'text-xs w-4 h-4 -top-1 -right-1',
    md: 'text-xs w-5 h-5 -top-1 -right-1',
    lg: 'text-sm w-7 h-7 -top-2 -right-2 font-bold',
    xl: 'text-base w-8 h-8 -top-2 -right-2 font-black',
  };

  // Render distinctive bird features
  const renderBirdFeatures = () => {
    switch (type) {
      case 'tucano':
        return (
          <>
            {/* Base Body */}
            <circle cx="50" cy="52" r="34" fill="#262322" />
            <circle cx="50" cy="52" r="28" fill="#18181B" />
            {/* White throat */}
            <path d="M 40 32 C 58 32, 66 44, 66 60 C 66 70, 50 78, 40 76 Z" fill="#FFFDF8" />
            {/* Giant Toucan Beak */}
            <path d="M 52 34 C 74 26, 92 36, 96 48 C 92 56, 72 58, 52 54 Z" fill="#FF8A00" stroke="#262322" strokeWidth="2.5" />
            <path d="M 86 42 L 96 48 L 86 54 Z" fill="#262322" />
            {/* Blue Eye ring */}
            <circle cx="44" cy="42" r="6" fill="#38BDF8" />
            <circle cx="44" cy="42" r="3.5" fill="#262322" />
            <circle cx="45" cy="40.5" r="1.2" fill="#FFFDF8" />
          </>
        );

      case 'arara':
        return (
          <>
            {/* Blue and Gold Body */}
            <circle cx="50" cy="52" r="34" fill="#2563EB" />
            <path d="M 30 46 C 42 36, 68 36, 70 68 C 66 84, 38 84, 30 74 Z" fill="#F59E0B" />
            {/* White face mask with stripes */}
            <ellipse cx="58" cy="44" rx="14" ry="12" fill="#FFFDF8" stroke="#262322" strokeWidth="1.5" />
            <path d="M 52 40 Q 62 42 66 44 M 53 46 Q 62 48 65 50" stroke="#262322" strokeWidth="1.2" strokeLinecap="round" fill="none" />
            {/* Hooked Beak */}
            <path d="M 64 42 C 78 40, 84 48, 80 62 C 76 62, 70 54, 64 52 Z" fill="#262322" />
            {/* Eye */}
            <circle cx="56" cy="44" r="3.5" fill="#262322" />
            <circle cx="57" cy="43" r="1.2" fill="#FFFDF8" />
          </>
        );

      case 'bemtevi':
        return (
          <>
            {/* Yellow belly & brown back */}
            <circle cx="50" cy="52" r="34" fill="#78350F" />
            <path d="M 32 50 C 44 42, 68 42, 72 70 C 66 82, 38 84, 32 74 Z" fill="#FACC15" />
            {/* Black bandit mask and white stripe */}
            <rect x="24" y="32" width="52" height="12" rx="4" fill="#FFFDF8" />
            <rect x="26" y="38" width="54" height="12" rx="4" fill="#262322" />
            {/* Yellow crown hint */}
            <path d="M 44 26 L 56 26 L 50 32 Z" fill="#FACC15" stroke="#262322" strokeWidth="1" />
            {/* Straight Beak */}
            <path d="M 72 42 L 92 45 L 72 50 Z" fill="#262322" />
            {/* Eye */}
            <circle cx="58" cy="44" r="3.5" fill="#FFFDF8" />
            <circle cx="58" cy="44" r="2.2" fill="#262322" />
          </>
        );

      case 'pombo':
        return (
          <>
            {/* Gray City Pigeon */}
            <circle cx="50" cy="52" r="34" fill="#94A3B8" />
            {/* Iridescent neck patch */}
            <path d="M 36 44 C 44 38, 64 38, 68 56 C 60 62, 40 62, 36 52 Z" fill="#C084FC" />
            <path d="M 38 52 C 46 48, 62 48, 66 60 C 58 66, 42 66, 38 58 Z" fill="#34D399" opacity="0.8" />
            {/* White cere on beak */}
            <path d="M 66 42 L 86 46 L 66 50 Z" fill="#64748B" stroke="#262322" strokeWidth="1.5" />
            <ellipse cx="68" cy="43" rx="4" ry="3" fill="#F1F5F9" stroke="#262322" strokeWidth="1.2" />
            {/* Orange crazy eye */}
            <circle cx="54" cy="40" r="5.5" fill="#F97316" stroke="#262322" strokeWidth="1.5" />
            <circle cx="54" cy="40" r="3" fill="#262322" />
            <circle cx="55.5" cy="38.5" r="1.2" fill="#FFFDF8" />
          </>
        );

      case 'coruja':
        return (
          <>
            {/* Big Owl */}
            <circle cx="50" cy="52" r="34" fill="#B45309" />
            {/* Ear tufts */}
            <path d="M 30 32 L 26 18 L 40 28 Z" fill="#78350F" stroke="#262322" strokeWidth="1.5" />
            <path d="M 70 32 L 74 18 L 60 28 Z" fill="#78350F" stroke="#262322" strokeWidth="1.5" />
            {/* Huge owl eye discs */}
            <circle cx="38" cy="44" r="13" fill="#FEF3C7" stroke="#262322" strokeWidth="2" />
            <circle cx="62" cy="44" r="13" fill="#FEF3C7" stroke="#262322" strokeWidth="2" />
            {/* Yellow Eyes */}
            <circle cx="38" cy="44" r="8" fill="#FACC15" />
            <circle cx="62" cy="44" r="8" fill="#FACC15" />
            <circle cx="38" cy="44" r="5" fill="#262322" />
            <circle cx="62" cy="44" r="5" fill="#262322" />
            <circle cx="40" cy="42" r="2" fill="#FFFDF8" />
            <circle cx="64" cy="42" r="2" fill="#FFFDF8" />
            {/* Small curved beak */}
            <path d="M 47 48 L 53 48 L 50 60 Z" fill="#262322" />
          </>
        );

      case 'flamingo':
        return (
          <>
            {/* Pink Body */}
            <circle cx="50" cy="52" r="34" fill="#FB7185" />
            <ellipse cx="44" cy="60" rx="20" ry="16" fill="#F43F5E" />
            {/* Elegant curved neck */}
            <path d="M 40 68 C 42 42, 62 30, 68 40 C 70 46, 64 54, 58 54" stroke="#FB7185" strokeWidth="12" fill="none" strokeLinecap="round" />
            {/* Down-curved large beak */}
            <path d="M 68 38 C 78 38, 86 42, 86 52 C 86 62, 76 66, 72 66 L 70 52 Z" fill="#FFFDF8" stroke="#262322" strokeWidth="1.5" />
            <path d="M 80 50 C 86 54, 84 64, 76 66 L 76 56 Z" fill="#262322" />
            {/* Eye */}
            <circle cx="64" cy="38" r="3" fill="#262322" />
            <circle cx="65" cy="37" r="1" fill="#FFFDF8" />
          </>
        );

      case 'pinguim':
        return (
          <>
            {/* Tuxedo Penguin */}
            <circle cx="50" cy="52" r="34" fill="#1E293B" />
            {/* White Belly */}
            <ellipse cx="50" cy="58" rx="20" ry="24" fill="#F8FAFC" />
            {/* Yellow collar hint */}
            <path d="M 38 40 C 44 44, 56 44, 62 40" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" fill="none" />
            {/* Beak */}
            <path d="M 46 44 L 54 44 L 50 54 Z" fill="#F97316" stroke="#262322" strokeWidth="1.5" />
            {/* Eyes */}
            <circle cx="40" cy="38" r="3.5" fill="#262322" />
            <circle cx="60" cy="38" r="3.5" fill="#262322" />
            <circle cx="41" cy="37" r="1.2" fill="#FFFDF8" />
            <circle cx="61" cy="37" r="1.2" fill="#FFFDF8" />
          </>
        );

      case 'beijaflor':
        return (
          <>
            {/* Iridescent Green */}
            <circle cx="50" cy="52" r="34" fill="#10B981" />
            {/* Ruby Throat */}
            <path d="M 44 44 C 54 44, 62 50, 60 62 C 54 66, 44 64, 40 56 Z" fill="#E11D48" />
            {/* Long needle beak */}
            <path d="M 64 44 L 98 44 L 64 47 Z" fill="#262322" />
            {/* Fast wing blur */}
            <path d="M 24 34 C 18 20, 32 18, 38 32 Z" fill="#34D399" opacity="0.9" stroke="#262322" strokeWidth="1.2" />
            {/* Eye */}
            <circle cx="54" cy="42" r="3.5" fill="#262322" />
            <circle cx="55" cy="41" r="1.2" fill="#FFFDF8" />
          </>
        );

      case 'calopsita':
        return (
          <>
            {/* Yellow Head */}
            <circle cx="50" cy="52" r="34" fill="#94A3B8" />
            <circle cx="50" cy="48" r="26" fill="#FACC15" />
            {/* Spiky Crest */}
            <path d="M 42 28 C 42 12, 54 10, 50 24 M 48 26 C 52 14, 64 12, 58 26" stroke="#EAB308" strokeWidth="4" strokeLinecap="round" />
            {/* Cute Orange Cheek */}
            <circle cx="40" cy="52" r="7" fill="#F97316" />
            <circle cx="60" cy="52" r="7" fill="#F97316" />
            {/* Small curved beak */}
            <path d="M 47 48 C 50 48, 53 48, 52 56 C 50 58, 48 56, 47 48 Z" fill="#78716C" stroke="#262322" strokeWidth="1.2" />
            {/* Big eyes */}
            <circle cx="42" cy="42" r="4.5" fill="#262322" />
            <circle cx="58" cy="42" r="4.5" fill="#262322" />
            <circle cx="43.5" cy="40.5" r="1.5" fill="#FFFDF8" />
            <circle cx="59.5" cy="40.5" r="1.5" fill="#FFFDF8" />
          </>
        );

      case 'galo':
        return (
          <>
            {/* Rooster Body */}
            <circle cx="50" cy="52" r="34" fill="#DC2626" />
            {/* Big Red Comb / Crista */}
            <path d="M 38 24 C 38 14, 46 14, 46 24 C 46 12, 56 12, 56 24 C 56 14, 64 14, 64 26 Z" fill="#EF4444" stroke="#262322" strokeWidth="2" />
            {/* Wattles / Papo */}
            <path d="M 48 56 C 46 66, 52 68, 52 56 Z" fill="#EF4444" stroke="#262322" strokeWidth="1.5" />
            {/* Sharp beak */}
            <path d="M 54 44 L 74 48 L 54 54 Z" fill="#F59E0B" stroke="#262322" strokeWidth="1.5" />
            {/* Fierce eye */}
            <circle cx="46" cy="40" r="4" fill="#F59E0B" stroke="#262322" strokeWidth="1.5" />
            <circle cx="46" cy="40" r="2" fill="#262322" />
            <circle cx="47" cy="39" r="0.8" fill="#FFFDF8" />
          </>
        );

      case 'patinho':
        return (
          <>
            {/* Bright Yellow Duckling */}
            <circle cx="50" cy="52" r="34" fill="#FDE047" />
            {/* Fluffy wing */}
            <ellipse cx="38" cy="58" rx="14" ry="10" fill="#FACC15" stroke="#262322" strokeWidth="1.5" />
            {/* Flat Duck Bill */}
            <path d="M 52 46 C 68 44, 82 46, 80 54 C 76 60, 60 58, 52 54 Z" fill="#FB923C" stroke="#262322" strokeWidth="2" />
            {/* Cute big glossy eye */}
            <circle cx="46" cy="40" r="5" fill="#262322" />
            <circle cx="48" cy="38" r="2" fill="#FFFDF8" />
            <circle cx="45" cy="41" r="0.8" fill="#FFFDF8" />
          </>
        );

      case 'pardal':
      default:
        return (
          <>
            {/* Earthy Brown Sparrow */}
            <circle cx="50" cy="52" r="34" fill="#92400E" />
            {/* Gray chest */}
            <path d="M 36 48 C 44 42, 60 42, 64 68 C 58 78, 42 78, 36 68 Z" fill="#CBD5E1" />
            {/* Dark bib / Babador preto */}
            <path d="M 44 48 C 52 48, 56 52, 54 60 C 50 64, 46 62, 44 56 Z" fill="#262322" />
            {/* Seed Beak */}
            <path d="M 58 44 L 76 48 L 58 52 Z" fill="#B45309" stroke="#262322" strokeWidth="1.5" />
            {/* Eye */}
            <circle cx="50" cy="42" r="3.5" fill="#262322" />
            <circle cx="51" cy="41" r="1.2" fill="#FFFDF8" />
          </>
        );
    }
  };

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${sizeClasses[size]} ${className}`}>
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full drop-shadow-sm select-none"
        style={{ filter: 'drop-shadow(0 2px 0 #262322)' }}
      >
        {/* Outer Border Token */}
        <circle
          cx="50"
          cy="50"
          r="47"
          fill="#FFFDF8"
          stroke="#262322"
          strokeWidth="5"
        />
        {/* Inner Colorful Halo */}
        <circle
          cx="50"
          cy="50"
          r="42"
          fill={bird.color}
          opacity="0.2"
        />
        {/* Render Specific Bird Details */}
        {renderBirdFeatures()}
      </svg>

      {/* Bird Count Badge (Penalties) */}
      {showBadge && (
        <span
          className={`absolute flex items-center justify-center rounded-full bg-flock-coral text-paper font-display border-2 border-ink shadow-brutal-sm ${badgeSizeClasses[size]}`}
          title={`${birdsCount} pássaro(s) acumulado(s)`}
        >
          {birdsCount}
        </span>
      )}
    </div>
  );
};
