import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Shield, Trophy, ChevronDown, ChevronUp } from 'lucide-react';
import { BirdAvatar } from '../birds/BirdAvatar';
import {
  canTriggerPerchTumble,
  computeRequiredShakers,
  getPerchCooldownRemaining,
  getPerchStyleForBird,
  getRequiredShakeEnergy,
  sortPlayersForPerchRanking,
  type PerchKind,
} from '../../utils/perchRanking';
import type {
  PerchActivityState,
  PerchHoldPayload,
  PerchTumblePayload,
} from '../../hooks/useRoomReactions';
import type { PlayerMemeVisual } from '../../utils/chaosEngine';
import type { Player } from '../../types/game';

interface PerchRankingPanelProps {
  players: Player[];
  currentPlayerId: string;
  hostToken: string;
  currentRoundNumber: number;
  enabled: boolean;
  lastTumbleRound: number | null;
  perchActivity: Record<string, PerchActivityState>;
  recentTumble: PerchTumblePayload | null;
  recentHold: PerchHoldPayload | null;
  isThrottled?: boolean;
  onShakePerch: (targetPlayerId: string, perchKind: PerchKind) => void;
  /** Rodada especial "Bando Disfarçado": oculta identidades e aplica disfarce */
  disguised?: boolean;
  disguisedAliases?: Record<string, string>;
  /** Efeitos visuais de meme por jogador (molho de tomate, acessórios da vergonha) */
  playerMemeVisuals?: Record<string, PlayerMemeVisual>;
  variant?: 'sidebar' | 'strip';
  className?: string;
}

const PERCH_ART_SRC: Record<PerchKind, string> = {
  branch: '/art/perch-branch.webp',
  ice: '/art/perch-ice.webp',
  lilypad: '/art/perch-lilypad.webp',
  fence: '/art/perch-fence.webp',
  flower: '/art/perch-flower.webp',
  ledge: '/art/perch-ledge.webp',
};

/**
 * Coreografia exclusiva de queda para a AVE conforme o tipo de poleiro
 */
function getBirdFallAnimation(kind: PerchKind) {
  switch (kind) {
    case 'ice':
      // Escorregão clássico de gelo: desliza pro lado, levanta voo e vira de pernas pro ar
      return {
        x: [0, 16, -12, 4, 0],
        y: [0, -14, 24, 20, 0],
        rotate: [0, 115, 205, 180, 0],
        scale: [1, 1.06, 0.96, 1, 1],
      };
    case 'lilypad':
      // Mergulho direto na lagoa com splash
      return {
        x: [0, -3, 3, 0],
        y: [0, -6, 28, 12, 0],
        rotate: [0, -16, 24, -8, 0],
        scale: [1, 1.06, 0.68, 1.04, 1],
      };
    case 'fence':
      // Pulo assustado de galo tombando para trás da cerca
      return {
        x: [0, -8, -14, -4, 0],
        y: [0, -18, -6, 26, 0],
        rotate: [0, -32, -145, -220, 0],
        scale: [1, 1.08, 1, 0.94, 1],
      };
    case 'flower':
      // Capotamento tonto em espiral ao ser catapultado pelo ramo florido
      return {
        x: [0, -11, 11, -5, 0],
        y: [0, -13, 22, 14, 0],
        rotate: [0, 130, 290, 360, 0],
        scale: [1, 1.05, 0.95, 1, 1],
      };
    case 'ledge':
      // Escorrega reto pela quina da pedra e despenca
      return {
        x: [0, 9, 14, 6, 0],
        y: [0, -4, 28, 22, 0],
        rotate: [0, 24, 105, 155, 0],
        scale: [1, 1.02, 0.92, 1, 1],
      };
    case 'branch':
    default:
      // Galho cede: perde o equilíbrio e dá cambalhota para baixo
      return {
        x: [0, -6, 11, 4, 0],
        y: [0, -10, 26, 28, 0],
        rotate: [0, -28, 195, 360, 0],
        scale: [1, 1.04, 0.94, 1, 1],
      };
  }
}

/**
 * Reação física exclusiva da BASE (galho/gelo/vitória-régia/cerca/flor/beiral) ao derrubar a ave
 */
