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

/**
 * Ilustração artesanal em SVG do poleiro temático de cada espécie
 * (galho, cubo de gelo, vitória-régia, cerca de madeira, flor ou beiral urbano).
 */
const PerchBaseGraphic: React.FC<{ kind: PerchKind; cracked?: boolean }> = ({
  kind,
  cracked = false,
}) => {
  switch (kind) {
    case 'ice':
      return (
        <svg viewBox="0 0 116 24" className="w-full h-5 overflow-visible" aria-hidden="true">
          <path
            d="M10 6 L104 5 L110 15 L100 22 L14 22 L6 14 Z"
            fill="#CFEAF9"
            stroke="#4C7A99"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M14 9 L96 8.5 L92 12.5 L18 13 Z"
            fill="#FFFFFF"
            fillOpacity="0.65"
          />
          {cracked && (
            <path
              d="M48 6 L55 12 L50 16 L58 21 M74 6 L70 13 L75 18"
              stroke="#2C5270"
              strokeWidth="1.5"
              strokeLinecap="round"
              fill="none"
            />
          )}
        </svg>
      );

    case 'lilypad':
      return (
        <svg viewBox="0 0 116 24" className="w-full h-5 overflow-visible" aria-hidden="true">
          <ellipse cx="58" cy="17" rx="52" ry="6" fill="#9BD0EA" fillOpacity="0.45" />
          <path
            d="M58 13 L82 6 C96 7 106 11 104 16 C102 21 82 23 58 23 C33 23 13 20 12 15 C11 10 26 6 48 6 Z"
            fill="#6FB879"
            stroke="#3B6B44"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M24 14 Q42 15 54 13 M58 14 Q74 17 92 14"
            stroke="#AEE0B1"
            strokeWidth="1.3"
            strokeLinecap="round"
            fill="none"
          />
          {cracked && (
            <circle cx="96" cy="9" r="2.2" fill="#89C9E8" />
          )}
        </svg>
      );

    case 'fence':
      return (
        <svg viewBox="0 0 116 24" className="w-full h-5 overflow-visible" aria-hidden="true">
          <rect x="20" y="9" width="9" height="14" rx="2" fill="#B68356" stroke="#5A4030" strokeWidth="1.6" />
          <rect x="87" y="9" width="9" height="14" rx="2" fill="#B68356" stroke="#5A4030" strokeWidth="1.6" />
          <rect x="6" y="4" width="104" height="9" rx="3" fill="#D4A273" stroke="#5A4030" strokeWidth="1.8" />
          <path d="M16 8.5 H46 M64 8.5 H98" stroke="#9A6B42" strokeWidth="1.1" strokeLinecap="round" />
          {cracked && (
            <path d="M55 4 L59 9 L56 13" stroke="#4A2E1E" strokeWidth="1.6" fill="none" />
          )}
        </svg>
      );

    case 'flower':
      return (
        <svg viewBox="0 0 116 24" className="w-full h-5 overflow-visible" aria-hidden="true">
          <path
            d="M12 17 Q58 11 104 16"
            stroke="#4D8A5A"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <ellipse cx="26" cy="14" rx="9" ry="4" transform="rotate(-14 26 14)" fill="#89C795" stroke="#3F6E48" strokeWidth="1.3" />
          <ellipse cx="90" cy="14" rx="9" ry="4" transform="rotate(14 90 14)" fill="#89C795" stroke="#3F6E48" strokeWidth="1.3" />
          <circle cx="51" cy="11" r="5" fill="#F6B5C9" stroke="#9C566C" strokeWidth="1.3" />
          <circle cx="65" cy="11" r="5" fill="#F6B5C9" stroke="#9C566C" strokeWidth="1.3" />
          <circle cx="58" cy="8" r="5.2" fill="#FCE0EA" stroke="#9C566C" strokeWidth="1.3" />
          <circle cx="58" cy="11" r="3" fill="#F2C14E" />
        </svg>
      );

    case 'ledge':
      return (
        <svg viewBox="0 0 116 24" className="w-full h-5 overflow-visible" aria-hidden="true">
          <rect x="6" y="5" width="104" height="12" rx="3" fill="#B8BCC4" stroke="#4A4E59" strokeWidth="1.8" />
          <path d="M8 17 L14 22 H102 L108 17" fill="#959AA6" stroke="#4A4E59" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M18 9 H48 M72 9 H96" stroke="#E4E7EC" strokeWidth="1.3" strokeLinecap="round" />
          {cracked && (
            <path d="M58 5 L54 11 L60 17" stroke="#3A3D45" strokeWidth="1.5" fill="none" />
          )}
        </svg>
      );

    case 'branch':
    default:
      return (
        <svg viewBox="0 0 116 24" className="w-full h-5 overflow-visible" aria-hidden="true">
          <path
            d="M4 13 Q34 8 62 11 T112 9 L111 16 Q64 19 32 16 T5 19 Z"
            fill="#9E6F4B"
            stroke="#5A4030"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <ellipse cx="18" cy="8" rx="7" ry="3.4" transform="rotate(-24 18 8)" fill="#88C18E" stroke="#3F6B46" strokeWidth="1.3" />
          <ellipse cx="98" cy="7" rx="6.5" ry="3.2" transform="rotate(20 98 7)" fill="#A3D39C" stroke="#3F6B46" strokeWidth="1.3" />
          {cracked && (
            <path d="M56 10 L60 14 L57 17" stroke="#3E2618" strokeWidth="1.6" fill="none" />
          )}
        </svg>
      );
  }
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
              Firme ({cooldownRemaining}r)
            </span>
          ) : requiredShakers ? (
            <span
              title={`Precisa de ${requiredShakers} jogadores sacudindo juntos (80%)`}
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
            <span className="text-rebel-coral">+1 pássaro</span>
            {recentTumble.transferredFromBelow && (
              <span className="text-flow-green"> ({recentTumble.belowName} -1)</span>
            )}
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
                    ? { y: [0, -8, 22, 0], rotate: [0, -18, 165, 0] }
                    : activity
                    ? activity.lastIsBrace
                      ? { scale: [1, 0.94, 1.03, 1] }
                      : { x: [0, -4, 4, -3, 3, 0], rotate: [0, -4, 4, -2, 2, 0] }
                    : { x: 0, y: 0, rotate: 0 }
                }
                transition={
                  isJustFallen
                    ? { duration: 0.62, ease: 'easeInOut' }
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

                {/* Ave empoleirada diretamente sobre o ícone ilustrado do poleiro */}
                <div
                  className={[
                    'relative flex flex-col items-center w-full',
                    player.player_token === hostToken && !disguised ? 'pt-2' : 'pt-0.5',
                  ].join(' ')}
                >
                  <div className="-mb-2.5 relative z-10">
                    <BirdAvatar
                      birdId={player.avatar_bird}
                      size="xs"
                      isHost={!disguised && player.player_token === hostToken}
                      disguised={disguised}
                      tomatoSplattered={meme?.tomatoSplattered}
                      flowerCleansed={meme?.flowerCleansed}
                      shameAccessory={meme?.shameAccessory}
                    />
                  </div>
                  <div className="w-full max-w-[112px]">
                    <PerchBaseGraphic kind={perch.kind} cracked={isDanger || isJustFallen} />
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
            ? `Próxima queda liberada em ${cooldownRemaining} ${
                cooldownRemaining === 1 ? 'rodada' : 'rodadas'
              }.`
            : requiredShakers
            ? `Se ${requiredShakers} sacudirem juntos, pode cair (+1 pássaro)! Clique no seu para segurar.`
            : 'Com 3+ jogadores a sala pode sacudir os poleiros para tentar derrubar!'}
        </p>
      )}
    </aside>
  );
};
