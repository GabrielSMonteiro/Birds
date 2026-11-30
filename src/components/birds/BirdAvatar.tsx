import React from 'react';

export type BirdId =
  | 'tucano' | 'arara' | 'bem-te-vi' | 'pombo' | 'coruja' | 'flamingo'
  | 'pinguim' | 'beija-flor' | 'calopsita' | 'galo' | 'patinho' | 'pardal';

export interface BirdDef {
  id: BirdId;
  name: string;
  bgColor: string;      // fundo pastel do círculo
  bodyColor: string;    // cor principal do pássaro
  accentColor: string;  // cor de detalhe
}

export const BIRD_LIST: BirdDef[] = [
  { id: 'tucano',    name: 'Tucano',    bgColor: '#FFE4B5', bodyColor: '#262322',  accentColor: '#FF8C00' },
  { id: 'arara',     name: 'Arara',     bgColor: '#D8ECFF', bodyColor: '#1D78B4',  accentColor: '#F5C842' },
  { id: 'bem-te-vi', name: 'Bem-te-vi', bgColor: '#FFF3B0', bodyColor: '#262322',  accentColor: '#F5C842' },
  { id: 'pombo',     name: 'Pombo',     bgColor: '#E4E2EB', bodyColor: '#7C7CA0',  accentColor: '#66B890' },
  { id: 'coruja',    name: 'Coruja',    bgColor: '#EBD8C3', bodyColor: '#8B6240',  accentColor: '#D4A86A' },
  { id: 'flamingo',  name: 'Flamingo',  bgColor: '#FFD6E0', bodyColor: '#E8678A',  accentColor: '#262322' },
  { id: 'pinguim',   name: 'Pinguim',   bgColor: '#DCEEF5', bodyColor: '#1A1A2E',  accentColor: '#FF7043' },
  { id: 'beija-flor',name: 'Beija-flor',bgColor: '#D5F2E3', bodyColor: '#1E8C5A',  accentColor: '#E03070' },
  { id: 'calopsita', name: 'Calopsita', bgColor: '#FFF0C2', bodyColor: '#8BB8C0',  accentColor: '#F5A623' },
  { id: 'galo',      name: 'Galo',      bgColor: '#FADBD8', bodyColor: '#F0E6D0',  accentColor: '#D93025' },
  { id: 'patinho',   name: 'Patinho',   bgColor: '#FEF5C3', bodyColor: '#F0C53A',  accentColor: '#FF7043' },
  { id: 'pardal',    name: 'Pardal',    bgColor: '#EAE0D5', bodyColor: '#A07850',  accentColor: '#D4B896' },
];

const BIRD_MAP = Object.fromEntries(BIRD_LIST.map(b => [b.id, b])) as Record<BirdId, BirdDef>;

// --- SVG Paths de cada pássaro ---
const TucanoSVG: React.FC = () => (
  <g>
    {/* Corpo preto */}
    <ellipse cx="48" cy="56" rx="22" ry="18" fill="#262322" />
    {/* Papo amarelo/branco */}
    <ellipse cx="48" cy="62" rx="13" ry="10" fill="#FFF8E1" />
    {/* Bico laranja gigante */}
    <path d="M 60 50 Q 86 46 82 60 Q 78 70 60 64 Z" fill="#FF8C00" stroke="#262322" strokeWidth="2" />
    {/* Detalhe amarelo na ponta do bico */}
    <path d="M 78 50 Q 86 46 82 60" fill="none" stroke="#F5C842" strokeWidth="2.5" strokeLinecap="round" />
    {/* Olho */}
    <circle cx="58" cy="48" r="5.5" fill="#2196F3" stroke="#262322" strokeWidth="1.5" />
    <circle cx="58" cy="48" r="2.5" fill="#262322" />
    <circle cx="59.5" cy="46.5" r="1.2" fill="white" />
    {/* Peito claro */}
    <ellipse cx="40" cy="58" rx="10" ry="12" fill="#FFFDF8" />
  </g>
);