function getPerchBaseFallAnimation(kind: PerchKind) {
  switch (kind) {
    case 'ice':
      return { x: [0, -10, 12, -6, 0], rotate: [0, -7, 8, -3, 0], y: [0, 1, -1, 0] };
    case 'lilypad':
      return { y: [0, 9, -4, 4, 0], rotate: [0, 13, -9, 3, 0], scaleY: [1, 0.76, 1.08, 1] };
    case 'fence':
      return { x: [0, -6, 6, -4, 3, 0], rotate: [0, -5, 5, -2, 0] };
    case 'flower':
      return { rotate: [0, -14, 11, -4, 0], y: [0, 6, -4, 0] };
    case 'ledge':
      return { y: [0, 3, -1, 2, 0], x: [0, -4, 4, -2, 0] };
    case 'branch':
    default:
      return { rotate: [0, -7, 17, -5, 0], y: [0, 2, 7, 0] };
  }
}

const FALL_PARTICLE_COLORS: Record<PerchKind, string[]> = {
  branch: ['#78B07C', '#96C994', '#A27550', '#639467'],
  ice: ['#A8DCF8', '#E0F4FF', '#73C2EC', '#FFFFFF'],
  lilypad: ['#7CC4EB', '#AEE0FA', '#6FB879', '#B8E8FF'],
  fence: ['#E9BE74', '#D4A273', '#F5D692', '#B68356'],
  flower: ['#F6A8C0', '#FDE07E', '#F9C6D6', '#91C798'],
  ledge: ['#B5AEA6', '#948C84', '#D2CCC4', '#8FA887'],
};

const FALL_PARTICLE_VECTORS = [
  { x: -24, y: -16, r: -45 },
  { x: 24, y: -18, r: 55 },
  { x: -16, y: 12, r: -75 },
  { x: 18, y: 10, r: 65 },
];

/**
 * Ilustração artesanal em aquarela (.webp) do poleiro temático de cada espécie
 * com tremor de perigo e partículas exclusivas na queda.
 */
const PerchBaseGraphic: React.FC<{
  kind: PerchKind;
  cracked?: boolean;
  isFalling?: boolean;
}> = ({ kind, cracked = false, isFalling = false }) => {
  const particleColors = FALL_PARTICLE_COLORS[kind];
  const isRoundParticle = kind === 'lilypad' || kind === 'ledge';

  return (
    <div className="relative w-full flex items-center justify-center">
      <motion.img
        src={PERCH_ART_SRC[kind]}
        alt=""
        aria-hidden="true"
        draggable={false}
        animate={
          isFalling
            ? getPerchBaseFallAnimation(kind)
            : cracked
            ? { rotate: [0, -2.5, 2.5, -1.5, 1.5, 0] }
            : { x: 0, y: 0, rotate: 0, scaleY: 1 }
        }
        transition={
          isFalling
            ? { duration: 0.85, ease: 'easeInOut' }
            : { duration: 0.32, ease: 'easeInOut' }
        }
        className={[
          'w-full h-8 object-contain select-none pointer-events-none drop-shadow-[0_2px_3px_rgba(58,47,42,0.18)]',
          cracked ? 'brightness-[0.96] contrast-[1.06]' : '',
        ].join(' ')}
      />

      {/* Partículas temáticas que explodem na queda (folhas, gelo, gotas, pétalas, palha ou poeira) */}
      <AnimatePresence>
        {isFalling &&
          FALL_PARTICLE_VECTORS.map((vec, i) => (
            <motion.span
              key={`${kind}-p-${i}`}
              initial={{ opacity: 0.95, x: 0, y: 0, scale: 0.5, rotate: 0 }}
              animate={{
                opacity: [0.95, 1, 0],
                x: vec.x,
                y: vec.y,
                scale: [0.6, 1.15, 0.7],
                rotate: vec.r,
              }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.75, ease: 'easeOut', delay: i * 0.03 }}
              style={{ backgroundColor: particleColors[i % particleColors.length] }}
              className={[
                'absolute left-1/2 top-1/2 pointer-events-none border border-sepia/45',
                isRoundParticle ? 'w-2 h-2 rounded-full' : 'w-2.5 h-1.5 rounded-full',
              ].join(' ')}
            />
          ))}
      </AnimatePresence>
    </div>
  );
};

