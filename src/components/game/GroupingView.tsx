import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Merge,
  Unlink,
  RotateCcw,
  Feather,
  AlertCircle,
  Loader2,
  Check,
  Clock,
  Wind,
  X,
  UserPlus,
  Laugh,
  HelpCircle,
  Lightbulb,
  EyeOff,
  Send,
  Vote,
} from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';
import { TactileCard } from '../ui/TactileCard';
import { SoundToggle } from '../ui/SoundToggle';
import { HowToPlayButton } from '../ui/HowToPlayModal';
import { LeaveRoomButton } from '../ui/LeaveRoomButton';
import { BirdAvatar } from '../birds/BirdAvatar';
import { BirdCallButton, ThrowablePicker } from './ReactionBar';
import { PerchRankingPanel } from './PerchRankingPanel';
import {
  RoundModifierBanner,
  SecretAuthorBadge,
  SuddenDeathBanner,
} from './RoundModifierBanner';
import { isSuddenDeathRound } from '../../utils/forbiddenWords';
import {
  calculateRoundScores,
  isValidAnswer,
  type ScoreCategory,
} from '../../utils/grouping';
import { playPop } from '../../utils/sound';
import {
  confirmGroupingAndScore,
  mergeAnswerGroups,
  reapplyAutoGrouping,
  splitAnswerFromGroup,
} from '../../services/gameActions';
import type {
  BranchReactionKind,
  FloatingBranchSticker,
  ImpostorRoundPayload,
  PerchActivityState,
  PerchHoldPayload,
  PerchTumblePayload,
  ProtestBranchPayload,
  ReactionKey,
  ThrowableItem,
} from '../../hooks/useRoomReactions';
import type { PerchKind } from '../../utils/perchRanking';
import {
  MAX_IMPOSTOR_ACCUSATION_LENGTH,
  resolveImpostorVerdict,
  type ImpostorVerdictSummary,
  type ImpostorVoteEntry,
  type PlayerMemeVisual,
} from '../../utils/chaosEngine';
import type { PlayerStatusBadge } from '../../utils/playerMood';
import type { Answer, Player, Room, Round } from '../../types/game';

interface GroupingViewProps {
  room: Room;
  players: Player[];
  currentPlayer: Player;
  currentRound: Round | null;
  answers: Answer[];
  playerStatusBadges?: Record<string, PlayerStatusBadge>;
  onSendReaction?: (key: ReactionKey) => void;
  isReactionThrottled?: boolean;
  onSendBirdCall: () => void;
  isBirdCallThrottled: boolean;
  armedThrowItem: ThrowableItem | null;
  onSelectThrowItem: (item: ThrowableItem | null) => void;
  onThrowItem: (toPlayerId: string, item: ThrowableItem) => void;
  isThrowThrottled: boolean;
  activeProtests: Record<string, ProtestBranchPayload>;
  protestCounts?: Record<string, number>;
  onProtestBranch: (groupId: string) => void;
  isProtestThrottled: boolean;
  branchReactionCounts: Record<string, Record<BranchReactionKind, number>>;
  floatingBranchStickers: FloatingBranchSticker[];
  onSendBranchReaction: (groupId: string, kind: BranchReactionKind) => void;
  isBranchReactThrottled: boolean;
  perchShakeEnabled?: boolean;
  lastPerchTumbleRound?: number | null;
  perchActivity?: Record<string, PerchActivityState>;
  recentPerchTumble?: PerchTumblePayload | null;
  recentPerchHold?: PerchHoldPayload | null;
  isPerchShakeThrottled?: boolean;
  onShakePerch?: (targetPlayerId: string, perchKind: PerchKind) => void;
  isDisguisedRound?: boolean;
  disguisedAliases?: Record<string, string>;
  activeImpostorRound?: ImpostorRoundPayload | null;
  impostorVotes?: Record<string, ImpostorVoteEntry>;
  onSendImpostorVote?: (roundNumber: number, suspectId: string, accusation?: string) => void;
  onBroadcastImpostorVerdict?: (verdict: ImpostorVerdictSummary) => Promise<void> | void;
  playerMemeVisuals?: Record<string, PlayerMemeVisual>;
  onLeaveRoom: () => Promise<void>;
  onAnswersOptimisticUpdate: React.Dispatch<React.SetStateAction<Answer[]>>;
  onRoomOptimisticUpdate: (patch: Partial<Room>) => void;
}

const BRANCH_REACTION_DEFS: {
  kind: BranchReactionKind;
  label: string;
  activeBg: string;
}[] = [
  { kind: 'laugh', label: 'Haha', activeBg: 'bg-nest text-[#262322]' },
  { kind: 'what', label: 'Quê?!', activeBg: 'bg-rebel-coral text-white' },
  { kind: 'genius', label: 'Gênio', activeBg: 'bg-sky text-white' },
];

function BranchReactionIcon({ kind, size = 11 }: { kind: BranchReactionKind; size?: number }) {
  switch (kind) {
    case 'laugh':
      return <Laugh size={size} strokeWidth={2.4} />;
    case 'what':
      return <HelpCircle size={size} strokeWidth={2.4} />;
    case 'genius':
    default:
      return <Lightbulb size={size} strokeWidth={2.4} />;
  }
}

interface BranchGroup {
  groupId: string;
  items: {
    answer: Answer;
    player: Player;
  }[];
  category: ScoreCategory;
  birdsPenalty: number;
}