const AraraSVG: React.FC = () => (
  <g>
    {/* Corpo azul-turquesa */}
    <ellipse cx="48" cy="58" rx="22" ry="20" fill="#1D78B4" />
    {/* Peito amarelo-verde */}
    <ellipse cx="48" cy="62" rx="13" ry="13" fill="#66BB6A" />
    {/* Asa azul mais claro */}
    <ellipse cx="38" cy="52" rx="10" ry="16" fill="#29B6F6" transform="rotate(-15 38 52)" />
    {/* Rosto branco com listras */}
    <ellipse cx="58" cy="50" rx="12" ry="10" fill="#FFFDF8" stroke="#262322" strokeWidth="1.5" />
    <line x1="50" y1="46" x2="66" y2="50" stroke="#D4C5A9" strokeWidth="1" />
    <line x1="50" y1="50" x2="66" y2="54" stroke="#D4C5A9" strokeWidth="1" />
    {/* Bico curvo cinza */}
    <path d="M 60 50 Q 74 46 70 58 Q 68 62 62 58 Z" fill="#546E7A" stroke="#262322" strokeWidth="2" />
    {/* Detalhe amarelo na face */}
    <circle cx="52" cy="52" r="4" fill="#F5C842" opacity="0.6" />
    {/* Olho */}
    <circle cx="56" cy="47" r="4.5" fill="#F5C842" stroke="#262322" strokeWidth="1.5" />
    <circle cx="56" cy="47" r="2" fill="#262322" />
    <circle cx="57.2" cy="45.8" r="1" fill="white" />
  </g>
);

const BemTeViSVG: React.FC = () => (
  <g>
    {/* Corpo — costas marrons */}
    <ellipse cx="48" cy="58" rx="22" ry="20" fill="#8D6E63" />
    {/* Barriga amarela */}
    <ellipse cx="48" cy="62" rx="16" ry="14" fill="#F5C842" />
    {/* Cabeça preta */}
    <ellipse cx="50" cy="42" rx="17" ry="12" fill="#262322" />
    {/* Coroa amarela no topo */}
    <ellipse cx="50" cy="34" rx="8" ry="5" fill="#F5C842" />
    {/* Faixa branca acima do olho */}
    <path d="M 36 40 Q 50 36 64 40" fill="white" stroke="none" />
    <ellipse cx="50" cy="39" rx="14" ry="4" fill="#FFFDF8" />
    {/* Bico preto */}
    <path d="M 60 46 L 76 50 L 60 54 Z" fill="#262322" stroke="#262322" strokeWidth="1.5" />
    {/* Olho */}
    <circle cx="52" cy="45" r="4.5" fill="#262322" stroke="#262322" strokeWidth="1" />
    <circle cx="53.2" cy="43.8" r="1.5" fill="white" />
  </g>
);

const PomboSVG: React.FC = () => (
  <g>
    {/* Corpo cinza-azulado */}
    <ellipse cx="48" cy="58" rx="22" ry="20" fill="#7C7CA0" />
    {/* Barriga clara */}
    <ellipse cx="48" cy="64" rx="13" ry="11" fill="#C5C4D4" />
    {/* Colarinho verde/lilás iridescente */}
    <path d="M 36 48 Q 48 44 62 50 Q 56 56 48 56 Q 40 56 36 48 Z" fill="#66B890" opacity="0.8" />
    <path d="M 38 52 Q 50 48 62 52" fill="none" stroke="#C07AC8" strokeWidth="2.5" strokeLinecap="round" />
    {/* Cabeça */}
    <ellipse cx="52" cy="42" rx="16" ry="13" fill="#8C8CAA" />
    {/* Bico pequeno */}
    <path d="M 62 42 L 76 44 L 62 48 Z" fill="#D4C5A9" stroke="#262322" strokeWidth="1.5" />
    {/* Cere branca */}
    <ellipse cx="64" cy="43" rx="3" ry="2" fill="white" stroke="#262322" strokeWidth="1" />
    {/* Olho desconfiado */}
    <circle cx="55" cy="41" r="5" fill="#FF7043" stroke="#262322" strokeWidth="1.5" />
    <circle cx="55" cy="41" r="2.2" fill="#262322" />
    <circle cx="56" cy="40" r="1" fill="white" />
  </g>
);

