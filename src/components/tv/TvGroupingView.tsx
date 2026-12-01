import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, Wind, Laugh, HelpCircle, Sparkles, Feather } from 'lucide-react';
import { TactileCard } from '../ui/TactileCard';
import { BirdAvatar } from '../birds/BirdAvatar';
import {
  RoundModifierBanner,
  SecretAuthorBadge,
  SuddenDeathBanner,
} from '../game/RoundModifierBanner';
import { isSuddenDeathRound } from '../../utils/forbiddenWords';
import {
  calculateRoundScores,
  isValidAnswer,
  type ScoreCategory,
} from '../../utils/grouping';
import type {
  BranchReactionKind,
  FloatingBranchSticker,
  ProtestBranchPayload,
} from '../../hooks/useRoomReactions';
import type { PlayerStatusBadge } from '../../utils/playerMood';
import type { Answer, Player, Room, Round } from '../../types/game';

interface TvGroupingViewProps {
  room: Room;
  players: Player[];
  currentRound: Round | null;
  answers: Answer[];
  playerStatusBadges: Record<string, PlayerStatusBadge>;
  activeProtests: Record<string, ProtestBranchPayload>;
  protestCounts?: Record<string, number>;
  branchReactionCounts: Record<string, Record<BranchReactionKind, number>>;
  floatingBranchStickers: FloatingBranchSticker[];
}

const REACTION_META: {
  kind: BranchReactionKind;
  label: string;
  activeBg: string;
}[] = [
  { kind: 'laugh', label: 'Haha', activeBg: 'bg-nest text-[#262322]' },
  { kind: 'what', label: 'Quê?!', activeBg: 'bg-rebel-coral text-white' },
  { kind: 'genius', label: 'Gênio', activeBg: 'bg-sky text-white' },
];

function ReactionIcon({ kind }: { kind: BranchReactionKind }) {
  if (kind === 'laugh') return <Laugh size={13} strokeWidth={2.4} />;
  if (kind === 'what') return <HelpCircle size={13} strokeWidth={2.4} />;
  return <Sparkles size={13} strokeWidth={2.4} />;
}

