import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  Crown,
  Feather,
  Compass,
  Sparkles,
  HeartHandshake,
  Split,
  Trophy,
} from 'lucide-react';
import { TactileCard } from '../ui/TactileCard';
import { BirdAvatar } from '../birds/BirdAvatar';
import { playVictoryFanfare } from '../../utils/sound';
import type { AwardIconName, MatchAwardsResult } from '../../utils/awards';
import type { Room } from '../../types/game';

interface TvFinishedViewProps {
  room: Room;
  result: MatchAwardsResult;
  totalRounds: number;
}

const CONFETTI_COLORS = ['#2E8B57', '#EAB308', '#E05A47', '#4A8FE7', '#F3B7C9'];

function AwardIcon({ name, color }: { name: AwardIconName; color: string }) {
  switch (name) {
    case 'Crown':
      return <Crown size={20} style={{ color }} strokeWidth={2.5} />;
    case 'Feather':
      return <Feather size={20} style={{ color }} strokeWidth={2.5} />;
    case 'Compass':
      return <Compass size={20} style={{ color }} strokeWidth={2.5} />;
    case 'Sparkles':
    default:
      return <Sparkles size={20} style={{ color }} strokeWidth={2.5} />;
  }
}

export const TvFinishedView: React.FC<TvFinishedViewProps> = ({
  room,
  result,
  totalRounds,
}) => {
  useEffect(() => {
    playVictoryFanfare();
    try {
      confetti({
        particleCount: 95,
        spread: 90,
        origin: { y: 0.55 },
        colors: CONFETTI_COLORS,
      });
      const second = window.setTimeout(() => {
        confetti({
          particleCount: 55,
          angle: 60,
          spread: 60,
          origin: { x: 0.08, y: 0.65 },
          colors: CONFETTI_COLORS,
        });
        confetti({
          particleCount: 55,
          angle: 120,
          spread: 60,
          origin: { x: 0.92, y: 0.65 },
          colors: CONFETTI_COLORS,
        });
      }, 420);
      return () => window.clearTimeout(second);
    } catch {
      // ignore
    }
  }, []);

  const top1 = result.ranking[0];
  const top2 = result.ranking[1];
  const top3 = result.ranking[2];

  const pairList = [result.pairAwards.soulmates, result.pairAwards.opposites].filter(
    (p): p is NonNullable<typeof p> => p !== null
  );

  return (
    <div className="min-h-[100dvh] flex flex-col justify-between px-6 lg:px-10 py-14 gap-6 max-w-7xl mx-auto w-full">
      {/* TOPO: Título + Pódio Gigante */}
      <div className="flex flex-col items-center gap-4">
        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-nest text-[#262322] border-2 border-ink shadow-hard-xs font-display font-extrabold text-sm">
            <Trophy size={15} />
            <span>
              Pódio Final | Sala {room.code} | {totalRounds || room.current_round} rodadas
            </span>
          </div>
          <h1 className="font-display font-extrabold text-4xl lg:text-5xl text-ink tracking-tight leading-none pt-1">
            Fim de Voo!
          </h1>
        </div>

        {/* Pódio Top 3 / Top 2 */}
        {result.ranking.length >= 2 && (
          <div
            className={[
              'grid items-end gap-5 w-full pt-4',
              top3 ? 'grid-cols-3 max-w-3xl' : 'grid-cols-2 max-w-xl',
            ].join(' ')}
          >
            {/* 2º Lugar (esquerda no Top 3) */}
            {top3 && top2 && (
              <motion.div
                data-player-seat-id={top2.player.id}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.16 }}
                className="flex flex-col items-center gap-2 min-w-0"
              >
                <BirdAvatar
                  birdId={top2.player.avatar_bird}
                  size="lg"
                  birdCount={top2.player.birds_count}
                />
                <span className="font-display font-extrabold text-lg text-ink truncate max-w-full">
                  {top2.player.name}
                </span>
                <div className="w-full h-24 bg-surface border-2 border-ink rounded-t-card shadow-hard flex flex-col items-center justify-center">
                  <span className="font-display font-extrabold text-3xl text-ink leading-none">
                    2º
                  </span>
                  <span className="text-xs font-sans font-bold text-ink-muted mt-1">
                    {top2.player.birds_count} páss.
                  </span>
                </div>
              </motion.div>
            )}

            {/* 1º Lugar */}
            {top1 && (
              <motion.div
                data-player-seat-id={top1.player.id}
                initial={{ opacity: 0, y: 28, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.05, type: 'spring', stiffness: 240, damping: 20 }}
                className="flex flex-col items-center gap-2 min-w-0"
              >
                <BirdAvatar
                  birdId={top1.player.avatar_bird}
                  size="xl"
                  birdCount={top1.player.birds_count}
                  isLeader
                />
                <span className="font-display font-extrabold text-xl lg:text-2xl text-ink truncate max-w-full">
                  {result.hasFirstPlaceTie
                    ? result.firstPlaceWinners.map((w) => w.name).join(' & ')
                    : top1.player.name}
                </span>
                <div className="w-full h-32 bg-nest text-[#262322] border-2 border-ink rounded-t-card shadow-hard-lg flex flex-col items-center justify-center">
                  <span className="font-display font-extrabold text-4xl leading-none">
                    1º
                  </span>
                  <span className="text-xs font-display font-extrabold uppercase tracking-wider mt-1">
                    {result.hasFirstPlaceTie ? 'Campeões' : 'Líder do Bando'}
                  </span>
                  <span className="text-sm font-sans font-bold mt-0.5">
                    {top1.player.birds_count}{' '}
                    {top1.player.birds_count === 1 ? 'pássaro' : 'pássaros'}
                  </span>
                </div>
              </motion.div>
            )}

            {/* 2º Lugar quando só há 2 jogadores */}
            {!top3 && top2 && (
              <motion.div
                data-player-seat-id={top2.player.id}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.16 }}
                className="flex flex-col items-center gap-2 min-w-0"
              >
                <BirdAvatar
                  birdId={top2.player.avatar_bird}
                  size="lg"
                  birdCount={top2.player.birds_count}
                />
                <span className="font-display font-extrabold text-lg text-ink truncate max-w-full">
                  {top2.player.name}
                </span>
                <div className="w-full h-24 bg-surface border-2 border-ink rounded-t-card shadow-hard flex flex-col items-center justify-center">
                  <span className="font-display font-extrabold text-3xl text-ink leading-none">
                    2º
                  </span>
                  <span className="text-xs font-sans font-bold text-ink-muted mt-1">
                    {top2.player.birds_count} páss.
                  </span>
                </div>
              </motion.div>
            )}

            {/* 3º Lugar */}
            {top3 && (
              <motion.div
                data-player-seat-id={top3.player.id}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.24 }}
                className="flex flex-col items-center gap-2 min-w-0"
              >
                <BirdAvatar
                  birdId={top3.player.avatar_bird}
                  size="lg"
                  birdCount={top3.player.birds_count}
                />
                <span className="font-display font-extrabold text-lg text-ink truncate max-w-full">
                  {top3.player.name}
                </span>
                <div className="w-full h-18 py-3 bg-sand border-2 border-ink rounded-t-card shadow-hard flex flex-col items-center justify-center">
                  <span className="font-display font-extrabold text-2xl text-ink leading-none">
                    3º
                  </span>
                  <span className="text-xs font-sans font-bold text-ink-muted mt-0.5">
                    {top3.player.birds_count} páss.
                  </span>
                </div>
              </motion.div>
            )}
          </div>
        )}
      </div>

      {/* PRÊMIOS INDIVIDUAIS (4 cols) + CONEXÕES DO BANDO */}
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {result.awards.map((award) => (
            <TactileCard
              key={award.id}
              className="p-4 flex flex-col justify-between gap-2.5"
              size="sm"
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <AwardIcon name={award.iconName} color={award.accentColor} />
                  <h3 className="font-display font-extrabold text-base text-ink">
                    {award.title}
                  </h3>
                </div>
                <p className="text-xs font-sans text-ink-muted mt-0.5">{award.subtitle}</p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-ink/15">
                {award.winners.length > 0 ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <BirdAvatar birdId={award.winners[0].avatar_bird} size="xs" />
                    <span className="font-display font-extrabold text-sm text-ink truncate">
                      {award.winners.map((w) => w.name).join(', ')}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs font-sans text-ink-muted italic">Sem vencedor</span>
                )}
              </div>

              <span
                style={{
                  borderColor: 'var(--ink-border)',
                  backgroundColor: `${award.accentColor}26`,
                }}
                className="self-start px-2.5 py-0.5 rounded-full border font-display font-bold text-[11px] text-ink"
              >
                {award.statLabel}
              </span>
            </TactileCard>
          ))}
        </div>

        {pairList.length > 0 && (
          <div
            className={[
              'grid gap-3.5',
              pairList.length === 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 max-w-xl mx-auto',
            ].join(' ')}
          >
            {pairList.map((pair) => {
              const isSoulmates = pair.id === 'soulmates';
              const [pA, pB] = pair.players;
              return (
                <TactileCard
                  key={pair.id}
                  className="p-4 flex items-center justify-between gap-4"
                  size="sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex items-center -space-x-2 shrink-0">
                      <BirdAvatar birdId={pA.avatar_bird} size="md" />
                      <BirdAvatar birdId={pB.avatar_bird} size="md" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {isSoulmates ? (
                          <HeartHandshake
                            size={18}
                            style={{ color: pair.accentColor }}
                            strokeWidth={2.5}
                          />
                        ) : (
                          <Split
                            size={18}
                            style={{ color: pair.accentColor }}
                            strokeWidth={2.5}
                          />
                        )}
                        <span className="font-display font-extrabold text-base text-ink">
                          {pair.title}
                        </span>
                      </div>
                      <div className="font-display font-bold text-sm text-ink truncate">
                        {pA.name} &amp; {pB.name}
                      </div>
                      <div
                        className="text-xs font-sans font-semibold"
                        style={{ color: pair.accentColor }}
                      >
                        {pair.statLabel}
                      </div>
                    </div>
                  </div>
                </TactileCard>
              );
            })}
          </div>
        )}
      </div>

      {/* RODAPÉ: Aguardando Host */}
      <div className="flex justify-center">
        <motion.div
          animate={{ scale: [1, 1.015, 1] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          className="inline-flex items-center gap-2.5 px-6 py-3 rounded-full bg-surface border-2 border-ink shadow-hard font-display font-bold text-sm lg:text-base text-ink"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-nest border border-ink animate-pulse" />
          <span>Aguardando o Host iniciar nova partida...</span>
        </motion.div>
      </div>
    </div>
  );
};