const CorujaSVG: React.FC = () => (
  <g>
    {/* Corpo marrom quente */}
    <ellipse cx="48" cy="60" rx="22" ry="20" fill="#8B6240" />
    {/* Barriga clara com listras */}
    <ellipse cx="48" cy="62" rx="14" ry="13" fill="#D4A86A" />
    <line x1="42" y1="58" x2="54" y2="58" stroke="#8B6240" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="41" y1="62" x2="55" y2="62" stroke="#8B6240" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="42" y1="66" x2="54" y2="66" stroke="#8B6240" strokeWidth="1.5" strokeLinecap="round" />
    {/* Orelhinhas de pena */}
    <path d="M 36 32 L 30 20 L 42 28 Z" fill="#8B6240" stroke="#262322" strokeWidth="1.5" />
    <path d="M 60 32 L 66 20 L 54 28 Z" fill="#8B6240" stroke="#262322" strokeWidth="1.5" />
    {/* Disco facial */}
    <ellipse cx="48" cy="44" rx="20" ry="17" fill="#D4A86A" stroke="#8B6240" strokeWidth="1.5" />
    {/* Olhos grandes */}
    <circle cx="38" cy="44" r="9" fill="#FFFDF8" stroke="#262322" strokeWidth="2" />
    <circle cx="58" cy="44" r="9" fill="#FFFDF8" stroke="#262322" strokeWidth="2" />
    <circle cx="38" cy="44" r="5" fill="#F5A623" />
    <circle cx="58" cy="44" r="5" fill="#F5A623" />
    <circle cx="38" cy="44" r="3" fill="#262322" />
    <circle cx="58" cy="44" r="3" fill="#262322" />
    <circle cx="39.5" cy="42.5" r="1.5" fill="white" />
    <circle cx="59.5" cy="42.5" r="1.5" fill="white" />
    {/* Bico curvo pequeno */}
    <path d="M 44 50 Q 48 54 52 50 L 50 56 Q 48 58 46 56 Z" fill="#FF8C00" stroke="#262322" strokeWidth="1.5" />
  </g>
);

const FlamingoSVG: React.FC = () => (
  <g>
    {/* Pescoço curvo elegante */}
    <path d="M 48 70 Q 64 60 60 40 Q 58 32 54 28" stroke="#E8678A" strokeWidth="14" fill="none" strokeLinecap="round" />
    {/* Corpo rosa */}
    <ellipse cx="44" cy="68" rx="18" ry="14" fill="#E8678A" />
    {/* Asa mais clara */}
    <ellipse cx="36" cy="62" rx="10" ry="12" fill="#F48FB1" />
    {/* Cabeça */}
    <circle cx="54" cy="28" r="12" fill="#E8678A" />
    {/* Bico característico curvado */}
    <path d="M 60 28 Q 72 24 70 32 Q 68 38 60 36" fill="#FFD0A0" stroke="#262322" strokeWidth="2" />
    <path d="M 66 32 Q 70 36 68 38" stroke="#262322" strokeWidth="2.5" strokeLinecap="round" />
    {/* Olho */}
    <circle cx="58" cy="25" r="4" fill="#F5C842" stroke="#262322" strokeWidth="1.5" />
    <circle cx="58" cy="25" r="2" fill="#262322" />
    <circle cx="59" cy="24" r="1" fill="white" />
  </g>
);

