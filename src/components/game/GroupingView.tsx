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
} from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';
import { TactileCard } from '../ui/TactileCard';
import { SoundToggle } from '../ui/SoundToggle';
import { HowToPlayButton } from '../ui/HowToPlayModal';
import { LeaveRoomButton } from '../ui/LeaveRoomButton';
import { ThemeToggle } from '../ui/ThemeToggle';
import { BirdAvatar } from '../birds/BirdAvatar';
import { ReactionBar } from './ReactionBar';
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
import type { ReactionKey, ThrowableItem } from '../../hooks/useRoomReactions';
import type { Answer, Player, Room, Round } from '../../types/game';

interface GroupingViewProps {
  room: Room;
  players: Player[];
  currentPlayer: Player;
  currentRound: Round | null;
  answers: Answer[];
  onSendReaction: (key: ReactionKey) => void;
  isReactionThrottled: boolean;
  onSendBirdCall: () => void;
  isBirdCallThrottled: boolean;
  armedThrowItem: ThrowableItem | null;
  onSelectThrowItem: (item: ThrowableItem | null) => void;
  onThrowItem: (toPlayerId: string, item: ThrowableItem) => void;
  isThrowThrottled: boolean;
  onLeaveRoom: () => Promise<void>;
  onAnswersOptimisticUpdate: React.Dispatch<React.SetStateAction<Answer[]>>;
  onRoomOptimisticUpdate: (patch: Partial<Room>) => void;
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
  onSendReaction,
  isReactionThrottled,
  onSendBirdCall,
  isBirdCallThrottled,
  armedThrowItem,
  onSelectThrowItem,
  onThrowItem,
  isThrowThrottled,
  onLeaveRoom,
  onAnswersOptimisticUpdate,
  onRoomOptimisticUpdate,
}) => {
  const isHost = room.host_token === currentPlayer.player_token;

  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [isMutatingGroup, setIsMutatingGroup] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const playerMap = useMemo(() => {
    const map = new Map<string, Player>();
    players.forEach((p) => map.set(p.id, p));
    return map;
  }, [players]);

  const scorePreview = useMemo(
    () => calculateRoundScores(players, answers),
    [players, answers]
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
      const { nextBirdsPool, applied } = await confirmGroupingAndScore(
        room,
        currentRound,
        players,
        answers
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
    switch (category) {
      case 'MAJORITY':
        return {
          cardBg: 'bg-[#DCF2E4]',
          badgeBg: 'bg-[#2E8B57] text-white',
          badgeText: 'No Bando (0)',
        };
      case 'MINORITY':
        return {
          cardBg: 'bg-[#FEF5C3]',
          badgeBg: 'bg-[#EAB308] text-ink',
          badgeText: 'Fora do Bando (+1)',
        };
      case 'CHAOS':
        return {
          cardBg: 'bg-[#FEF5C3]',
          badgeBg: 'bg-[#E05A47] text-white',
          badgeText: 'Caos Total (+1)',
        };
      case 'SOLITARY':
      default:
        return {
          cardBg: 'bg-[#FCE2DE]',
          badgeBg: 'bg-[#E05A47] text-white',
          badgeText: 'Pássaro Solitário (+2)',
        };
    }
  };

  return (
    <div className="min-h-[100dvh] bg-paper flex flex-col">
      {/* Cabeçalho fixo compacto */}
      <header className="w-full bg-surface border-b-2 border-ink shadow-hard-xs sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-sky text-white border border-ink rounded-full shadow-hard-xs text-[11px] font-display font-bold uppercase tracking-wide shrink-0">
              <Feather size={11} />
              {currentRound?.question_category ?? 'Julgamento'}
            </span>
            <span className="text-xs font-display font-bold text-ink-muted shrink-0">
              Rodada {currentRound?.round_number ?? room.current_round}
              {room.mode === 'ROUNDS' ? ` / ${room.total_rounds}` : ''}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isHost && branches.length > 0 && (
              <button
                type="button"
                onClick={handleReapplyAuto}
                disabled={isMutatingGroup || isConfirming}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-btn bg-sand hover:bg-nest/30 text-ink border-2 border-ink shadow-hard-xs active:translate-y-[2px] active:shadow-none font-display font-bold text-[11px] transition-all cursor-pointer touch-manipulation disabled:opacity-50"
              >
                <RotateCcw size={12} />
                <span className="hidden sm:inline">Reagrupar automático</span>
                <span className="sm:hidden">Auto</span>
              </button>
            )}
            <ThemeToggle />
            <HowToPlayButton />
            <SoundToggle />
            <LeaveRoomButton onConfirmLeave={onLeaveRoom} requireConfirm />
          </div>
        </div>
      </header>

      {/* Corpo principal */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-4 py-4 space-y-4 pb-28">
        {/* Pergunta da rodada + Faixa contextual */}
        <TactileCard className="p-4 sm:p-5 space-y-2.5" size="md">
          <h1 className="font-display font-extrabold text-xl sm:text-2xl text-ink leading-snug tracking-tight text-center">
            {currentRound?.question_text ?? 'Mesa de Julgamento'}
          </h1>

          <div className="px-3 py-2 bg-sand/80 border border-ink/25 rounded-btn text-xs font-sans font-semibold text-ink-muted text-center">
            {isHost ? (
              <span>
                Clique em dois galhos para juntar respostas parecidas e depois solte os pássaros.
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
              className="flex items-center justify-center gap-2 p-3 bg-[#FEF5C3] border-2 border-ink rounded-card shadow-hard text-xs sm:text-sm font-display font-extrabold text-ink text-center"
            >
              <Wind size={18} className="text-rebel-coral shrink-0" />
              <span>
                Caos Total! Ninguém concordou com ninguém (+1 pássaro de alívio para todos)
              </span>
            </motion.div>
          )}
        </AnimatePresence>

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

              return (
                <motion.div
                  key={branch.groupId}
                  layout
                  transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                  style={{ rotate: isSelected ? 0 : microRotate }}
                >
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
                      isSelected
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
                            className="flex items-center gap-2.5 bg-surface border-2 border-ink rounded-btn shadow-hard-xs px-3 py-2"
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
                                isHost={player.player_token === room.host_token}
                              />
                            </div>

                            <div className="flex-1 min-w-0">
                              <p className="font-hand text-xl sm:text-2xl text-ink leading-tight break-words">
                                {answer.raw_text}
                              </p>
                              <span className="font-sans text-[10px] font-semibold text-ink-muted block truncate">
                                {player.name}
                                {player.id === currentPlayer.id ? ' (você)' : ''}
                              </span>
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
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-player-seat-id={p.id}
                    disabled={!isOther || isThrowThrottled}
                    onClick={() => isOther && onThrowItem(p.id, throwChoice)}
                    title={isOther ? `Tacar em ${p.name}` : undefined}
                    className={[
                      'inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface border-2 border-ink rounded-full shadow-hard-xs transition-transform',
                      isOther
                        ? 'cursor-crosshair hover:bg-rebel-coral-soft active:scale-95'
                        : 'cursor-default',
                    ].join(' ')}
                  >
                    <BirdAvatar birdId={p.avatar_bird} size="xs" />
                    <span className="font-display font-bold text-xs text-ink">
                      {p.name}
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

        {/* Reações Rápidas + Canto + Arremessáveis ao Vivo */}
        <div className="pt-1">
          <ReactionBar
            onSendReaction={onSendReaction}
            isThrottled={isReactionThrottled}
            currentBirdId={currentPlayer.avatar_bird}
            onSendBirdCall={onSendBirdCall}
            isBirdCallThrottled={isBirdCallThrottled}
            armedThrowItem={armedThrowItem}
            onSelectThrowItem={onSelectThrowItem}
            isThrowThrottled={isThrowThrottled}
          />
        </div>
      </main>

      {/* Rodapé fixo e acessível */}
      <footer className="fixed bottom-0 inset-x-0 z-30 bg-paper border-t-2 border-ink px-3 sm:px-4 py-3">
        <div className="max-w-4xl mx-auto">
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