export const TvGroupingView: React.FC<TvGroupingViewProps> = ({
  room,
  players,
  currentRound,
  answers,
  playerStatusBadges,
  activeProtests,
  protestCounts = {},
  branchReactionCounts,
  floatingBranchStickers,
}) => {
  const roundModifier = currentRound?.modifier ?? 'normal';
  const isSuddenDeath = isSuddenDeathRound(room, currentRound?.round_number);

  const playerMap = useMemo(() => {
    const map = new Map<string, Player>();
    players.forEach((p) => map.set(p.id, p));
    return map;
  }, [players]);

  const scorePreview = useMemo(
    () => calculateRoundScores(players, answers, roundModifier),
    [players, answers, roundModifier]
  );

  const branches = useMemo(() => {
    const map = new Map<string, { answer: Answer; player: Player }[]>();
    answers.filter(isValidAnswer).forEach((ans) => {
      const player = playerMap.get(ans.player_id);
      if (!player) return;
      const gId = ans.group_id || `grp_single_${ans.id}`;
      const list = map.get(gId) ?? [];
      list.push({ answer: ans, player });
      map.set(gId, list);
    });

    return Array.from(map.entries())
      .map(([groupId, items]) => {
        const sample = scorePreview.scoresByPlayerId[items[0].player.id];
        return {
          groupId,
          items,
          category: (sample?.category ?? 'SOLITARY') as ScoreCategory,
        };
      })
      .sort((a, b) => b.items.length - a.items.length);
  }, [answers, playerMap, scorePreview]);

  const timeoutPlayers = useMemo(
    () => players.filter((p) => scorePreview.scoresByPlayerId[p.id]?.category === 'TIMEOUT'),
    [players, scorePreview]
  );

  const getBranchTheme = (category: ScoreCategory) => {
    const isDouble = roundModifier === 'double_flock';
    const isGolden = roundModifier === 'golden_nest';
    switch (category) {
      case 'MAJORITY':
        return {
          cardBg: 'bg-flow-green-soft',
          badgeBg: 'bg-flow-green text-white',
          badgeText: isGolden ? 'No Bando (-1)' : 'No Bando (0)',
        };
      case 'MINORITY':
        return {
          cardBg: 'bg-nest-soft',
          badgeBg: 'bg-nest text-[#262322]',
          badgeText: isDouble ? 'Fora do Bando (+2)' : 'Fora do Bando (+1)',
        };
      case 'CHAOS':
        return {
          cardBg: 'bg-nest-soft',
          badgeBg: 'bg-rebel-coral text-white',
          badgeText: isDouble ? 'Caos Total (+2)' : 'Caos Total (+1)',
        };
      case 'SOLITARY':
      default:
        return {
          cardBg: 'bg-rebel-coral-soft',
          badgeBg: 'bg-rebel-coral text-white',
          badgeText: isDouble ? 'Pássaro Solitário (+4)' : 'Pássaro Solitário (+2)',
        };
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col justify-between px-6 lg:px-10 py-14 gap-5 max-w-7xl mx-auto w-full">
      {/* CABEÇALHO DA MESA DE JULGAMENTO */}
      <TactileCard className="p-5 lg:p-6 space-y-3 text-center" size="lg">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-sky text-white border border-ink font-display font-bold text-xs uppercase tracking-wide">
            <Feather size={12} />
            <span>Rodada {currentRound?.round_number ?? room.current_round}</span>
          </span>
          <SecretAuthorBadge authorName={currentRound?.author_name} revealed />
          <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-sand border border-sepia/40 font-display font-bold text-xs text-ink-muted">
            <span className="w-2 h-2 rounded-full bg-nest animate-pulse" />
            <span>O Host está julgando os galhos...</span>
          </span>
        </div>

        {isSuddenDeath && <SuddenDeathBanner compact />}
        <RoundModifierBanner
          modifier={roundModifier}
          forbiddenWord={currentRound?.forbidden_word}
          compact
        />

        <h1 className="font-display font-extrabold text-2xl sm:text-3xl lg:text-4xl text-ink leading-tight">
          {currentRound?.question_text ?? 'Mesa de Julgamento'}
        </h1>
      </TactileCard>

      {/* Banner de Caos Total */}
      {scorePreview.isChaos && (
        <div className="flex items-center justify-center gap-2.5 p-3.5 bg-nest-soft border-2 border-ink rounded-card shadow-hard text-base font-display font-extrabold text-ink text-center">
          <Wind size={22} className="text-rebel-coral shrink-0" />
          <span>
            Caos Total! Ninguém concordou com ninguém (
            {roundModifier === 'double_flock' ? '+2 pássaros' : '+1 pássaro'} para todos)
          </span>
        </div>
      )}

      {/* GRADE LARGA DE GALHOS */}
      {branches.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 flex-1 items-start">
          {branches.map((branch, idx) => {
            const theme = getBranchTheme(branch.category);
            const activeProtest = activeProtests[branch.groupId];
            const protestCount = protestCounts[branch.groupId] ?? 0;
            const isTribunalRequested = protestCount >= 2;
            const counts = branchReactionCounts[branch.groupId] ?? {
              laugh: 0,
              what: 0,
              genius: 0,
            };
            const stickers = floatingBranchStickers.filter(
              (s) => s.groupId === branch.groupId
            );
            const hasAnyReaction = counts.laugh > 0 || counts.what > 0 || counts.genius > 0;

            return (
              <motion.div
                key={branch.groupId}
                layout
                animate={
                  activeProtest ? { x: [0, -7, 7, -5, 5, -2, 2, 0] } : { x: 0 }
                }
                transition={
                  activeProtest
                    ? { duration: 0.45 }
                    : { type: 'spring', stiffness: 300, damping: 26 }
                }
                style={{ rotate: activeProtest ? 0 : idx % 2 === 0 ? -0.5 : 0.4 }}
                className="relative"
              >
                {/* Balão de protesto no Telão */}
                <AnimatePresence>
                  {activeProtest && (
                    <motion.div
                      key={activeProtest.id}
                      initial={{ opacity: 0, y: 12, scale: 0.78 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -12, scale: 0.85 }}
                      className="absolute -top-5 left-1/2 -translate-x-1/2 z-20 pointer-events-none"
                    >
                      <div className="relative flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-surface border-2 border-rebel-coral shadow-hard whitespace-nowrap">
                        <img
                          src="/art/badge-gavel.webp"
                          alt=""
                          draggable={false}
                          className="w-6 h-6 object-contain"
                        />
                        <span className="font-display font-extrabold text-sm text-rebel-coral">
                          É A MESMA COISA!
                        </span>
                        <span className="font-sans text-xs font-bold text-ink-muted">
                          ({activeProtest.playerName})
                        </span>
                        <span className="absolute left-1/2 -bottom-[6px] -translate-x-1/2 w-3 h-3 bg-surface border-r-2 border-b-2 border-rebel-coral rotate-45" />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Adesivos subindo do galho */}
                <div className="pointer-events-none absolute inset-x-0 bottom-8 z-20 flex justify-end pr-4 overflow-visible">
                  <AnimatePresence>
                    {stickers.map((st) => {
                      const def =
                        REACTION_META.find((r) => r.kind === st.kind) ?? REACTION_META[0];
                      return (
                        <motion.div
                          key={st.id}
                          initial={{ opacity: 0, y: 8, x: st.offsetX, scale: 0.7 }}
                          animate={{ opacity: [0, 1, 1, 0], y: -64, scale: [0.7, 1.12, 0.96] }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 1.15, ease: 'easeOut' }}
                          className={`absolute inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-sepia shadow-hard-xs font-display font-extrabold text-xs whitespace-nowrap ${def.activeBg}`}
                        >
                          <ReactionIcon kind={st.kind} />
                          <span>{def.label}</span>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>

                <div
                  className={[
                    'rounded-card border-2 shadow-hard-lg p-4 flex flex-col gap-3',
                    theme.cardBg,
                    activeProtest
                      ? 'border-rebel-coral ring-4 ring-rebel-coral/60'
                      : isTribunalRequested
                      ? 'border-amber-500 ring-2 ring-amber-400/75'
                      : 'border-ink',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-ink/15">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-full bg-surface border-2 border-ink shadow-hard-xs flex items-center justify-center font-display font-extrabold text-sm text-ink shrink-0">
                        {branch.items.length}
                      </span>
                      <span
                        className={`px-3 py-0.5 rounded-full border border-ink shadow-hard-xs font-display font-bold text-xs truncate ${theme.badgeBg}`}
                      >
                        {theme.badgeText}
                      </span>
                    </div>

                    {hasAnyReaction && (
                      <div className="flex items-center gap-1 shrink-0">
                        {REACTION_META.map((def) => {
                          const c = counts[def.kind] ?? 0;
                          if (c === 0) return null;
                          return (
                            <span
                              key={def.kind}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-sepia text-[11px] font-display font-extrabold ${def.activeBg}`}
                            >
                              <ReactionIcon kind={def.kind} />
                              <span>{c}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-2">
                    {branch.items.map(({ answer, player }) => (
                      <div
                        key={answer.id}
                        className={[
                          'flex items-center gap-3 bg-surface border-2 rounded-btn shadow-hard-xs px-3.5 py-2.5',
                          answer.is_all_in
                            ? 'border-amber-500 ring-2 ring-amber-400/60'
                            : 'border-ink',
                        ].join(' ')}
                      >
                        <BirdAvatar
                          birdId={player.avatar_bird}
                          size="sm"
                          isHost={player.player_token === room.host_token}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-hand text-2xl lg:text-3xl text-ink leading-tight break-words">
                            {answer.raw_text}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span className="font-sans text-xs font-bold text-ink-muted truncate">
                              {player.name}
                            </span>
                            {answer.is_all_in && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-nest text-[#262322] border border-sepia text-[10px] font-display font-extrabold">
                                <img
                                  src="/art/badge-allin.webp"
                                  alt=""
                                  draggable={false}
                                  className="w-3.5 h-3.5 object-contain"
                                />
                                <span>Apostou Tudo!</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <TactileCard className="p-8 text-center space-y-2 max-w-xl mx-auto" size="lg">
          <Clock size={32} className="mx-auto text-rebel-coral" />
          <p className="font-display font-extrabold text-2xl text-ink">
            Ninguém respondeu nesta rodada!
          </p>
        </TactileCard>
      )}

      {/* Timeouts + Faixa compacta de jogadores (alvos de tomates e cantos no Telão) */}
      <div className="space-y-3">
        {timeoutPlayers.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-card bg-sand/85 border-2 border-dashed border-ink/40">
            <span className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-rebel-coral">
              <Clock size={14} />
              <span>
                Dormiram no Ninho ({roundModifier === 'double_flock' ? '+4' : '+2'}):
              </span>
            </span>
            {timeoutPlayers.map((p) => (
              <span
                key={p.id}
                className="px-2.5 py-0.5 rounded-full bg-surface border border-ink font-display font-bold text-xs text-ink"
              >
                {p.name}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {players.map((p) => {
            const mood = playerStatusBadges[p.id];
            return (
              <div
                key={p.id}
                data-player-seat-id={p.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface border-2 border-ink shadow-hard-xs"
              >
                <BirdAvatar
                  birdId={p.avatar_bird}
                  size="xs"
                  birdCount={p.birds_count}
                  isHost={p.player_token === room.host_token}
                  isLeader={mood?.isLeader}
                  isLastPlace={mood?.isLastPlace}
                  hasHotStreak={mood?.hasHotStreak}
                  streakCount={mood?.streak}
                />
                <span className="font-display font-bold text-sm text-ink max-w-[110px] truncate">
                  {p.name}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