const PinguimSVG: React.FC = () => (
  <g>
    {/* Corpo preto */}
    <ellipse cx="48" cy="58" rx="20" ry="22" fill="#1A1A2E" />
    {/* Barriga branca */}
    <ellipse cx="48" cy="60" rx="12" ry="16" fill="#FFFDF8" />
    {/* Bochechas rosadas */}
    <ellipse cx="38" cy="52" rx="6" ry="4" fill="#FF8A80" opacity="0.7" />
    <ellipse cx="58" cy="52" rx="6" ry="4" fill="#FF8A80" opacity="0.7" />
    {/* Cabeça */}
    <ellipse cx="48" cy="38" rx="17" ry="14" fill="#1A1A2E" />
    {/* Olhos */}
    <circle cx="41" cy="37" r="5" fill="white" stroke="#262322" strokeWidth="1.5" />
    <circle cx="55" cy="37" r="5" fill="white" stroke="#262322" strokeWidth="1.5" />
    <circle cx="41" cy="37" r="2.5" fill="#262322" />
    <circle cx="55" cy="37" r="2.5" fill="#262322" />
    <circle cx="42" cy="36" r="1.2" fill="white" />
    <circle cx="56" cy="36" r="1.2" fill="white" />
    {/* Bico laranja pequeno */}
    <path d="M 44 46 L 52 46 L 48 52 Z" fill="#FF7043" stroke="#262322" strokeWidth="1.5" />
    {/* Peito — gravata borboleta */}
    <path d="M 40 56 Q 48 52 56 56" fill="none" stroke="#262322" strokeWidth="1.5" strokeLinecap="round" />
  </g>
);

const BeijaFlorSVG: React.FC = () => (
  <g>
    {/* Asa em movimento — desfoque */}
    <ellipse cx="34" cy="45" rx="14" ry="6" fill="#1E8C5A" opacity="0.4" transform="rotate(-20 34 45)" />
    <ellipse cx="34" cy="43" rx="14" ry="6" fill="#1E8C5A" opacity="0.3" transform="rotate(-30 34 43)" />
    {/* Corpo verde esmeralda */}
    <ellipse cx="52" cy="55" rx="18" ry="12" fill="#1E8C5A" />
    {/* Cabeça */}
    <circle cx="58" cy="44" r="12" fill="#1E8C5A" />
    {/* Garganta vermelha/rosa */}
    <ellipse cx="56" cy="50" rx="8" ry="6" fill="#E03070" />
    {/* Bico fino e comprido */}
    <line x1="66" y1="44" x2="92" y2="44" stroke="#262322" strokeWidth="3" strokeLinecap="round" />
    <line x1="66" y1="44" x2="92" y2="45" stroke="#8B6240" strokeWidth="2" strokeLinecap="round" />
    {/* Cauda bifurcada */}
    <path d="M 36 54 L 22 44 M 36 58 L 22 68" stroke="#1E8C5A" strokeWidth="4" strokeLinecap="round" />
    {/* Olho */}
    <circle cx="62" cy="41" r="4" fill="#262322" stroke="#262322" strokeWidth="1" />
    <circle cx="63" cy="40" r="1.5" fill="white" />
  </g>
);

const CalopsitaSVG: React.FC = () => (
  <g>
    {/* Corpo cinza-azulado */}
    <ellipse cx="48" cy="62" rx="20" ry="18" fill="#8BB8C0" />
    {/* Barriga clara */}
    <ellipse cx="48" cy="66" rx="12" ry="12" fill="#D0E8EC" />
    {/* Asa */}
    <ellipse cx="38" cy="60" rx="8" ry="14" fill="#78A8B0" transform="rotate(-5 38 60)" />
    {/* Cabeça amarela */}
    <circle cx="52" cy="40" r="16" fill="#F5C842" />
    {/* Bochechas laranjas redondas */}
    <circle cx="42" cy="46" r="6" fill="#F5A623" />
    <circle cx="62" cy="46" r="6" fill="#F5A623" />
    {/* Topete espetado */}
    <path d="M 48 26 Q 44 14 48 10 Q 52 14 56 10 Q 58 16 52 24" fill="#F5C842" stroke="#E0A800" strokeWidth="1.5" />
    <path d="M 46 24 Q 44 12 48 8" fill="none" stroke="#E0A800" strokeWidth="2" strokeLinecap="round" />
    <path d="M 50 24 Q 54 12 56 10" fill="none" stroke="#E0A800" strokeWidth="2" strokeLinecap="round" />
    {/* Bico pequeno curvo */}
    <path d="M 46 44 Q 52 42 58 44 Q 54 50 48 50 Z" fill="#8B6240" stroke="#262322" strokeWidth="1.5" />
    {/* Olhos */}
    <circle cx="44" cy="38" r="5" fill="#262322" stroke="#262322" strokeWidth="1" />
    <circle cx="60" cy="38" r="5" fill="#262322" stroke="#262322" strokeWidth="1" />
    <circle cx="45" cy="37" r="2" fill="white" />
    <circle cx="61" cy="37" r="2" fill="white" />
  </g>
);

