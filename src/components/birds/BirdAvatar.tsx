import React from 'react';

export type BirdId =
  | 'tucano' | 'arara' | 'bem-te-vi' | 'pombo' | 'coruja' | 'flamingo'
  | 'pinguim' | 'beija-flor' | 'calopsita' | 'galo' | 'patinho' | 'pardal';

export interface BirdDef {
  id: BirdId;
  name: string;
  bgColor: string;
  bodyColor: string;
  accentColor: string;
}

export const BIRD_LIST: BirdDef[] = [
  { id: 'tucano',     name: 'Tucano',     bgColor: '#FFE4B5', bodyColor: '#3A2F2A', accentColor: '#FF8C00' },
  { id: 'arara',      name: 'Arara',      bgColor: '#D8ECFF', bodyColor: '#1D78B4', accentColor: '#F5C842' },
  { id: 'bem-te-vi',  name: 'Bem-te-vi',  bgColor: '#FFF3B0', bodyColor: '#3A2F2A', accentColor: '#F5C842' },
  { id: 'pombo',      name: 'Pombo',      bgColor: '#E4E2EB', bodyColor: '#7C7CA0', accentColor: '#66B890' },
  { id: 'coruja',     name: 'Coruja',     bgColor: '#EBD8C3', bodyColor: '#8B6240', accentColor: '#D4A86A' },
  { id: 'flamingo',   name: 'Flamingo',   bgColor: '#FFD6E0', bodyColor: '#E8678A', accentColor: '#3A2F2A' },
  { id: 'pinguim',    name: 'Pinguim',    bgColor: '#DCEEF5', bodyColor: '#2B3A4E', accentColor: '#FF7043' },
  { id: 'beija-flor', name: 'Beija-flor', bgColor: '#D5F2E3', bodyColor: '#1E8C5A', accentColor: '#E03070' },
  { id: 'calopsita',  name: 'Calopsita',  bgColor: '#FFF0C2', bodyColor: '#8BB8C0', accentColor: '#F5A623' },
  { id: 'galo',       name: 'Galo',       bgColor: '#FADBD8', bodyColor: '#F0E6D0', accentColor: '#D93025' },
  { id: 'patinho',    name: 'Patinho',    bgColor: '#FEF5C3', bodyColor: '#F0C53A', accentColor: '#FF7043' },
  { id: 'pardal',     name: 'Pardal',     bgColor: '#EAE0D5', bodyColor: '#A07850', accentColor: '#D4B896' },
];

const BIRD_MAP = Object.fromEntries(BIRD_LIST.map((b) => [b.id, b])) as Record<BirdId, BirdDef>;

const SIZE_PX: Record<string, number> = {
  xs:    32,
  sm:    44,
  md:    60,
  lg:    78,
  xl:    100,
  '2xl': 124,
};

interface BirdAvatarProps {
  birdId: BirdId;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
  /** Exibe badge numérico de pássaros acumulados */
  birdCount?: number;
  /** Exibe a coroa SVG de host */
  isHost?: boolean;
}

/** Coroa minimalista em traço sépia para o líder */
const CrownIcon: React.FC = () => (
  <svg viewBox="0 0 24 16" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
    <path
      d="M 2 14 L 4 4 L 8 10 L 12 2 L 16 10 L 20 4 L 22 14 Z"
      fill="#EAB308"
      stroke="#5A4A42"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <rect x="2" y="13" width="20" height="3" rx="1" fill="#EAB308" stroke="#5A4A42" strokeWidth="1.5" />
  </svg>
);

export const BirdAvatar: React.FC<BirdAvatarProps> = ({
  birdId,
  size = 'md',
  className = '',
  birdCount,
  isHost = false,
}) => {
  const def = BIRD_MAP[birdId] ?? BIRD_LIST[0];
  const px = SIZE_PX[size] ?? 60;
  const showCount = birdCount !== undefined && birdCount > 0;
  const paddingPx = size === 'xs' ? 1 : size === 'sm' ? 1.5 : 2;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: px, height: px }}
    >
      {/* Coroa do Host acima do medalhão */}
      {isHost && (
        <div
          className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-10 pointer-events-none"
          style={{ width: Math.max(18, px * 0.5), height: Math.max(12, px * 0.32) }}
        >
          <CrownIcon />
        </div>
      )}

      {/* Medalhão de papel creme aquarelado */}
      <div
        className="w-full h-full rounded-full bg-surface border border-sepia/80 shadow-hard-xs overflow-hidden flex items-center justify-center"
        style={{
          padding: paddingPx,
          backgroundImage: `radial-gradient(circle at 50% 58%, ${def.bgColor}55 0%, var(--bg-surface) 78%)`,
        }}
      >
        <img
          src={`/art/${def.id}.webp`}
          alt={def.name}
          draggable={false}
          loading="eager"
          className="w-full h-full object-contain scale-[1.08] drop-shadow-[0_2px_3px_rgba(90,74,66,0.16)]"
        />
      </div>

      {/* Badge de pássaros acumulados (coral) */}
      {showCount && (
        <div
          className="absolute -bottom-1 -right-1 flex items-center justify-center
                     min-w-[19px] h-[19px] px-1
                     bg-rebel-coral text-white text-[10px] font-display font-bold
                     border border-sepia rounded-full shadow-hard-xs z-10"
        >
          {birdCount}
        </div>
      )}
    </div>
  );
};