export const PerchRankingPanel: React.FC<PerchRankingPanelProps> = ({
  players,
  currentPlayerId,
  hostToken,
  currentRoundNumber,
  enabled,
  lastTumbleRound,
  perchActivity,
  recentTumble,
  recentHold,
  isThrottled = false,
  onShakePerch,
  disguised = false,
  disguisedAliases,
  playerMemeVisuals,
  variant = 'sidebar',
  className = '',
}) => {
  const [stripExpanded, setStripExpanded] = React.useState(true);

  const rankedPlayers = useMemo(() => sortPlayersForPerchRanking(players), [players]);
  const requiredShakers = computeRequiredShakers(rankedPlayers.length);
  const cooldownRemaining = getPerchCooldownRemaining(currentRoundNumber, lastTumbleRound);
  const minEnergy = requiredShakers ? getRequiredShakeEnergy(requiredShakers) : 0;

  if (!enabled || rankedPlayers.length < 2) return null;

  const isSidebar = variant === 'sidebar';
  const fallenMeta = recentTumble ? getPerchStyleForBird(recentTumble.fallenBird) : null;

  return (
    <aside
      aria-label="Ranking nos Poleiros"
      className={[
        'bg-surface/95 border-2 border-ink rounded-card shadow-hard overflow-hidden',
        isSidebar ? 'p-3 space-y-2.5' : 'p-2.5 space-y-2',
        className,
      ].join(' ')}
    >
      {/* Cabeçalho do Ranking nos Poleiros */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Trophy size={14} className="text-nest shrink-0" strokeWidth={2.6} />
          <h2 className="font-display font-extrabold text-xs sm:text-sm text-ink truncate">
            {isSidebar ? 'Poleiros' : 'Poleiros do Bando'}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {cooldownRemaining > 0 ? (
            <span className="px-2 py-0.5 rounded-full bg-sand border border-sepia/45 font-display font-bold text-[10px] text-ink-muted tabular-nums">
              Usado (1/1)
            </span>
          ) : requiredShakers ? (
            <span
              title={`Precisa de ${requiredShakers} jogadores sacudindo juntos (80%) · 20% de chance · 1x/partida`}
              className="px-2 py-0.5 rounded-full bg-nest-soft border border-amber-500/60 font-display font-extrabold text-[10px] text-ink tabular-nums"
            >
              80% ({requiredShakers})
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-sand border border-sepia/40 font-display font-bold text-[10px] text-ink-muted">
              3+ jog.
            </span>
          )}

          {!isSidebar && (
            <button
              type="button"
              onClick={() => setStripExpanded((v) => !v)}
              aria-label={stripExpanded ? 'Recolher poleiros' : 'Expandir poleiros'}
              className="w-6 h-6 rounded-full bg-sand border border-sepia/40 flex items-center justify-center text-ink cursor-pointer"
            >
              {stripExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          )}
        </div>
      </div>

      {/* Feedback animado de Queda ou Segurada Firme */}
      <AnimatePresence mode="wait">
        {recentTumble && fallenMeta ? (
          <motion.div
            key={recentTumble.id}
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4 }}
            className="px-2.5 py-1.5 rounded-btn bg-rebel-coral-soft border border-rebel-coral text-[11px] font-display font-extrabold text-ink leading-snug text-center"
          >
            {recentTumble.fallenName} {fallenMeta.fallPhrase}!{' '}
            <span className="text-rebel-coral">
              Desceu atrás de {recentTumble.belowName} ({recentTumble.newFallenBirds})!
            </span>
          </motion.div>
        ) : recentHold ? (
          <motion.div
            key={recentHold.id}
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4 }}
            className="px-2.5 py-1.5 rounded-btn bg-flow-green-soft border border-flow-green text-[11px] font-display font-extrabold text-flow-green leading-snug text-center"
          >
            {recentHold.targetName} se segurou firme!
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Lista vertical (Desktop sidebar) ou faixa horizontal (Mobile/Tablet strip) */}
      {(isSidebar || stripExpanded) && (
        <div
          className={
            isSidebar
              ? 'flex flex-col gap-2 max-h-[62dvh] overflow-y-auto pr-0.5'
              : 'flex items-stretch gap-2 overflow-x-auto pb-1 scrollbar-hide'
          }
        >
          {rankedPlayers.map((player, index) => {
            const perch = getPerchStyleForBird(player.avatar_bird);
            const isMe = player.id === currentPlayerId;
            const isLast = index === rankedPlayers.length - 1;
            const activity = perchActivity[player.id];
            const activeShakers = activity?.shakerIds.length ?? 0;
            const shakeEnergy = activity?.shakeEnergy ?? 0;
            const braceCount = activity?.braceCount ?? 0;
            const isJustFallen = recentTumble?.fallenPlayerId === player.id;

            const canDrop = canTriggerPerchTumble({
              enabled,
              totalPlayers: rankedPlayers.length,
              currentRoundNumber,
              lastTumbleRound,
              targetIndex: index,
            });

            // Jogadores podem sempre sacudir (visualmente) ou segurar o próprio poleiro quando está sendo sacudido
            const canInteract = !isLast && (canDrop || (isMe && activeShakers > 0));
            const progressPct =
              requiredShakers && minEnergy > 0
                ? Math.min(
                    100,
                    Math.round(
                      (Math.min(activeShakers / requiredShakers, 1) * 0.6 +
                        Math.min(shakeEnergy / minEnergy, 1) * 0.4) *
                        100
                    )
                  )
                : 0;
            const isDanger = progressPct >= 65;

            const firstSameScoreIdx = rankedPlayers.findIndex(
              (p) => p.birds_count === player.birds_count
            );
            const displayRank = firstSameScoreIdx >= 0 ? firstSameScoreIdx + 1 : index + 1;

            const displayName =
              disguised && !isMe
                ? disguisedAliases?.[player.id] ?? `Ave #${index + 1}`
                : player.name;
            const meme = playerMemeVisuals?.[player.id];

            return (
              <motion.button
                key={player.id}
                layout
                type="button"
                disabled={!canInteract || isThrottled}
                onClick={() => {
                  if (canInteract) {
                    onShakePerch(player.id, perch.kind);
                  }
                }}
                animate={
                  isJustFallen
                    ? { scale: [1, 1.03, 0.98, 1] }
                    : activity
                    ? activity.lastIsBrace
                      ? { scale: [1, 0.94, 1.03, 1] }
                      : { x: [0, -4, 4, -3, 3, 0], rotate: [0, -3.5, 3.5, -2, 2, 0] }
                    : { x: 0, y: 0, rotate: 0, scale: 1 }
                }
                transition={
                  isJustFallen
                    ? { duration: 0.72, ease: 'easeInOut' }
                    : { duration: 0.28, ease: 'easeInOut' }
                }
                title={
                  isLast
                    ? `${displayName} já está na base`
                    : isMe
                    ? activeShakers > 0
                      ? 'Clique rápido para se segurar!'
                      : 'Seu poleiro'
                    : canDrop
                    ? `Sacudir poleiro de ${displayName}!`
                    : `Poleiro de ${displayName}`
                }
                className={[
                  'relative text-left rounded-btn border transition-all touch-manipulation flex flex-col items-center',
                  isSidebar ? 'w-full px-2 pt-2 pb-1.5' : 'min-w-[110px] shrink-0 px-2 pt-2 pb-1.5',
                  isJustFallen
                    ? 'bg-rebel-coral-soft border-rebel-coral ring-2 ring-rebel-coral/60'
                    : isMe && activeShakers > 0
                    ? 'bg-nest-soft border-amber-500 ring-2 ring-amber-400/60 cursor-pointer'
                    : isDanger
                    ? 'bg-rebel-coral-soft/75 border-rebel-coral/80 cursor-pointer'
                    : displayRank === 1
                    ? 'bg-nest-soft/85 border-sepia/55'
                    : 'bg-sand/55 border-sepia/35',
                  canInteract
                    ? 'cursor-pointer hover:border-ink hover:bg-surface active:scale-[0.97]'
                    : 'cursor-default opacity-90',
                ].join(' ')}
              >
                {/* Linha topo: Posição + Nome + Pássaros */}
                <div className="w-full flex items-center justify-between gap-1 text-[10px] font-display font-extrabold leading-none mb-1">
                  <span
                    className={[
                      'px-1.5 py-0.5 rounded-full tabular-nums',
                      displayRank === 1
                        ? 'bg-nest text-[#262322] border border-sepia/60'
                        : 'bg-surface text-ink-muted border border-sepia/30',
                    ].join(' ')}
                  >
                    {displayRank}º
                  </span>
                  <span className="flex-1 truncate text-ink font-bold text-[11px] px-0.5">
                    {displayName}
                    {isMe ? ' (vc)' : ''}
                  </span>
                  <span className="font-extrabold text-ink tabular-nums shrink-0">
                    {player.birds_count}
                  </span>
                </div>

                {/* Ave empoleirada diretamente sobre a arte em aquarela do poleiro */}
                <div
                  className={[
                    'relative flex flex-col items-center w-full overflow-visible',
                    player.player_token === hostToken && !disguised ? 'pt-2' : 'pt-0.5',
                  ].join(' ')}
                >
                  <motion.div
                    animate={
                      isJustFallen
                        ? getBirdFallAnimation(perch.kind)
                        : { x: 0, y: 0, rotate: 0, scale: 1 }
                    }
                    transition={
                      isJustFallen
                        ? { duration: 0.9, ease: 'easeInOut' }
                        : { duration: 0.25 }
                    }
                    className="-mb-2 relative z-10"
                  >
                    <BirdAvatar
                      birdId={player.avatar_bird}
                      size="xs"
                      isHost={!disguised && player.player_token === hostToken}
                      disguised={disguised}
                      tomatoSplattered={meme?.tomatoSplattered}
                      flowerCleansed={meme?.flowerCleansed}
                      shameAccessory={meme?.shameAccessory}
                    />
                  </motion.div>
                  <div className="w-full max-w-[126px]">
                    <PerchBaseGraphic
                      kind={disguised ? 'branch' : perch.kind}
                      cracked={isDanger || isJustFallen}
                      isFalling={isJustFallen}
                    />
                  </div>
                </div>

                {/* Barra de tremor apenas enquanto estiver sendo sacudido */}
                {activeShakers > 0 && requiredShakers && (
                  <div className="w-full mt-1 space-y-0.5">
                    <div className="flex items-center justify-between text-[9px] font-display font-extrabold leading-none">
                      <span className={isDanger ? 'text-rebel-coral' : 'text-amber-600'}>
                        {activeShakers}/{requiredShakers} sacudindo
                      </span>
                      {isMe ? (
                        <span className="inline-flex items-center gap-0.5 text-flow-green">
                          <Shield size={9} strokeWidth={2.8} />
                          Segurar!
                        </span>
                      ) : braceCount > 0 ? (
                        <span className="text-flow-green">Firme!</span>
                      ) : null}
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-surface border border-sepia/35 overflow-hidden">
                      <div
                        style={{ width: `${progressPct}%` }}
                        className={[
                          'h-full transition-all duration-150',
                          isDanger ? 'bg-rebel-coral' : 'bg-nest',
                        ].join(' ')}
                      />
                    </div>
                  </div>
                )}
              </motion.button>
            );
          })}
        </div>
      )}

      {/* Rodapé informativo bem curto */}
      {(isSidebar || stripExpanded) && (
        <p className="text-[10px] font-sans text-ink-muted leading-tight text-center">
          {cooldownRemaining > 0
            ? 'Queda dos poleiros já usada nesta partida (1/1).'
            : requiredShakers
            ? `Se ${requiredShakers} sacudirem juntos: 20% de cair e descer 1 posição (1x/partida).`
            : 'Com 3+ jogadores a sala pode sacudir os poleiros para tentar derrubar!'}
        </p>
      )}
    </aside>
  );
};