const GaloSVG: React.FC = () => (
  <g>
    {/* Corpo bege/branco */}
    <ellipse cx="46" cy="62" rx="20" ry="18" fill="#F0E6D0" />
    {/* Cauda — penas longas e coloridas */}
    <path d="M 26 55 Q 10 36 16 24 Q 24 30 26 44" fill="#1A237E" />
    <path d="M 26 60 Q 6 50 8 36 Q 18 40 24 54" fill="#1565C0" />
    <path d="M 26 65 Q 8 62 10 50 Q 20 52 26 66" fill="#2E7D32" />
    {/* Crista vermelha chamativa */}
    <path d="M 54 28 Q 46 14 50 8 Q 56 12 58 20 Q 62 10 64 16 Q 66 22 62 28 Q 68 20 70 26 Q 68 34 62 32 Z" fill="#D93025" stroke="#B71C1C" strokeWidth="1.5" />
    {/* Cabeça */}
    <circle cx="58" cy="36" r="16" fill="#F0E6D0" />
    {/* Barbela vermelha */}
    <path d="M 54 48 Q 48 56 52 60 Q 58 62 60 56 Q 64 52 60 48 Z" fill="#D93025" />
    {/* Bico */}
    <path d="M 68 36 L 82 32 L 80 40 L 68 40 Z" fill="#FF8C00" stroke="#262322" strokeWidth="1.5" />
    {/* Olho */}
    <circle cx="62" cy="34" r="5.5" fill="#F5C842" stroke="#262322" strokeWidth="1.5" />
    <circle cx="62" cy="34" r="2.5" fill="#262322" />
    <circle cx="63" cy="33" r="1.2" fill="white" />
  </g>
);

const PatinhoSVG: React.FC = () => (
  <g>
    {/* Corpo amarelo fofo */}
    <ellipse cx="48" cy="62" rx="22" ry="18" fill="#F0C53A" />
    {/* Barriga clara */}
    <ellipse cx="48" cy="66" rx="14" ry="12" fill="#FFF3B0" />
    {/* Asa */}
    <ellipse cx="36" cy="60" rx="9" ry="12" fill="#D4A800" transform="rotate(-8 36 60)" />
    {/* Cabeça */}
    <circle cx="52" cy="40" r="16" fill="#F0C53A" />
    {/* Topetinho pequeno */}
    <path d="M 48 26 Q 46 18 50 14 Q 54 18 52 26" fill="#F0C53A" stroke="#D4A800" strokeWidth="2" />
    {/* Bico largo laranja */}
    <path d="M 60 40 Q 76 36 76 44 Q 76 52 60 50 Z" fill="#FF7043" stroke="#262322" strokeWidth="2" />
    {/* Olho */}
    <circle cx="56" cy="37" r="5" fill="#262322" stroke="#262322" strokeWidth="1" />
    <circle cx="57" cy="36" r="2" fill="white" />
    {/* Bochecha rosada */}
    <ellipse cx="48" cy="44" rx="5" ry="4" fill="#FF8A80" opacity="0.6" />
  </g>
);