export const GroupingView: React.FC<GroupingViewProps> = ({
  room,
  players,
  currentPlayer,
  currentRound,
  answers,
  playerStatusBadges = {},
  onSendBirdCall,
  isBirdCallThrottled,
  armedThrowItem,
  onSelectThrowItem,
  onThrowItem,
  isThrowThrottled,
  activeProtests,
  protestCounts = {},
  onProtestBranch,
  isProtestThrottled,
  branchReactionCounts,
  floatingBranchStickers,
  onSendBranchReaction,
  isBranchReactThrottled,
  perchShakeEnabled = false,
  lastPerchTumbleRound = null,
  perchActivity = {},
  recentPerchTumble = null,
  recentPerchHold = null,
  isPerchShakeThrottled = false,
  onShakePerch,
  isDisguisedRound = false,
  disguisedAliases,
  activeImpostorRound = null,
  impostorVotes = {},
  onSendImpostorVote,
  onBroadcastImpostorVerdict,
  playerMemeVisuals = {},
  onLeaveRoom,
  onAnswersOptimisticUpdate,
  onRoomOptimisticUpdate,
}) => {
  const isHost = room.host_token === currentPlayer.player_token;

  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [isMutatingGroup, setIsMutatingGroup] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [accusationDraft, setAccusationDraft] = useState('');

  const playerMap = useMemo(() => {
    const map = new Map<string, Player>();
    players.forEach((p) => map.set(p.id, p));
    return map;
  }, [players]);

  const roundModifier = currentRound?.modifier ?? 'normal';

  const scorePreview = useMemo(
    () => calculateRoundScores(players, answers, roundModifier),
    [players, answers, roundModifier]
  );

  // Monta os "Galhos" ordenados do maior grupo para o menor
  const branches = useMemo<BranchGroup[]>(() => {
    const map = new Map<string, { answer: Answer; player: Player }[]>();

    answers.filter(isValidAnswer).forEach((ans) => {
      const player = playerMap.get(ans.player_id);
      if (!player) return;
      const gId = ans.group_id || `grp_single_${ans.id}`;
      const list = map.get(gId) ?? [];
      list.push({ answer: ans, player });
      map.set(gId, list);
    });

    const list: BranchGroup[] = Array.from(map.entries()).map(([groupId, items]) => {
      const sampleScore = scorePreview.scoresByPlayerId[items[0].player.id];
      return {
        groupId,
        items,
        category: sampleScore?.category ?? 'SOLITARY',
        birdsPenalty: sampleScore?.birdsReceived ?? 2,
      };
    });

    return list.sort((a, b) => {
      if (b.items.length !== a.items.length) {
        return b.items.length - a.items.length;
      }
      const timeA = new Date(a.items[0].answer.submitted_at).getTime();
      const timeB = new Date(b.items[0].answer.submitted_at).getTime();
      return timeA - timeB;
    });
  }, [answers, playerMap, scorePreview]);

  // Jogadores que não enviaram resposta válida (exclui quem entrou depois)
  const timeoutPlayers = useMemo(() => {
    return players.filter(
      (p) => scorePreview.scoresByPlayerId[p.id]?.category === 'TIMEOUT'
    );
  }, [players, scorePreview]);

  // Jogadores que entraram no meio da rodada (não sofrem penalidade)
  const lateJoinPlayers = useMemo(() => {
    return players.filter(
      (p) => scorePreview.scoresByPlayerId[p.id]?.category === 'LATE_JOIN'
    );
  }, [players, scorePreview]);

  const isImpostorRoundActive = Boolean(
    activeImpostorRound &&
      currentRound &&
      activeImpostorRound.roundNumber === currentRound.round_number
  );

  const activeRoundPlayers = useMemo(() => {
    const lateIds = new Set(lateJoinPlayers.map((p) => p.id));
    return players.filter((p) => !lateIds.has(p.id));
  }, [players, lateJoinPlayers]);

  const roundImpostorVotes = useMemo(() => {
    if (!isImpostorRoundActive || !currentRound) return {} as Record<string, ImpostorVoteEntry>;
    const validIds = new Set(activeRoundPlayers.map((p) => p.id));
    const filtered: Record<string, ImpostorVoteEntry> = {};
    Object.values(impostorVotes).forEach((v) => {
      if (
        v.roundNumber === currentRound.round_number &&
        v.voterId !== v.suspectId &&
        validIds.has(v.voterId) &&
        validIds.has(v.suspectId)
      ) {
        filtered[v.voterId] = v;
      }
    });
    return filtered;
  }, [isImpostorRoundActive, currentRound, activeRoundPlayers, impostorVotes]);

  const myImpostorVote = roundImpostorVotes[currentPlayer.id] ?? null;

  const votesCountBySuspectId = useMemo(() => {
    const counts: Record<string, number> = {};
    Object.values(roundImpostorVotes).forEach((v) => {
      counts[v.suspectId] = (counts[v.suspectId] ?? 0) + 1;
    });
    return counts;
  }, [roundImpostorVotes]);

  const liveAccusations = useMemo(() => {
    return Object.values(roundImpostorVotes)
      .filter((v) => Boolean(v.accusation && v.accusation.trim().length > 0))
      .map((v) => ({
        voterId: v.voterId,
        voterName: playerMap.get(v.voterId)?.name ?? v.voterName,
        suspectName: playerMap.get(v.suspectId)?.name ?? 'Suspeito',
        text: v.accusation!.trim(),
      }));
  }, [roundImpostorVotes, playerMap]);

  const isMeImpostor = Boolean(
    isImpostorRoundActive && activeImpostorRound?.impostorPlayerId === currentPlayer.id
  );
  const canIVoteImpostor = activeRoundPlayers.some((p) => p.id === currentPlayer.id);
  const impostorTotalVotes = Object.keys(roundImpostorVotes).length;
  const impostorSuspectCandidates = useMemo(
    () => activeRoundPlayers.filter((p) => p.id !== currentPlayer.id),
    [activeRoundPlayers, currentPlayer.id]
  );

  useEffect(() => {
    setAccusationDraft('');
  }, [currentRound?.id]);

  const handleSelectImpostorSuspect = (suspectId: string) => {
    if (!isImpostorRoundActive || !currentRound || !onSendImpostorVote || !canIVoteImpostor) return;
    playPop();
    onSendImpostorVote(currentRound.round_number, suspectId, accusationDraft);
  };

  const handleSubmitAccusation = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !isImpostorRoundActive ||
      !currentRound ||
      !onSendImpostorVote ||
      !myImpostorVote ||
      !canIVoteImpostor
    ) {
      return;
    }
    playPop();
    onSendImpostorVote(currentRound.round_number, myImpostorVote.suspectId, accusationDraft);
  };

  // Limpa seleção se o grupo selecionado deixou de existir após fusão/reagrupamento
  useEffect(() => {
    if (selectedGroupId && !branches.some((b) => b.groupId === selectedGroupId)) {
      setSelectedGroupId(null);
    }
  }, [branches, selectedGroupId]);

  const handleGroupClick = async (clickedGroupId: string) => {
    if (!isHost || !currentRound || isMutatingGroup || isConfirming) return;
    setErrorMsg(null);

    if (!selectedGroupId) {
      if (branches.length < 2) return;
      playPop();
      setSelectedGroupId(clickedGroupId);
      return;
    }

    if (selectedGroupId === clickedGroupId) {
      setSelectedGroupId(null);
      return;
    }

    const sourceId = selectedGroupId;
    const targetId = clickedGroupId;
    setSelectedGroupId(null);
    setIsMutatingGroup(true);
    playPop();

    // Atualização otimista imediata
    onAnswersOptimisticUpdate((prev) =>
      prev.map((a) => (a.group_id === sourceId ? { ...a, group_id: targetId } : a))
    );

    try {
      await mergeAnswerGroups(currentRound.id, sourceId, targetId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao juntar os galhos.';
      setErrorMsg(msg);
    } finally {
      setIsMutatingGroup(false);
    }
  };

  const handleMergeTwoGroups = async (sourceId: string, targetId: string) => {
    if (!isHost || !currentRound || isMutatingGroup || isConfirming) return;
    if (sourceId === targetId) return;
    setSelectedGroupId(null);
    setErrorMsg(null);
    setIsMutatingGroup(true);
    playPop();

    onAnswersOptimisticUpdate((prev) =>
      prev.map((a) => (a.group_id === sourceId ? { ...a, group_id: targetId } : a))
    );

    try {
      await mergeAnswerGroups(currentRound.id, sourceId, targetId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao juntar os galhos.';
      setErrorMsg(msg);
    } finally {
      setIsMutatingGroup(false);
    }
  };

  // Galhos destacados pelo Tribunal do Bando (2+ jogadores distintos bateram o martelinho)
  const tribunalBranches = useMemo(
    () =>
      branches
        .filter((b) => (protestCounts[b.groupId] ?? 0) >= 2)
        .sort((a, b) => (protestCounts[b.groupId] ?? 0) - (protestCounts[a.groupId] ?? 0)),
    [branches, protestCounts]
  );
  const isSuddenDeath = isSuddenDeathRound(room, currentRound?.round_number);

  const handleSplitAnswer = async (
    e: React.MouseEvent,
    answerId: string
  ) => {
    e.stopPropagation();
    if (!isHost || isMutatingGroup || isConfirming) return;
    setErrorMsg(null);
    setSelectedGroupId(null);
    setIsMutatingGroup(true);

    try {
      const newGroupId = await splitAnswerFromGroup(answerId);
      playPop();
      onAnswersOptimisticUpdate((prev) =>
        prev.map((a) => (a.id === answerId ? { ...a, group_id: newGroupId } : a))
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao separar resposta.';
      setErrorMsg(msg);
    } finally {
      setIsMutatingGroup(false);
    }
  };

  const handleReapplyAuto = async () => {
    if (!isHost || !currentRound || isMutatingGroup || isConfirming) return;
    setErrorMsg(null);
    setSelectedGroupId(null);
    setIsMutatingGroup(true);

    try {
      const groupMap = await reapplyAutoGrouping(currentRound.id, answers);
      onAnswersOptimisticUpdate((prev) =>
        prev.map((a) => (groupMap[a.id] ? { ...a, group_id: groupMap[a.id] } : a))
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao reagrupar automaticamente.';
      setErrorMsg(msg);
    } finally {
      setIsMutatingGroup(false);
    }
  };

  const handleConfirmAndRelease = async () => {
    if (!isHost || !currentRound || isConfirming || isMutatingGroup) return;
    setIsConfirming(true);
    setSelectedGroupId(null);
    setErrorMsg(null);

    try {
      let impostorOutcome: {
        impostorPlayerId: string;
        caught: boolean;
        votesCast: number;
      } | null = null;

      if (isImpostorRoundActive && activeImpostorRound) {
        const verdict = resolveImpostorVerdict(
          activeImpostorRound,
          roundImpostorVotes,
          activeRoundPlayers
        );
        impostorOutcome = {
          impostorPlayerId: verdict.impostorPlayerId,
          caught: verdict.caught,
          votesCast: verdict.totalVotes,
        };
        if (onBroadcastImpostorVerdict) {
          await onBroadcastImpostorVerdict(verdict);
        }
      }

      const { nextBirdsPool, applied } = await confirmGroupingAndScore(
        room,
        currentRound,
        players,
        answers,
        impostorOutcome
      );
      if (applied) {
        onRoomOptimisticUpdate({
          status: 'BIRDS_FLYING',
          birds_pool: nextBirdsPool,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao confirmar e calcular pontuação.';
      setErrorMsg(msg);
      setIsConfirming(false);
    }
  };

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
    <div className="min-h-[100dvh] bg-paper flex flex-col overflow-x-clip">
      {/* Cabeçalho fixo compacto */}
      <header className="w-full bg-surface border-b-2 border-ink shadow-hard-xs sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 bg-sky text-white border border-ink rounded-full shadow-hard-xs text-[11px] font-display font-bold uppercase tracking-wide min-w-0 max-w-[130px] sm:max-w-none">
              <Feather size={11} className="shrink-0" />
              <span className="truncate">{currentRound?.question_category ?? 'Julgamento'}</span>
            </span>
            <span className="text-xs font-display font-bold text-ink-muted shrink-0">
              Rodada {currentRound?.round_number ?? room.current_round}
              {room.mode === 'ROUNDS' ? ` / ${room.total_rounds}` : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-1.5 max-w-full ml-auto">
            {isHost && branches.length > 0 && (
              <button
                type="button"
                onClick={handleReapplyAuto}
                disabled={isMutatingGroup || isConfirming}
                className="inline-flex items-center gap-1 h-8 sm:h-9 px-2 sm:px-2.5 rounded-btn bg-sand hover:bg-nest/30 text-ink border-2 border-ink shadow-hard-xs active:translate-y-[2px] active:shadow-none font-display font-bold text-[11px] transition-all cursor-pointer touch-manipulation disabled:opacity-50 shrink-0"
              >
                <RotateCcw size={12} />
                <span className="hidden sm:inline">Reagrupar automático</span>
                <span className="sm:hidden">Auto</span>
              </button>
            )}
            <HowToPlayButton />
            <SoundToggle />
            <LeaveRoomButton onConfirmLeave={onLeaveRoom} requireConfirm />
          </div>
        </div>
      </header>

      {/* Corpo principal (+ Ranking vertical nos poleiros no canto em desktop / faixa compacta no mobile) */}
      <main
        className={[
          'flex-1 w-full mx-auto px-3 sm:px-4 py-4 pb-6',
          perchShakeEnabled && onShakePerch ? 'max-w-6xl' : 'max-w-4xl',
        ].join(' ')}
      >
        <div
          className={
            perchShakeEnabled && onShakePerch
              ? 'grid grid-cols-1 lg:grid-cols-[1fr_232px] gap-4 lg:gap-5 items-start'
              : 'space-y-4'
          }
        >
        <div className="space-y-4 min-w-0">
        {/* Pergunta da rodada + Banners Especiais / Desempate / Autor Secreto */}
        <TactileCard className="p-4 sm:p-5 space-y-2.5" size="md">
          {(isSuddenDeath || roundModifier !== 'normal' || currentRound?.author_name) && (
            <div className="flex flex-col items-center gap-1.5">
              {isSuddenDeath && <SuddenDeathBanner compact />}
              <RoundModifierBanner
                modifier={roundModifier}
                forbiddenWord={currentRound?.forbidden_word}
                compact
              />
              <SecretAuthorBadge authorName={currentRound?.author_name} revealed />
            </div>
          )}

          <h1 className="font-display font-extrabold text-xl sm:text-2xl text-ink leading-snug tracking-tight text-center">
            {currentRound?.question_text ?? 'Mesa de Julgamento'}
          </h1>

          {isImpostorRoundActive && (
            <div className="flex items-center justify-center">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rebel-coral-soft border border-rebel-coral/60 text-[11px] font-display font-extrabold text-rebel-coral">
                <Vote size={12} strokeWidth={2.6} />
                <span>Ave Impostora em campo · Olhe as respostas e vote no suspeito abaixo</span>
              </span>
            </div>
          )}

          <div className="px-3 py-2 bg-sand/80 border border-sepia/30 rounded-btn text-xs font-sans font-semibold text-ink-muted text-center">
            {isHost ? (
              <span>
                Toque em dois galhos para juntar respostas parecidas e solte os pássaros.
              </span>
            ) : (
              <span>O líder do bando está conferindo os galhos...</span>
            )}
          </div>
        </TactileCard>

        {/* Banner de Caos Total */}
        <AnimatePresence>
          {scorePreview.isChaos && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="flex items-center justify-center gap-2 p-3 bg-nest-soft border-2 border-ink rounded-card shadow-hard text-xs sm:text-sm font-display font-extrabold text-ink text-center"
            >
              <Wind size={18} className="text-rebel-coral shrink-0" />
              <span>
                Caos total! Ninguém concordou (+1 pássaro pra todos)
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Banner do Tribunal do Bando (quando 2+ jogadores protestam nos galhos) */}
        <AnimatePresence>
          {isHost && tribunalBranches.length > 0 && branches.length >= 2 && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-nest-soft border-2 border-amber-500 rounded-btn shadow-hard-xs text-xs font-display font-bold text-ink"
            >
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src="/art/badge-gavel.webp"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="w-5 h-5 object-contain shrink-0"
                />
                <span className="leading-snug">
                  Tribunal do Bando:{' '}
                  {tribunalBranches.length >= 2
                    ? `a galera pediu para juntar "${tribunalBranches[0].items[0].answer.raw_text}" e "${tribunalBranches[1].items[0].answer.raw_text}"!`
                    : `a galera pediu revisão em "${tribunalBranches[0].items[0].answer.raw_text}"!`}
                </span>
              </div>
              {tribunalBranches.length >= 2 ? (
                <button
                  type="button"
                  disabled={isMutatingGroup || isConfirming}
                  onClick={() =>
                    handleMergeTwoGroups(
                      tribunalBranches[1].groupId,
                      tribunalBranches[0].groupId
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-btn lobby-pill-selected border-[1.5px] font-display font-extrabold text-[11px] cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Merge size={12} />
                  <span>Juntar os 2 pedidos</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    playPop();
                    setSelectedGroupId(tribunalBranches[0].groupId);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-btn lobby-pill-selected border-[1.5px] font-display font-extrabold text-[11px] cursor-pointer shrink-0"
                >
                  <Merge size={12} />
                  <span>Selecionar galho</span>
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Banner da Rodada Especial Bando Disfarçado */}
        {isDisguisedRound && (
          <div className="flex items-center justify-center gap-2 px-3.5 py-2 bg-sand border-2 border-ink rounded-btn shadow-hard-xs text-xs sm:text-sm font-display font-extrabold text-ink text-center">
            <EyeOff size={15} className="text-sky shrink-0" strokeWidth={2.6} />
            <span>
              Bando Disfarçado! Adivinhe quem escreveu cada resposta — as máscaras caem no voo!
            </span>
          </div>
        )}

        {/* Banner de seleção ativa para fusão (Host) */}
        <AnimatePresence>
          {isHost && selectedGroupId && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-sky text-white border-2 border-ink rounded-btn shadow-hard text-xs font-display font-bold"
            >
              <div className="flex items-center gap-2">
                <Merge size={15} className="shrink-0" />
                <span>
                  Escolha outro galho para juntar com este (ou clique novamente para cancelar)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedGroupId(null)}
                className="p-1 rounded bg-white/20 hover:bg-white/30 cursor-pointer shrink-0"
                aria-label="Cancelar seleção"
              >
                <X size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {errorMsg && (
          <div className="flex items-center gap-2 p-3 bg-rebel-coral-soft border-2 border-rebel-coral rounded-btn text-xs font-sans font-semibold text-ink">
            <AlertCircle size={15} className="text-rebel-coral shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Grade de Galhos (Grupos) */}
        {branches.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {branches.map((branch, idx) => {
              const theme = getBranchTheme(branch.category);
              const isSelected = selectedGroupId === branch.groupId;
              const isMergeCandidate = Boolean(selectedGroupId && !isSelected);
              const microRotate = idx % 2 === 0 ? -0.6 : 0.5;
              const activeProtest = activeProtests[branch.groupId];
              const protestCount = protestCounts[branch.groupId] ?? 0;
              const isTribunalRequested = protestCount >= 2;
              const hasMyAnswer = branch.items.some(
                (item) => item.player.id === currentPlayer.id
              );
              const isAbsoluteMajority =
                branch.category === 'MAJORITY' &&
                scorePreview.majorityGroupIds.length === 1 &&
                branches.length === 1;
              const canProtest = hasMyAnswer && branches.length > 1 && !isAbsoluteMajority;
              const counts = branchReactionCounts[branch.groupId] ?? {
                laugh: 0,
                what: 0,
                genius: 0,
              };
              const branchStickers = floatingBranchStickers.filter(
                (s) => s.groupId === branch.groupId
              );

              return (
                <motion.div
                  key={branch.groupId}
                  layout
                  animate={
                    activeProtest
                      ? { x: [0, -6, 6, -4, 4, -2, 2, 0] }
                      : { x: 0 }
                  }
                  transition={
                    activeProtest
                      ? { duration: 0.45, ease: 'easeInOut' }
                      : { type: 'spring', stiffness: 320, damping: 28 }
                  }
                  style={{ rotate: isSelected || activeProtest ? 0 : microRotate }}
                  className="relative"
                >
                  {/* Balão de protesto estilo papelaria ("É A MESMA COISA!") */}
                  <AnimatePresence>
                    {activeProtest && (
                      <motion.div
                        key={activeProtest.id}
                        initial={{ opacity: 0, y: 10, scale: 0.78 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -10, scale: 0.85 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                        className="absolute -top-4 left-1/2 -translate-x-1/2 z-20 pointer-events-none"
                      >
                        <div className="relative flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface border-2 border-rebel-coral shadow-hard whitespace-nowrap">
                          <img
                            src="/art/badge-gavel.webp"
                            alt=""
                            draggable={false}
                            className="w-5 h-5 object-contain shrink-0"
                          />
                          <span className="font-display font-extrabold text-xs text-rebel-coral">
                            É A MESMA COISA!
                          </span>
                          <span className="font-sans text-[10px] font-bold text-ink-muted max-w-[85px] truncate">
                            ({activeProtest.playerName})
                          </span>
                          <span
                            className="absolute left-1/2 -bottom-[6px] -translate-x-1/2 w-2.5 h-2.5 bg-surface border-r-2 border-b-2 border-rebel-coral rotate-45"
                            aria-hidden="true"
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Mini adesivos flutuantes saindo do próprio galho */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-8 z-20 flex justify-end pr-4 overflow-visible">
                    <AnimatePresence>
                      {branchStickers.map((sticker) => {
                        const def =
                          BRANCH_REACTION_DEFS.find((d) => d.kind === sticker.kind) ??
                          BRANCH_REACTION_DEFS[0];
                        return (
                          <motion.div
                            key={sticker.id}
                            initial={{ opacity: 0, y: 6, x: sticker.offsetX, scale: 0.7 }}
                            animate={{
                              opacity: [0, 1, 1, 0],
                              y: -58,
                              scale: [0.7, 1.08, 0.96],
                            }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 1.15, ease: 'easeOut' }}
                            className={`absolute inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-sepia shadow-hard-xs font-display font-extrabold text-[10px] whitespace-nowrap ${def.activeBg}`}
                          >
                            <BranchReactionIcon kind={sticker.kind} size={10} />
                            <span>{def.label}</span>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>

                  <div
                    role={isHost ? 'button' : undefined}
                    tabIndex={isHost ? 0 : undefined}
                    onClick={() => handleGroupClick(branch.groupId)}
                    onKeyDown={(e) => {
                      if (isHost && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        handleGroupClick(branch.groupId);
                      }
                    }}
                    className={[
                      'h-full rounded-card border-2 shadow-hard-lg p-4 flex flex-col gap-3 transition-all touch-manipulation',
                      theme.cardBg,
                      activeProtest
                        ? 'border-rebel-coral ring-4 ring-rebel-coral/55'
                        : isTribunalRequested
                        ? 'border-amber-500 ring-2 ring-amber-400/75'
                        : isSelected
                        ? 'border-sky ring-4 ring-sky/40 scale-[1.01]'
                        : isMergeCandidate
                        ? 'border-sky border-dashed cursor-pointer hover:scale-[1.01]'
                        : 'border-ink',
                      isHost && branches.length >= 2 ? 'cursor-pointer' : '',
                    ].join(' ')}
                  >
                    {/* Cabeçalho do Galho */}
                    <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-ink/15">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-surface border-2 border-ink shadow-hard-xs flex items-center justify-center font-display font-extrabold text-[11px] text-ink shrink-0">
                          {branch.items.length}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full border border-ink shadow-hard-xs font-display font-bold text-[11px] truncate ${theme.badgeBg}`}
                        >
                          {theme.badgeText}
                        </span>
                        {isTribunalRequested && (
                          <span
                            title="Pedido de revisão da galera"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-nest text-[#262322] border border-sepia font-display font-extrabold text-[10px] shrink-0"
                          >
                            <img
                              src="/art/badge-gavel.webp"
                              alt=""
                              aria-hidden="true"
                              draggable={false}
                              className="w-3.5 h-3.5 object-contain"
                            />
                            <span>Pedido ({protestCount})</span>
                          </span>
                        )}
                      </div>

                      {isHost && branches.length >= 2 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleGroupClick(branch.groupId);
                          }}
                          disabled={isMutatingGroup || isConfirming}
                          className={[
                            'inline-flex items-center gap-1 px-2.5 py-1 rounded-btn border-2 border-ink font-display font-bold text-[11px] transition-all shrink-0 cursor-pointer touch-manipulation',
                            isSelected
                              ? 'bg-sky text-white shadow-none'
                              : isMergeCandidate
                              ? 'bg-sky text-white shadow-hard-xs'
                              : 'bg-surface text-ink shadow-hard-xs hover:bg-nest/30',
                          ].join(' ')}
                        >
                          <Merge size={12} />
                          <span>
                            {isSelected
                              ? 'Selecionado'
                              : isMergeCandidate
                              ? 'Juntar aqui'
                              : 'Juntar'}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Respostas dentro do galho */}
                    <div className="flex flex-col gap-2">
                      {branch.items.map(({ answer, player }) => {
                        const isOther = player.id !== currentPlayer.id;
                        const canThrowArmed = Boolean(armedThrowItem && isOther);
                        const quickItem: ThrowableItem = armedThrowItem ?? 'tomato';

                        return (
                          <motion.div
                            key={answer.id}
                            layout
                            className={[
                              'flex items-center gap-2.5 bg-surface rounded-btn px-3 py-2',
                              answer.is_all_in
                                ? 'border-2 border-amber-500 ring-2 ring-amber-400/55 shadow-hard-xs'
                                : 'border border-sepia/40',
                            ].join(' ')}
                          >
                            {/* Avatar do jogador: recebe data-player-seat-id e clique seguro para arremessar sem interferir no agrupamento */}
                            <div
                              data-player-seat-id={player.id}
                              onClick={
                                canThrowArmed && armedThrowItem
                                  ? (e) => {
                                      e.stopPropagation();
                                      onThrowItem(player.id, armedThrowItem);
                                    }
                                  : undefined
                              }
                              title={
                                canThrowArmed
                                  ? `Tacar em ${player.name}`
                                  : undefined
                              }
                              className={[
                                'rounded-full shrink-0 transition-transform',
                                canThrowArmed
                                  ? 'cursor-crosshair ring-2 ring-rebel-coral hover:scale-110'
                                  : '',
                              ].join(' ')}
                            >
                              <BirdAvatar
                                birdId={player.avatar_bird}
                                size="xs"
                                isHost={!isDisguisedRound && player.player_token === room.host_token}
                                isLeader={!isDisguisedRound && playerStatusBadges[player.id]?.isLeader}
                                isLastPlace={!isDisguisedRound && playerStatusBadges[player.id]?.isLastPlace}
                                hasHotStreak={!isDisguisedRound && playerStatusBadges[player.id]?.hasHotStreak}
                                streakCount={playerStatusBadges[player.id]?.streak}
                                disguised={isDisguisedRound}
                                tomatoSplattered={playerMemeVisuals[player.id]?.tomatoSplattered}
                                flowerCleansed={playerMemeVisuals[player.id]?.flowerCleansed}
                                shameAccessory={playerMemeVisuals[player.id]?.shameAccessory}
                              />
                            </div>

                            <div className="flex-1 min-w-0">
                              <p className="font-display font-bold text-lg sm:text-xl text-ink leading-tight break-words">
                                {answer.raw_text}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-sans text-[10px] font-semibold text-ink-muted truncate">
                                  {isDisguisedRound
                                    ? disguisedAliases?.[player.id] ?? 'Ave Suspeita'
                                    : player.name}
                                  {player.id === currentPlayer.id ? ' (você)' : ''}
                                </span>
                                {answer.is_all_in && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-nest text-[#262322] border border-sepia text-[9px] font-display font-extrabold leading-none">
                                    <img
                                      src="/art/badge-allin.webp"
                                      alt=""
                                      draggable={false}
                                      className="w-3 h-3 object-contain"
                                    />
                                    <span>Apostou Tudo!</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Botão rápido de tomate/item para zoar quem vai levar pássaro sem afetar o clique do galho */}
                            {isOther && (branch.birdsPenalty > 0 || armedThrowItem) && (
                              <button
                                type="button"
                                disabled={isThrowThrottled}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onThrowItem(player.id, quickItem);
                                }}
                                title={
                                  quickItem === 'paper'
                                    ? `Tacar bolinha em ${player.name}`
                                    : quickItem === 'flower'
                                    ? `Mandar florzinha para ${player.name}`
                                    : `Tacar tomate em ${player.name}`
                                }
                                className="w-7 h-7 rounded-full bg-sand hover:bg-rebel-coral-soft border border-sepia/40 hover:border-rebel-coral flex items-center justify-center shrink-0 cursor-pointer touch-manipulation transition-transform active:scale-90 disabled:opacity-50"
                              >
                                <img
                                  src={
                                    quickItem === 'paper'
                                      ? '/art/paper-ball.webp'
                                      : quickItem === 'flower'
                                      ? '/art/flower.webp'
                                      : '/art/tomato.webp'
                                  }
                                  alt=""
                                  draggable={false}
                                  className="w-5 h-5 object-contain"
                                />
                              </button>
                            )}

                            {isHost && branch.items.length >= 2 && (
                              <button
                                type="button"
                                onClick={(e) => handleSplitAnswer(e, answer.id)}
                                disabled={isMutatingGroup || isConfirming}
                                title="Separar esta resposta em outro galho"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-btn bg-sand hover:bg-rebel-coral-soft text-ink-muted hover:text-rebel-coral border border-ink/50 hover:border-ink text-[10px] font-display font-bold transition-colors shrink-0 cursor-pointer touch-manipulation"
                              >
                                <Unlink size={11} />
                                <span className="hidden sm:inline">Separar</span>
                              </button>
                            )}
                          </motion.div>
                        );
                      })}
                    </div>

                    {/* Rodapé discreto do galho: botão "Protestar!" (própria resposta) + Reagir à Resposta */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="mt-auto pt-2 border-t border-ink/15 flex flex-wrap items-center justify-between gap-2"
                    >
                      {canProtest ? (
                        <motion.button
                          type="button"
                          whileTap={isProtestThrottled ? {} : { scale: 0.94 }}
                          disabled={isProtestThrottled}
                          onClick={(e) => {
                            e.stopPropagation();
                            onProtestBranch(branch.groupId);
                          }}
                          className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full bg-surface hover:bg-rebel-coral-soft border border-rebel-coral/65 shadow-hard-xs font-display font-extrabold text-[11px] text-rebel-coral transition-all cursor-pointer touch-manipulation disabled:opacity-50"
                        >
                          <img
                            src="/art/badge-gavel.webp"
                            alt=""
                            aria-hidden="true"
                            draggable={false}
                            className="w-4 h-4 object-contain shrink-0"
                          />
                          <span>Protestar!</span>
                        </motion.button>
                      ) : (
                        <span />
                      )}

                      <div className="flex items-center gap-1 ml-auto">
                        {BRANCH_REACTION_DEFS.map((def) => {
                          const count = counts[def.kind] ?? 0;
                          return (
                            <motion.button
                              key={def.kind}
                              type="button"
                              whileTap={isBranchReactThrottled ? {} : { scale: 0.9 }}
                              disabled={isBranchReactThrottled}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSendBranchReaction(branch.groupId, def.kind);
                              }}
                              className={[
                                'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-sepia/40 font-display font-bold text-[10px] transition-all cursor-pointer touch-manipulation disabled:opacity-55',
                                count > 0
                                  ? `${def.activeBg} border-sepia shadow-hard-xs`
                                  : 'bg-surface/90 hover:bg-surface text-ink-muted hover:text-ink',
                              ].join(' ')}
                            >
                              <BranchReactionIcon kind={def.kind} size={10} />
                              <span>{def.label}</span>
                              {count > 0 && (
                                <span className="font-extrabold tabular-nums">{count}</span>
                              )}
                            </motion.button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        ) : (
          <TactileCard className="p-6 text-center space-y-2" size="md">
            <Clock size={26} className="mx-auto text-rebel-coral" />
            <p className="font-display font-extrabold text-lg text-ink">
              Ninguém respondeu nesta rodada!
            </p>
            <p className="text-xs font-sans text-ink-muted">
              Todos dormiram no ninho e receberão +2 pássaros.
            </p>
          </TactileCard>
        )}

        {/* Painel de Votação Rápida da Ave Impostora (com acusação curta opcional) */}
        {isImpostorRoundActive && activeImpostorRound && (
          <TactileCard
            className="p-4 space-y-3 border-rebel-coral bg-surface"
            size="md"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src="/art/spy-bird.webp"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="w-9 h-9 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <h2 className="font-display font-extrabold text-base text-ink leading-tight">
                    Quem é a Ave Impostora?
                  </h2>
                  <p className="font-sans text-[11px] font-semibold text-ink-muted leading-snug">
                    Mais votada = <strong className="text-rebel-coral">+1 pássaro extra</strong> · Se escapar ={' '}
                    <strong className="text-flow-green">-1 pássaro e escapa de isolado</strong>
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sand border border-ink text-[11px] font-display font-extrabold text-ink tabular-nums shrink-0">
                <Vote size={11} className="text-rebel-coral" />
                <span>
                  {impostorTotalVotes}/{activeRoundPlayers.length} votaram
                </span>
              </span>
            </div>

            {isMeImpostor && (
              <div className="px-3 py-2 rounded-btn bg-nest-soft border border-amber-500/70 text-xs font-sans font-semibold text-ink">
                <strong className="font-display font-extrabold text-rebel-coral">Psiu, só você vê isso:</strong>{' '}
                a pergunta acima não era a sua! Vote em outro jogador para disfarçar e escapar sem ser a mais votada.
              </div>
            )}

            {canIVoteImpostor ? (
              <>
                <div className="flex flex-wrap gap-2">
                  {impostorSuspectCandidates.map((suspect) => {
                    const isMyPick = myImpostorVote?.suspectId === suspect.id;
                    const voteCount = votesCountBySuspectId[suspect.id] ?? 0;
                    const displaySuspectName = isDisguisedRound
                      ? disguisedAliases?.[suspect.id] ?? 'Ave Suspeita'
                      : suspect.name;

                    return (
                      <motion.button
                        key={suspect.id}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => handleSelectImpostorSuspect(suspect.id)}
                        aria-pressed={isMyPick}
                        className={[
                          'inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full border-2 font-display font-bold text-xs transition-all cursor-pointer touch-manipulation',
                          isMyPick
                            ? 'bg-rebel-coral text-white border-ink shadow-hard-xs'
                            : 'bg-sand hover:bg-nest/25 text-ink border-sepia/50',
                        ].join(' ')}
                      >
                        <BirdAvatar
                          birdId={suspect.avatar_bird}
                          size="xs"
                          disguised={isDisguisedRound}
                        />
                        <span className="max-w-[110px] truncate">{displaySuspectName}</span>
                        {voteCount > 0 && (
                          <span
                            className={[
                              'inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold tabular-nums border',
                              isMyPick
                                ? 'bg-surface text-rebel-coral border-ink/40'
                                : 'bg-rebel-coral text-white border-ink/50',
                            ].join(' ')}
                          >
                            {voteCount}
                          </span>
                        )}
                      </motion.button>
                    );
                  })}
                </div>

                {/* Campo de acusação curta opcional */}
                <form
                  onSubmit={handleSubmitAccusation}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={accusationDraft}
                    onChange={(e) =>
                      setAccusationDraft(e.target.value.slice(0, MAX_IMPOSTOR_ACCUSATION_LENGTH))
                    }
                    maxLength={MAX_IMPOSTOR_ACCUSATION_LENGTH}
                    disabled={!myImpostorVote}
                    placeholder={
                      myImpostorVote
                        ? `Acusação curta contra ${
                            playerMap.get(myImpostorVote.suspectId)?.name ?? 'suspeito'
                          } (opcional)...`
                        : 'Toque em um suspeito acima para votar e acusar...'
                    }
                    className="flex-1 min-w-0 h-9 px-3 rounded-btn bg-paper border-2 border-sepia/50 focus:border-ink focus:outline-none text-xs font-sans font-semibold text-ink placeholder:text-ink-muted/70 disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={!myImpostorVote || accusationDraft.trim().length === 0}
                    className="inline-flex items-center gap-1 h-9 px-3 rounded-btn bg-ink text-white font-display font-bold text-xs border-2 border-ink shadow-hard-xs active:translate-y-[1px] active:shadow-none transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                  >
                    <Send size={12} />
                    <span>Acusar</span>
                  </button>
                </form>
              </>
            ) : (
              <p className="text-xs font-sans font-semibold text-ink-muted">
                Você entrou durante a rodada — aguarde a revelação da Ave Impostora!
              </p>
            )}

            {/* Feed compacto das acusações curtas enviadas */}
            {liveAccusations.length > 0 && (
              <div className="pt-1 border-t border-sepia/25 flex flex-wrap gap-1.5">
                {liveAccusations.map((acc) => (
                  <span
                    key={acc.voterId}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-btn bg-sand/90 border border-sepia/40 text-[11px] font-sans font-semibold text-ink leading-snug"
                  >
                    <strong className="font-display font-extrabold text-rebel-coral">
                      {acc.voterName} → {acc.suspectName}:
                    </strong>{' '}
                    “{acc.text}”
                  </span>
                ))}
              </div>
            )}
          </TactileCard>
        )}

        {/* Seção discreta de Timeout (se houver) */}
        {timeoutPlayers.length > 0 && (
          <div className="bg-sand/80 border-2 border-dashed border-ink/40 rounded-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-display font-bold text-xs text-ink">
                <Clock size={14} className="text-rebel-coral" />
                <span>Dormiram no Ninho (+2 pássaros)</span>
              </div>
              <span className="px-2 py-0.5 bg-rebel-coral text-white border border-ink rounded-full text-[10px] font-display font-bold">
                {timeoutPlayers.length}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {timeoutPlayers.map((p) => {
                const isOther = p.id !== currentPlayer.id;
                const throwChoice: ThrowableItem = armedThrowItem ?? 'tomato';
                const displayTimeoutName = isDisguisedRound
                  ? disguisedAliases?.[p.id] ?? 'Ave Suspeita'
                  : p.name;
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-player-seat-id={p.id}
                    disabled={!isOther || isThrowThrottled}
                    onClick={() => isOther && onThrowItem(p.id, throwChoice)}
                    title={isOther ? `Tacar em ${displayTimeoutName}` : undefined}
                    className={[
                      'inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface border-2 border-ink rounded-full shadow-hard-xs transition-transform',
                      isOther
                        ? 'cursor-crosshair hover:bg-rebel-coral-soft active:scale-95'
                        : 'cursor-default',
                    ].join(' ')}
                  >
                    <BirdAvatar birdId={p.avatar_bird} size="xs" disguised={isDisguisedRound} />
                    <span className="font-display font-bold text-xs text-ink">
                      {displayTimeoutName}
                    </span>
                    {isOther && (
                      <img
                        src={
                          throwChoice === 'paper'
                            ? '/art/paper-ball.webp'
                            : throwChoice === 'flower'
                            ? '/art/flower.webp'
                            : '/art/tomato.webp'
                        }
                        alt=""
                        draggable={false}
                        className="w-4 h-4 object-contain"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Jogadores recém-chegados (entram na próxima rodada) */}
        {lateJoinPlayers.length > 0 && (
          <div className="bg-surface border-2 border-sky rounded-card p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-display font-bold text-xs text-ink">
              <UserPlus size={14} className="text-sky" />
              <span>Entra na próxima rodada</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {lateJoinPlayers.map((p) => (
                <div
                  key={p.id}
                  data-player-seat-id={p.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-sand border border-ink rounded-full text-xs font-display font-bold text-ink"
                >
                  <BirdAvatar birdId={p.avatar_bird} size="xs" />
                  <span>{p.name}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Canto + Arremessáveis ao Vivo (sem duplicar as reações por galho) */}
        <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
          <BirdCallButton
            birdId={currentPlayer.avatar_bird}
            onCall={onSendBirdCall}
            disabled={isBirdCallThrottled}
          />
          <ThrowablePicker
            armedItem={armedThrowItem}
            onSelectItem={onSelectThrowItem}
            isThrottled={isThrowThrottled}
          />
        </div>

        {/* Faixa compacta de Poleiros no mobile/tablet (< lg) */}
        {perchShakeEnabled && onShakePerch && (
          <div className="lg:hidden">
            <PerchRankingPanel
              players={players}
              currentPlayerId={currentPlayer.id}
              hostToken={room.host_token}
              currentRoundNumber={currentRound?.round_number ?? room.current_round}
              enabled={perchShakeEnabled}
              lastTumbleRound={lastPerchTumbleRound}
              perchActivity={perchActivity}
              recentTumble={recentPerchTumble}
              recentHold={recentPerchHold}
              isThrottled={isPerchShakeThrottled}
              onShakePerch={onShakePerch}
              disguised={isDisguisedRound}
              disguisedAliases={disguisedAliases}
              playerMemeVisuals={playerMemeVisuals}
              variant="strip"
            />
          </div>
        )}
        </div>

        {/* Ranking vertical nos Poleiros no canto direito (Desktop >= lg) */}
        {perchShakeEnabled && onShakePerch && (
          <div className="hidden lg:block sticky top-16">
            <PerchRankingPanel
              players={players}
              currentPlayerId={currentPlayer.id}
              hostToken={room.host_token}
              currentRoundNumber={currentRound?.round_number ?? room.current_round}
              enabled={perchShakeEnabled}
              lastTumbleRound={lastPerchTumbleRound}
              perchActivity={perchActivity}
              recentTumble={recentPerchTumble}
              recentHold={recentPerchHold}
              isThrottled={isPerchShakeThrottled}
              onShakePerch={onShakePerch}
              disguised={isDisguisedRound}
              disguisedAliases={disguisedAliases}
              playerMemeVisuals={playerMemeVisuals}
              variant="sidebar"
            />
          </div>
        )}
        </div>
      </main>

      {/* Rodapé fixo sólido/fosco */}
      <footer className="sticky bottom-0 w-full z-30 bg-surface/95 backdrop-blur-sm border-t-2 border-ink shadow-[0_-4px_14px_-6px_rgba(58,47,42,0.14)] px-3 sm:px-4 py-3">
        <div className="max-w-4xl mx-auto space-y-1.5">
          {isImpostorRoundActive && isHost && (
            <p className="text-center text-[11px] font-display font-bold text-ink-muted">
              Votação da Ave Impostora:{' '}
              <span className="text-ink tabular-nums">
                {impostorTotalVotes}/{activeRoundPlayers.length} votos
              </span>
              {impostorTotalVotes < activeRoundPlayers.length
                ? ' (você já pode confirmar quando quiser)'
                : ' · Todos votaram!'}
            </p>
          )}
          {isHost ? (
            <TactileButton
              variant="danger"
              size="lg"
              fullWidth
              onClick={handleConfirmAndRelease}
              disabled={isConfirming || isMutatingGroup}
            >
              {isConfirming ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  Calculando revoada...
                </>
              ) : (
                <>
                  <Check size={20} strokeWidth={3} />
                  Confirmar e Soltar os Pássaros!
                </>
              )}
            </TactileButton>
          ) : (
            <motion.div
              animate={{ scale: [1, 1.015, 1] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              className="w-full py-3.5 px-5 bg-surface border-2 border-ink rounded-card shadow-hard flex items-center justify-center gap-2 text-center"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-nest border border-ink animate-pulse" />
              <span className="font-display font-bold text-sm text-ink">
                Aguardando o líder confirmar os galhos...
              </span>
            </motion.div>
          )}
        </div>
      </footer>
    </div>
  );
};
