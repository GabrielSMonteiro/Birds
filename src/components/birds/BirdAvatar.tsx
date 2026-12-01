import React from 'react';

export type BirdId =
  | 'tucano' | 'arara' | 'bem-te-vi' | 'pombo' | 'coruja' | 'flamingo'
  | 'pinguim' | 'beija-flor' | 'calopsita' | 'galo' | 'patinho' | 'pardal'
  | 'papagaio' | 'pica-pau' | 'pavao' | 'corvo';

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
  { id: 'papagaio',   name: 'Papagaio',   bgColor: '#D4F5CE', bodyColor: '#3FA34D', accentColor: '#F6D347' },
  { id: 'pica-pau',   name: 'Pica-pau',   bgColor: '#FFDAD6', bodyColor: '#4A4346', accentColor: '#E53935' },
  { id: 'pavao',      name: 'Pavão',      bgColor: '#D4ECFF', bodyColor: '#2463C7', accentColor: '#2CB1A5' },
  { id: 'corvo',      name: 'Corvo',      bgColor: '#DDE2EE', bodyColor: '#3C4456', accentColor: '#E87E7E' },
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
  /** Líder do placar atual (coroa em aquarela flutuante) */
  isLeader?: boolean;
  /** Lanterna do placar atual (nuvenzinha de chuva flutuante + leve dessaturação) */
  isLastPlace?: boolean;
  /** Em sequência de 3+ rodadas seguidas na maioria (aura dourada pulsante) */
  hasHotStreak?: boolean;
  /** Quantidade de rodadas seguidas na maioria para exibir no mini selo (ex.: 3x) */
  streakCount?: number;
}

/** Coroa minimalista em traço sépia para o anfitrião da sala */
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
  isLeader = false,
  isLastPlace = false,
  hasHotStreak = false,
  streakCount,
}) => {
  const def = BIRD_MAP[birdId] ?? BIRD_LIST[0];
  const px = SIZE_PX[size] ?? 60;
  const showCount = birdCount !== undefined && birdCount > 0;
  const paddingPx = size === 'xs' ? 1 : size === 'sm' ? 1.5 : 2;
  const badgeSize = Math.max(20, Math.round(px * 0.48));
  const showStreakBadge = hasHotStreak && px >= 36;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: px, height: px }}
    >
      {/* Emblema em aquarela: Líder do placar (coroa inclinada flutuante) */}
      {isLeader && (
        <div
          title="Líder do bando"
          className="absolute left-1/2 -translate-x-1/2 z-20 pointer-events-none mood-float"
          style={{
            top: -Math.round(badgeSize * 0.56),
            width: badgeSize,
            height: badgeSize,
          }}
        >
          <img
            src="/art/badge-crown.webp"
            alt=""
            draggable={false}
            className="w-full h-full object-contain -rotate-12 drop-shadow-[0_2px_3px_rgba(38,35,34,0.28)]"
          />
        </div>
      )}

      {/* Emblema em aquarela: Lanterna do placar (nuvem de chuva flutuante) */}
      {!isLeader && isLastPlace && (
        <div
          title="Na lanterna da rodada"
          className="absolute z-20 pointer-events-none mood-float-slow"
          style={{
            top: -Math.round(badgeSize * 0.48),
            right: -Math.round(badgeSize * 0.24),
            width: Math.round(badgeSize * 1.08),
            height: Math.round(badgeSize * 1.08),
          }}
        >
          <img
            src="/art/badge-raincloud.webp"
            alt=""
            draggable={false}
            className="w-full h-full object-contain drop-shadow-[0_2px_3px_rgba(38,35,34,0.25)]"
          />
        </div>
      )}

      {/* Coroa discreta do Host quando não está usando a coroa de líder nem nuvem */}
      {isHost && !isLeader && !isLastPlace && (
        <div
          className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-10 pointer-events-none"
          style={{ width: Math.max(18, px * 0.5), height: Math.max(12, px * 0.32) }}
        >
          <CrownIcon />
        </div>
      )}

      {/* Medalhão de papel creme aquarelado */}
      <div
        className={[
          'w-full h-full rounded-full bg-surface border border-sepia/80 shadow-hard-xs overflow-hidden flex items-center justify-center transition-all',
          hasHotStreak ? 'ring-2 ring-amber-400/80 hot-streak-aura' : '',
          isLastPlace ? 'saturate-[0.65] brightness-[0.96]' : '',
        ].join(' ')}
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

      {/* Mini selo discreto de sequência quente (3x, 4x...) */}
      {showStreakBadge && (
        <div
          title={`${streakCount ?? 3} rodadas seguidas na maioria`}
          className="absolute -bottom-1 -left-1 flex items-center justify-center
                     px-1 min-w-[19px] h-[17px]
                     bg-amber-400 text-[#262322] text-[9px] font-display font-extrabold
                     border border-sepia rounded-full shadow-hard-xs z-20 leading-none"
        >
          {streakCount ?? 3}x
        </div>
      )}

      {/* Badge de pássaros acumulados (coral) */}
      {showCount && (
        <div
          className="absolute -bottom-1 -right-1 flex items-center justify-center
                     min-w-[19px] h-[19px] px-1
                     bg-rebel-coral text-white text-[10px] font-display font-bold
                     border border-sepia rounded-full shadow-hard-xs z-20"
        >
          {birdCount}
        </div>
      )}
    </div>
  );
};