const PardalSVG: React.FC = () => (
  <g>
    {/* Costas marrons */}
    <ellipse cx="48" cy="58" rx="22" ry="20" fill="#A07850" />
    {/* Barriga/papo creme */}
    <ellipse cx="48" cy="62" rx="15" ry="14" fill="#D4B896" />
    {/* Manchas no papo */}
    <ellipse cx="46" cy="66" rx="4" ry="3" fill="#8B6240" opacity="0.4" />
    {/* Asa detalhada */}
    <ellipse cx="36" cy="56" rx="10" ry="15" fill="#8B6240" transform="rotate(-8 36 56)" />
    <line x1="32" y1="50" x2="42" y2="66" stroke="#A07850" strokeWidth="1.5" strokeLinecap="round" />
    <line x1="35" y1="48" x2="40" y2="66" stroke="#A07850" strokeWidth="1.5" strokeLinecap="round" />
    {/* Cabeça */}
    <ellipse cx="52" cy="40" rx="16" ry="13" fill="#8B6240" />
    {/* Faixa clara atrás do olho */}
    <path d="M 40 36 Q 52 32 64 36" fill="none" stroke="#D4B896" strokeWidth="2.5" strokeLinecap="round" />
    {/* Bico pequeno cônico */}
    <path d="M 62 42 L 76 40 L 74 46 L 62 46 Z" fill="#8B6240" stroke="#262322" strokeWidth="1.5" />
    {/* Olho simpático */}
    <circle cx="56" cy="41" r="4.5" fill="#262322" stroke="#262322" strokeWidth="1" />
    <circle cx="57" cy="40" r="1.8" fill="white" />
  </g>
);

const BIRD_SVG_MAP: Record<BirdId, React.FC> = {
  'tucano':    TucanoSVG,
  'arara':     AraraSVG,
  'bem-te-vi': BemTeViSVG,
  'pombo':     PomboSVG,
  'coruja':    CorujaSVG,
  'flamingo':  FlamingoSVG,
  'pinguim':   PinguimSVG,
  'beija-flor':BeijaFlorSVG,
  'calopsita': CalopsitaSVG,
  'galo':      GaloSVG,
  'patinho':   PatinhoSVG,
  'pardal':    PardalSVG,
};

// --- Dimensões por size ---
const SIZE_PX: Record<string, number> = {
  xs:   28,
  sm:   40,
  md:   56,
  lg:   72,
  xl:   96,
  '2xl':120,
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

/** Coroa SVG minimalista para o host */
const CrownIcon: React.FC = () => (
  <svg viewBox="0 0 24 16" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
    <path
      d="M 2 14 L 4 4 L 8 10 L 12 2 L 16 10 L 20 4 L 22 14 Z"
      fill="#EAB308"
      stroke="#262322"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <rect x="2" y="13" width="20" height="3" rx="1" fill="#EAB308" stroke="#262322" strokeWidth="1.5" />
  </svg>
);

export const BirdAvatar: React.FC<BirdAvatarProps> = ({
  birdId,
  size = 'md',
  className = '',
  birdCount,
  isHost = false,
}) => {
  const def = BIRD_MAP[birdId];
  const BirdSVG = BIRD_SVG_MAP[birdId];
  const px = SIZE_PX[size] ?? 56;

  const showCount = birdCount !== undefined && birdCount > 0;

  return (
    <div
      className={`relative inline-flex flex-col items-center select-none ${className}`}
      style={{ width: px, height: px }}
    >
      {/* Coroa do Host acima do avatar */}
      {isHost && (
        <div
          className="absolute -top-3 left-1/2 -translate-x-1/2 z-10"
          style={{ width: px * 0.55, height: px * 0.35 }}
        >
          <CrownIcon />
        </div>
      )}

      {/* Círculo pastel + SVG do pássaro */}
      <svg
        viewBox="0 0 96 96"
        width={px}
        height={px}
        className="drop-shadow-sm overflow-visible"
        aria-label={def.name}
      >
        {/* Fundo pastel */}
        <circle
          cx="48" cy="48" r="44"
          fill={def.bgColor}
          stroke="#262322"
          strokeWidth="2.5"
        />
        {/* Ilustração do pássaro */}
        <BirdSVG />
      </svg>

      {/* Badge de pássaros acumulados (coral) */}
      {showCount && (
        <div
          className="absolute -bottom-1 -right-1 flex items-center justify-center
                     min-w-[18px] h-[18px] px-1
                     bg-rebel-coral text-white text-[10px] font-display font-bold
                     border border-ink rounded-full shadow-hard-xs z-10"
        >
          {birdCount}
        </div>
      )}
    </div>
  );
};
