import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  Crown,
  Feather,
  Compass,
  Flame,
  RotateCcw,
  Play,
  Trophy,
  AlertCircle,
  Loader2,
  Users,
  HeartHandshake,
  Split,
  Camera,
  Check,
  X,
  PenLine,
} from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';
import { TactileCard } from '../ui/TactileCard';
import { SoundToggle } from '../ui/SoundToggle';
import { HowToPlayButton } from '../ui/HowToPlayModal';
import { LeaveRoomButton } from '../ui/LeaveRoomButton';
import { BirdAvatar } from '../birds/BirdAvatar';
import { ReactionBar } from './ReactionBar';
import { useThemePalette } from '../../hooks/useThemePalette';
import { calculateMatchAwards, type AwardIconName } from '../../utils/awards';
import { recordFinishedMatch } from '../../utils/playerStats';
import { generatePodiumImageBlob } from '../../utils/podiumCard';
import { playPop, playVictoryFanfare } from '../../utils/sound';
import {
  fetchMatchHistory,
  returnToLobby,
  startGame,
} from '../../services/gameActions';
import {
  MAX_PODIUM_STAMP_TEXT_LENGTH,
  MAX_STAMPS_PER_PLAYER,
  PODIUM_STAMPS,
  type PodiumStampId,
  type PodiumStampPayload,
  type ReactionKey,
  type ThrowableItem,
} from '../../hooks/useRoomReactions';
import type { MatchPearl } from '../../utils/chaosEngine';
import type { Answer, Player, Room, Round } from '../../types/game';

interface FinishedViewProps {
  room: Room;
  players: Player[];
  currentPlayer: Player;
  onSendReaction: (key: ReactionKey) => void;
  isReactionThrottled: boolean;
  onSendBirdCall: () => void;
  isBirdCallThrottled: boolean;
  armedThrowItem: ThrowableItem | null;
  onSelectThrowItem: (item: ThrowableItem | null) => void;
  onThrowItem: (toPlayerId: string, item: ThrowableItem) => void;
  isThrowThrottled: boolean;
  podiumStamps?: PodiumStampPayload[];
  onAddPodiumStamp?: (
    stampId: PodiumStampId,
    xPercent: number,
    yPercent: number,
    text?: string
  ) => void;
  matchPearl?: MatchPearl | null;
  onLeaveRoom: () => Promise<void>;
  onRoomOptimisticUpdate: (patch: Partial<Room>) => void;
  onPlayersOptimisticUpdate: React.Dispatch<React.SetStateAction<Player[]>>;
}

const CONFETTI_COLORS = ['#2E8B57', '#EAB308', '#E05A47', '#4A8FE7'];

const STAMP_SRC_MAP = new Map(PODIUM_STAMPS.map((s) => [s.id, s.src]));

function AwardIcon({ name, color }: { name: AwardIconName; color: string }) {
  switch (name) {
    case 'Crown':
      return <Crown size={18} style={{ color }} strokeWidth={2.5} />;
    case 'Feather':
      return <Feather size={18} style={{ color }} strokeWidth={2.5} />;
    case 'Compass':
      return <Compass size={18} style={{ color }} strokeWidth={2.5} />;
    case 'Flame':
    default:
      return <Flame size={18} style={{ color }} strokeWidth={2.5} />;
  }
}

export const FinishedView: React.FC<FinishedViewProps> = ({
  room,
  players,
  currentPlayer,
  onSendReaction,
  isReactionThrottled,
  onSendBirdCall,
  isBirdCallThrottled,
  armedThrowItem,
  onSelectThrowItem,
  onThrowItem,
  isThrowThrottled,
  podiumStamps = [],
  onAddPodiumStamp,
  matchPearl = null,
  onLeaveRoom,
  onRoomOptimisticUpdate,
  onPlayersOptimisticUpdate,
}) => {
  const isHost = room.host_token === currentPlayer.player_token;
  const { theme } = useThemePalette();
  const podiumAreaRef = useRef<HTMLDivElement>(null);

  const [historyRounds, setHistoryRounds] = useState<Round[]>([]);
  const [historyAnswers, setHistoryAnswers] = useState<Answer[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [armedStamp, setArmedStamp] = useState<PodiumStampId | null>(null);
  const [customStampText, setCustomStampText] = useState('');

  const myStampsUsed = useMemo(
    () => podiumStamps.filter((s) => s.authorId === currentPlayer.id).length,
    [podiumStamps, currentPlayer.id]
  );
  const stampsRemaining = Math.max(0, MAX_STAMPS_PER_PLAYER - myStampsUsed);
  const isTextStampReady =
    armedStamp === 'text' && customStampText.trim().length > 0;
  const isStampPlacementReady = Boolean(
    armedStamp && (armedStamp !== 'text' || isTextStampReady)
  );

  // Desarma carimbo automaticamente se o jogador esgotar seus 3 carimbos ou armar um arremessável
  useEffect(() => {
    if (stampsRemaining <= 0 || armedThrowItem) {
      setArmedStamp(null);
    }
  }, [stampsRemaining, armedThrowItem]);

  const handlePodiumAreaClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isStampPlacementReady || !armedStamp || !onAddPodiumStamp || stampsRemaining <= 0) return;
    const rect = podiumAreaRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;

    const xPercent = ((e.clientX - rect.left) / rect.width) * 100;
    const yPercent = ((e.clientY - rect.top) / rect.height) * 100;
    const textPayload = armedStamp === 'text' ? customStampText.trim() : undefined;
    playPop();
    onAddPodiumStamp(armedStamp, xPercent, yPercent, textPayload);
    if (armedStamp === 'text') {
      setCustomStampText('');
    }
    if (stampsRemaining - 1 <= 0) {
      setArmedStamp(null);
    }
  };

  const [isRematchLoading, setIsRematchLoading] = useState(false);
  const [isLobbyLoading, setIsLobbyLoading] = useState(false);
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);
  const [photoSavedFeedback, setPhotoSavedFeedback] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Carrega histórico completo da partida para os 4 prêmios
  useEffect(() => {
    let active = true;
    setLoadingHistory(true);
    fetchMatchHistory(room.id)
      .then(({ rounds, answers }) => {
        if (!active) return;
        setHistoryRounds(rounds);
        setHistoryAnswers(answers);
      })
      .catch((err) => {
        console.error('Erro ao carregar histórico da partida:', err);
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });

    return () => {
      active = false;
    };
  }, [room.id]);

  // Confete com a paleta do DESIGN.md + fanfarra ao abrir o Pódio Final
  useEffect(() => {
    playVictoryFanfare();

    try {
      confetti({
        particleCount: 70,
        spread: 75,
        origin: { y: 0.6 },
        colors: CONFETTI_COLORS,
      });

      const secondWave = window.setTimeout(() => {
        confetti({
          particleCount: 45,
          angle: 60,
          spread: 55,
          origin: { x: 0.1, y: 0.65 },
          colors: CONFETTI_COLORS,
        });
        confetti({
          particleCount: 45,
          angle: 120,
          spread: 55,
          origin: { x: 0.9, y: 0.65 },
          colors: CONFETTI_COLORS,
        });
      }, 380);

      return () => window.clearTimeout(secondWave);
    } catch {
      // fallback seguro em ambientes sem canvas
    }
  }, []);

  const result = useMemo(
    () => calculateMatchAwards(players, historyRounds, historyAnswers),
    [players, historyRounds, historyAnswers]
  );

  // Registra partida concluída no Diário de Voo local (idempotente)
  useEffect(() => {
    if (loadingHistory || result.ranking.length === 0) return;
    const myEntry = result.ranking.find((r) => r.player.id === currentPlayer.id);
    if (!myEntry) return;

    const minBirds = result.ranking[0].player.birds_count;
    const won = myEntry.player.birds_count === minBirds;

    recordFinishedMatch({
      roomId: room.id,
      roomCode: room.code,
      currentPlayer: myEntry.player,
      rank: myEntry.rank,
      won,
      totalPlayers: players.length,
      historyRounds,
      historyAnswers,
    });
  }, [
    loadingHistory,
    result.ranking,
    currentPlayer.id,
    room.id,
    room.code,
    players.length,
    historyRounds,
    historyAnswers,
  ]);

  const top1 = result.ranking[0];
  const firstPlaceIds = new Set(
    result.hasFirstPlaceTie
      ? result.firstPlaceWinners.map((w) => w.id)
      : top1
      ? [top1.player.id]
      : []
  );
  const lowerRanks = result.ranking.filter((r) => !firstPlaceIds.has(r.player.id));
  const top2 = lowerRanks[0];
  const top3 = lowerRanks[1];

  const handlePlayAgain = async () => {
    if (!isHost || isRematchLoading || isLobbyLoading) return;
    setIsRematchLoading(true);
    setErrorMsg(null);
    try {
      const { room: updatedRoom } = await startGame(room, players);
      onPlayersOptimisticUpdate((prev) =>
        prev.map((p) => ({ ...p, birds_count: 0, all_in_used: false }))
      );
      onRoomOptimisticUpdate(updatedRoom);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao iniciar revanche.');
      setIsRematchLoading(false);
    }
  };

  const handleBackToLobby = async () => {
    if (!isHost || isLobbyLoading || isRematchLoading) return;
    setIsLobbyLoading(true);
    setErrorMsg(null);
    try {
      await returnToLobby(room.id);
      onRoomOptimisticUpdate({ status: 'LOBBY', current_round: 0 });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao voltar para o Lobby.');
      setIsLobbyLoading(false);
    }
  };

  const triggerDownload = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'voe-junto-podio.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleSavePodiumPhoto = async () => {
    if (isSavingPhoto) return;
    setIsSavingPhoto(true);
    setErrorMsg(null);

    try {
      const blob = await generatePodiumImageBlob({
        players,
        awards: result,
        roomCode: room.code,
        totalRounds: historyRounds.length || room.current_round,
        theme,
        stamps: podiumStamps,
      });

      const file = new File([blob], 'voe-junto-podio.png', { type: 'image/png' });
      const isCoarsePointer =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;
      const canNativeShare =
        isCoarsePointer &&
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] });

      if (canNativeShare) {
        try {
          await navigator.share({
            files: [file],
            title: 'Voe Junto | Pódio Final',
            text: `Pódio da sala ${room.code} no Voe Junto!`,
          });
          playPop();
          setPhotoSavedFeedback(true);
          window.setTimeout(() => setPhotoSavedFeedback(false), 2600);
          return;
        } catch {
          // Se o usuário cancelar ou o compartilhamento nativo falhar, faz download automático
        }
      }

      triggerDownload(blob);
      playPop();
      setPhotoSavedFeedback(true);
      window.setTimeout(() => setPhotoSavedFeedback(false), 2600);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível gerar a foto do pódio.'
      );
    } finally {
      setIsSavingPhoto(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-paper flex flex-col overflow-x-clip">
      {/* Cabeçalho */}
      <header className="w-full bg-surface border-b-2 border-ink shadow-hard-xs sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 bg-nest text-ink border-2 border-ink rounded-full shadow-hard-xs font-display font-extrabold text-xs shrink-0">
              <Trophy size={13} />
              <span>
                Pódio<span className="hidden sm:inline"> Final</span>
              </span>
            </span>
            <span className="px-2 sm:px-2.5 py-1 bg-sand border-2 border-ink rounded-full font-display font-bold text-xs tracking-wider text-ink shrink-0">
              {room.code}
            </span>
          </div>
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 ml-auto">
            <HowToPlayButton />
            <SoundToggle />
            <LeaveRoomButton onConfirmLeave={onLeaveRoom} requireConfirm={false} />
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-4 py-5 space-y-5 pb-6">
        {/* Banner de Título */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center space-y-2"
        >
          {result.hasFirstPlaceTie && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-nest border-2 border-ink rounded-full shadow-hard-xs text-xs font-display font-extrabold text-ink">
              <Trophy size={13} />
              <span>
                Empate no Topo! ({result.firstPlaceWinners.map((w) => w.name).join(' & ')})
              </span>
            </div>
          )}

          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-ink tracking-tight leading-none">
            Fim de Voo!
          </h1>
          <p className="text-xs sm:text-sm font-sans text-ink-muted">
            Vence quem terminou com menos pássaros.
          </p>
        </motion.div>

        {/* Pódio Visual Carimbável (sem duplicar campeões empatados no 1º lugar) */}
        {result.ranking.length >= 2 && (
          <div
            ref={podiumAreaRef}
            onClick={handlePodiumAreaClick}
            className={[
              'relative max-w-lg mx-auto rounded-card transition-all',
              isStampPlacementReady
                ? 'cursor-crosshair p-2.5 border-2 border-dashed border-amber-500/80 bg-surface/40'
                : 'p-1',
            ].join(' ')}
          >
            <div
              className={[
                'grid items-end gap-2 sm:gap-4 pt-4',
                top3
                  ? 'grid-cols-3'
                  : top2
                  ? 'grid-cols-2 max-w-sm mx-auto'
                  : 'grid-cols-1 max-w-[260px] mx-auto',
              ].join(' ')}
            >
            {/* 2º Lugar (à esquerda no Top 3) */}
            {top3 && top2 && (
              <motion.div
                data-player-seat-id={top2.player.id}
                onClick={() => {
                  if (armedThrowItem && top2.player.id !== currentPlayer.id) {
                    onThrowItem(top2.player.id, armedThrowItem);
                  }
                }}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className={[
                  'flex flex-col items-center gap-1.5 min-w-0 rounded-card',
                  armedThrowItem && top2.player.id !== currentPlayer.id
                    ? 'cursor-crosshair hover:scale-[1.03] transition-transform'
                    : '',
                ].join(' ')}
              >
                <BirdAvatar
                  birdId={top2.player.avatar_bird}
                  size="md"
                  birdCount={top2.player.birds_count}
                />
                <span className="font-display font-bold text-xs sm:text-sm text-ink truncate max-w-full">
                  {top2.player.name}
                </span>
                <div className="w-full h-24 bg-surface border-2 border-ink rounded-t-card shadow-hard flex flex-col items-center justify-center p-2">
                  <span className="font-display font-extrabold text-xl text-ink">
                    {top2.rank}º
                  </span>
                  <span className="text-[10px] font-sans font-bold text-ink-muted">
                    {top2.player.birds_count} páss.
                  </span>
                </div>
              </motion.div>
            )}

            {/* 1º Lugar (Centro — mais alto, com coroa e todos os empatados lado a lado) */}
            {top1 && (
              <motion.div
                data-player-seat-id={result.hasFirstPlaceTie ? undefined : top1.player.id}
                onClick={() => {
                  if (!result.hasFirstPlaceTie && armedThrowItem && top1.player.id !== currentPlayer.id) {
                    onThrowItem(top1.player.id, armedThrowItem);
                  }
                }}
                initial={{ opacity: 0, y: 24, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.05, type: 'spring', stiffness: 240, damping: 20 }}
                className={[
                  'flex flex-col items-center gap-1.5 min-w-0 rounded-card',
                  !result.hasFirstPlaceTie && armedThrowItem && top1.player.id !== currentPlayer.id
                    ? 'cursor-crosshair hover:scale-[1.03] transition-transform'
                    : '',
                ].join(' ')}
              >
                <img
                  src="/art/badge-crown.webp"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="w-10 h-10 object-contain -mb-2 -rotate-6 drop-shadow-[0_3px_4px_rgba(90,74,66,0.22)]"
                />
                {result.hasFirstPlaceTie ? (
                  <div className="flex items-center justify-center -space-x-3">
                    {result.firstPlaceWinners.slice(0, 3).map((winner) => {
                      const canThrowWinner = Boolean(
                        armedThrowItem && winner.id !== currentPlayer.id
                      );
                      return (
                        <div
                          key={winner.id}
                          data-player-seat-id={winner.id}
                          onClick={(e) => {
                            if (canThrowWinner && armedThrowItem) {
                              e.stopPropagation();
                              onThrowItem(winner.id, armedThrowItem);
                            }
                          }}
                          className={[
                            'rounded-full transition-transform',
                            canThrowWinner ? 'cursor-crosshair hover:scale-110 z-10' : '',
                          ].join(' ')}
                        >
                          <BirdAvatar birdId={winner.avatar_bird} size="md" />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <BirdAvatar
                    birdId={top1.player.avatar_bird}
                    size="lg"
                    birdCount={top1.player.birds_count}
                  />
                )}
                <span className="font-display font-extrabold text-sm sm:text-base text-ink truncate max-w-full text-center">
                  {result.hasFirstPlaceTie
                    ? result.firstPlaceWinners.map((w) => w.name).join(' & ')
                    : top1.player.name}
                </span>
                <div className="w-full h-32 bg-nest border-2 border-ink rounded-t-card shadow-hard-lg flex flex-col items-center justify-center p-2">
                  <span className="font-display font-extrabold text-2xl sm:text-3xl text-ink leading-none">
                    1º
                  </span>
                  <span className="text-[10px] font-display font-extrabold uppercase tracking-wider text-ink/80 mt-1">
                    {result.hasFirstPlaceTie ? 'Campeões' : 'Líder'}
                  </span>
                  <span className="text-[11px] font-sans font-bold text-ink mt-0.5">
                    {top1.player.birds_count}{' '}
                    {top1.player.birds_count === 1 ? 'pássaro' : 'pássaros'}
                  </span>
                </div>
              </motion.div>
            )}

            {/* 2º Lugar (ou 3º após empate no topo) quando só há 2 degraus */}
            {!top3 && top2 && (
              <motion.div
                data-player-seat-id={top2.player.id}
                onClick={() => {
                  if (armedThrowItem && top2.player.id !== currentPlayer.id) {
                    onThrowItem(top2.player.id, armedThrowItem);
                  }
                }}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className={[
                  'flex flex-col items-center gap-1.5 min-w-0 rounded-card',
                  armedThrowItem && top2.player.id !== currentPlayer.id
                    ? 'cursor-crosshair hover:scale-[1.03] transition-transform'
                    : '',
                ].join(' ')}
              >
                <BirdAvatar
                  birdId={top2.player.avatar_bird}
                  size="md"
                  birdCount={top2.player.birds_count}
                />
                <span className="font-display font-bold text-xs sm:text-sm text-ink truncate max-w-full">
                  {top2.player.name}
                </span>
                <div className="w-full h-24 bg-surface border-2 border-ink rounded-t-card shadow-hard flex flex-col items-center justify-center p-2">
                  <span className="font-display font-extrabold text-xl text-ink">
                    {top2.rank}º
                  </span>
                  <span className="text-[10px] font-sans font-bold text-ink-muted">
                    {top2.player.birds_count} páss.
                  </span>
                </div>
              </motion.div>
            )}

            {/* 3º Lugar (à direita no Top 3) */}
            {top3 && (
              <motion.div
                data-player-seat-id={top3.player.id}
                onClick={() => {
                  if (armedThrowItem && top3.player.id !== currentPlayer.id) {
                    onThrowItem(top3.player.id, armedThrowItem);
                  }
                }}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.22 }}
                className={[
                  'flex flex-col items-center gap-1.5 min-w-0 rounded-card',
                  armedThrowItem && top3.player.id !== currentPlayer.id
                    ? 'cursor-crosshair hover:scale-[1.03] transition-transform'
                    : '',
                ].join(' ')}
              >
                <BirdAvatar
                  birdId={top3.player.avatar_bird}
                  size="md"
                  birdCount={top3.player.birds_count}
                />
                <span className="font-display font-bold text-xs sm:text-sm text-ink truncate max-w-full">
                  {top3.player.name}
                </span>
                <div className="w-full h-16 bg-sand border-2 border-ink rounded-t-card shadow-hard flex flex-col items-center justify-center p-2">
                  <span className="font-display font-extrabold text-lg text-ink">
                    {top3.rank}º
                  </span>
                  <span className="text-[10px] font-sans font-bold text-ink-muted">
                    {top3.player.birds_count} páss.
                  </span>
                </div>
              </motion.div>
            )}
            </div>

            {/* Camada de carimbos artesanais (figurinhas e palavras manuscritas) aplicados pela turma */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-card z-20">
              <AnimatePresence>
                {podiumStamps.map((stamp) => {
                  const isText = stamp.stampId === 'text';
                  const src = isText
                    ? undefined
                    : STAMP_SRC_MAP.get(stamp.stampId as Exclude<PodiumStampId, 'text'>);
                  if (!isText && !src) return null;
                  if (isText && !stamp.text?.trim()) return null;

                  return (
                    <motion.div
                      key={stamp.id}
                      initial={{ scale: 2.1, opacity: 0, rotate: stamp.rotation - 14 }}
                      animate={{ scale: 1, opacity: 0.96, rotate: stamp.rotation }}
                      exit={{ opacity: 0, scale: 0.6 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 18 }}
                      style={{
                        left: `${stamp.xPercent}%`,
                        top: `${stamp.yPercent}%`,
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                    >
                      {isText ? (
                        <span className="px-2.5 py-0.5 rounded-lg bg-nest-soft border-[1.5px] border-sepia shadow-hard-xs font-display text-sm sm:text-base font-extrabold text-ink leading-tight whitespace-nowrap">
                          {stamp.text}
                        </span>
                      ) : (
                        <img
                          src={src}
                          alt=""
                          draggable={false}
                          className="w-11 h-11 sm:w-12 sm:h-12 object-contain drop-shadow-[0_3px_5px_rgba(58,47,42,0.24)]"
                        />
                      )}
                      {stamp.authorName && (
                        <span
                          className={[
                            'px-1.5 py-0 rounded-full bg-surface/95 border border-sepia/60 font-sans font-bold text-[10px] leading-tight text-ink whitespace-nowrap shadow-hard-xs',
                            isText ? '-mt-1' : '-mt-1.5',
                          ].join(' ')}
                        >
                          {stamp.authorName}
                        </span>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* Estojo artesanal de Carimbos (Figurinhas + Palavra) + Botão Salvar Foto do Pódio */}
        <div className="flex flex-col items-center gap-2.5">
          {onAddPodiumStamp && (
            <div className="flex flex-col items-center gap-2 max-w-full">
              <div className="inline-flex flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-surface/95 border-[1.5px] border-sepia/45 shadow-hard-xs">
                <span className="font-display font-bold text-[11px] text-ink-muted whitespace-nowrap">
                  Carimbar foto:
                </span>

                <div className="flex items-center gap-1">
                  {PODIUM_STAMPS.map((item) => {
                    const isArmed = armedStamp === item.id;
                    return (
                      <motion.button
                        key={item.id}
                        type="button"
                        whileTap={{ scale: 0.88 }}
                        disabled={stampsRemaining <= 0}
                        onClick={() => {
                          playPop();
                          if (isArmed) {
                            setArmedStamp(null);
                          } else {
                            onSelectThrowItem(null);
                            setArmedStamp(item.id);
                          }
                        }}
                        title={
                          stampsRemaining <= 0
                            ? 'Você já usou seus 3 carimbos'
                            : isArmed
                            ? `Soltar ${item.label}`
                            : `Carimbar com ${item.label}`
                        }
                        aria-pressed={isArmed}
                        className={[
                          'inline-flex items-center justify-center w-8 h-8 p-1 rounded-full border-[1.5px] transition-all cursor-pointer touch-manipulation disabled:opacity-40 disabled:cursor-not-allowed',
                          isArmed
                            ? 'lobby-pill-selected scale-110'
                            : 'bg-sand/70 border-sepia/30 hover:border-sepia hover:bg-surface',
                        ].join(' ')}
                      >
                        <img
                          src={item.src}
                          alt={item.label}
                          draggable={false}
                          className="w-full h-full object-contain"
                        />
                      </motion.button>
                    );
                  })}

                  {/* Botão para escrever uma palavra manuscrita no pódio */}
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    disabled={stampsRemaining <= 0}
                    onClick={() => {
                      playPop();
                      if (armedStamp === 'text') {
                        setArmedStamp(null);
                      } else {
                        onSelectThrowItem(null);
                        setArmedStamp('text');
                      }
                    }}
                    title={
                      stampsRemaining <= 0
                        ? 'Você já usou seus 3 carimbos'
                        : armedStamp === 'text'
                        ? 'Fechar carimbo de palavra'
                        : 'Escrever uma palavra no pódio'
                    }
                    aria-pressed={armedStamp === 'text'}
                    className={[
                      'inline-flex items-center gap-1 h-8 px-2.5 rounded-full border-[1.5px] font-display font-extrabold text-[11px] transition-all cursor-pointer touch-manipulation disabled:opacity-40 disabled:cursor-not-allowed',
                      armedStamp === 'text'
                        ? 'lobby-pill-selected scale-105'
                        : 'bg-sand/70 border-sepia/30 text-ink hover:border-sepia hover:bg-surface',
                    ].join(' ')}
                  >
                    <PenLine size={12} strokeWidth={2.5} />
                    <span>Palavra</span>
                  </motion.button>
                </div>

                {armedStamp ? (
                  <span className="inline-flex items-center gap-1 pl-1 text-[11px] font-display font-extrabold text-amber-600 whitespace-nowrap">
                    <span>
                      {armedStamp === 'text' && !isTextStampReady
                        ? 'Escreva abaixo'
                        : 'Toque no pódio!'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setArmedStamp(null)}
                      aria-label="Cancelar carimbo"
                      className="w-4 h-4 rounded-full bg-sand hover:bg-rebel-coral-soft flex items-center justify-center text-ink transition-colors cursor-pointer"
                    >
                      <X size={10} strokeWidth={3} />
                    </button>
                  </span>
                ) : (
                  <span className="text-[10px] font-display font-bold text-ink-muted tabular-nums whitespace-nowrap">
                    {stampsRemaining > 0
                      ? `${stampsRemaining}/${MAX_STAMPS_PER_PLAYER}`
                      : 'Carimbado!'}
                  </span>
                )}
              </div>

              {/* Campo compacto de palavra manuscrita quando "Palavra" está selecionado */}
              <AnimatePresence>
                {armedStamp === 'text' && stampsRemaining > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={{ duration: 0.16 }}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface border-[1.5px] border-sepia shadow-hard-xs"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={customStampText}
                      maxLength={MAX_PODIUM_STAMP_TEXT_LENGTH}
                      onChange={(e) => setCustomStampText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.currentTarget.blur();
                        }
                      }}
                      placeholder="Ex.: LENDÁRIO, GG, ROUBADO..."
                      aria-label="Palavra para carimbar no pódio"
                      className="w-48 sm:w-56 bg-transparent font-sans font-bold text-sm text-ink outline-none placeholder:font-sans placeholder:text-xs placeholder:text-ink-muted/75"
                    />
                    <span className="text-[10px] font-sans text-ink-muted tabular-nums shrink-0">
                      {customStampText.trim().length}/{MAX_PODIUM_STAMP_TEXT_LENGTH}
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <TactileButton
            variant={photoSavedFeedback ? 'success' : 'primary'}
            size="md"
            onClick={handleSavePodiumPhoto}
            disabled={isSavingPhoto || loadingHistory}
            className="px-5 py-2.5 text-sm"
          >
            {isSavingPhoto ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Gerando foto do pódio...</span>
              </>
            ) : photoSavedFeedback ? (
              <>
                <Check size={16} strokeWidth={3} />
                <span>Foto salva!</span>
              </>
            ) : (
              <>
                <Camera size={16} />
                <span>
                  Salvar Foto do Pódio
                  {podiumStamps.length > 0 ? ` (${podiumStamps.length} carimbos)` : ''}
                </span>
              </>
            )}
          </TactileButton>

          {/* Destaque "Pérola da Partida" (resposta que mais recebeu "Quê?!") */}
          {matchPearl && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: 0.15, type: 'spring', stiffness: 280, damping: 22 }}
              className="w-full max-w-md mx-auto bg-rebel-coral-soft/85 border-2 border-rebel-coral rounded-card shadow-hard p-3.5 text-center space-y-1.5"
            >
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface border border-rebel-coral/60 text-[10px] font-display font-extrabold text-rebel-coral uppercase tracking-wide">
                <span>Pérola da Partida · {matchPearl.whatCount}× “Quê?!”</span>
              </div>
              <p className="font-display font-extrabold text-xl sm:text-2xl text-ink leading-tight break-words">
                “{matchPearl.answerText}”
              </p>
              <div className="flex items-center justify-center gap-1.5 text-xs font-sans font-semibold text-ink-muted">
                <BirdAvatar birdId={matchPearl.playerBird} size="xs" />
                <span>
                  por <strong className="text-ink font-display">{matchPearl.playerName}</strong> (Rodada {matchPearl.roundNumber})
                </span>
              </div>
              {matchPearl.questionText && (
                <p className="text-[11px] font-sans text-ink-muted/90 leading-snug">
                  Na pergunta: “{matchPearl.questionText}”
                </p>
              )}
            </motion.div>
          )}
        </div>

        {/* Grade dos 4 Prêmios Divertidos (2x2 desktop, 1x4 mobile) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-extrabold text-lg text-ink flex items-center gap-2">
              <img
                src="/art/icon-special.webp"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="w-6 h-6 object-contain shrink-0"
              />
              <span>Prêmios do Bando</span>
            </h2>
            {loadingHistory && (
              <span className="inline-flex items-center gap-1 text-xs font-sans text-ink-muted">
                <Loader2 size={12} className="animate-spin" />
                Calculando...
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {result.awards.map((award, idx) => (
              <motion.div
                key={award.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 + idx * 0.06 }}
              >
                <TactileCard className="p-4 h-full flex flex-col justify-between gap-3" size="sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <AwardIcon name={award.iconName} color={award.accentColor} />
                        <h3 className="font-display font-extrabold text-base text-ink">
                          {award.title}
                        </h3>
                      </div>
                      <p className="text-[11px] font-sans text-ink-muted mt-0.5">
                        {award.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-ink/15">
                    {award.winners.length > 0 ? (
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex -space-x-2 shrink-0">
                          {award.winners.slice(0, 3).map((w) => (
                            <BirdAvatar key={w.id} birdId={w.avatar_bird} size="xs" />
                          ))}
                        </div>
                        <span className="font-display font-bold text-xs text-ink truncate">
                          {award.winners.map((w) => w.name).join(', ')}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs font-sans text-ink-muted">
                        Sem vencedor
                      </span>
                    )}

                    <span
                      style={{
                        borderColor: 'var(--ink-border)',
                        backgroundColor: `${award.accentColor}26`,
                      }}
                      className="px-2 py-0.5 rounded-full border font-display font-bold text-[10px] text-ink shrink-0"
                    >
                      {award.statLabel}
                    </span>
                  </div>
                </TactileCard>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Conexões do Bando (Almas Gêmeas + Polos Opostos) */}
        {(result.pairAwards.soulmates || result.pairAwards.opposites) && (
          <section className="space-y-2.5">
            <h2 className="font-display font-extrabold text-lg text-ink flex items-center gap-2">
              <HeartHandshake size={18} className="text-flow-green" />
              <span>Conexões do Bando</span>
            </h2>

            <div
              className={[
                'grid gap-3',
                result.pairAwards.soulmates && result.pairAwards.opposites
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1 max-w-md',
              ].join(' ')}
            >
              {[result.pairAwards.soulmates, result.pairAwards.opposites]
                .filter((p): p is NonNullable<typeof p> => p !== null)
                .map((pair, idx) => {
                  const isSoulmates = pair.id === 'soulmates';
                  const [pA, pB] = pair.players;
                  return (
                    <motion.div
                      key={pair.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.18 + idx * 0.08 }}
                    >
                      <TactileCard className="p-4 h-full flex flex-col justify-between gap-3" size="sm">
                        <div className="flex items-start justify-between gap-2">
                          <div>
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
                              <h3 className="font-display font-extrabold text-base text-ink">
                                {pair.title}
                              </h3>
                            </div>
                            <p className="text-[11px] font-sans text-ink-muted mt-0.5">
                              {pair.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 pt-2 border-t border-ink/15">
                          <div className="flex items-center -space-x-2 shrink-0">
                            <BirdAvatar birdId={pA.avatar_bird} size="sm" />
                            <BirdAvatar birdId={pB.avatar_bird} size="sm" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display font-extrabold text-sm text-ink truncate">
                              {pA.name} &amp; {pB.name}
                            </div>
                            <div
                              className="text-xs font-sans font-semibold leading-snug"
                              style={{ color: pair.accentColor }}
                            >
                              {pair.statLabel}
                            </div>
                          </div>
                        </div>
                      </TactileCard>
                    </motion.div>
                  );
                })}
            </div>
          </section>
        )}

        {/* Barra de Reações + Canto + Arremessáveis ao Vivo */}
        <div className="py-1">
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

        {/* Classificação Completa */}
        <TactileCard className="p-4 sm:p-5 space-y-3" size="md">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-extrabold text-lg text-ink flex items-center gap-2">
              <Users size={18} />
              <span>Classificação Completa</span>
            </h2>
            <span className="text-xs font-sans font-semibold text-ink-muted">
              {historyRounds.length > 0
                ? `${historyRounds.length} ${historyRounds.length === 1 ? 'rodada' : 'rodadas'}`
                : `${players.length} jogadores`}
            </span>
          </div>

          <div className="space-y-2">
            {result.ranking.map((entry) => {
              const isChamp = entry.player.birds_count === top1?.player.birds_count;
              const isOther = entry.player.id !== currentPlayer.id;
              const canThrow = Boolean(armedThrowItem && isOther);
              return (
                <div
                  key={entry.player.id}
                  data-player-seat-id={entry.player.id}
                  onClick={() => {
                    if (canThrow && armedThrowItem) {
                      onThrowItem(entry.player.id, armedThrowItem);
                    }
                  }}
                  role={canThrow ? 'button' : undefined}
                  tabIndex={canThrow ? 0 : undefined}
                  className={[
                    'flex items-center gap-2.5 px-3 py-2 rounded-btn transition-all',
                    isChamp
                      ? 'bg-nest-soft border-2 border-ink shadow-hard-xs'
                      : 'bg-surface border border-sepia/45',
                    canThrow
                      ? 'cursor-crosshair ring-2 ring-rebel-coral/80 hover:scale-[1.01]'
                      : '',
                  ].join(' ')}
                >
                  <span className="w-6 text-center font-display font-extrabold text-sm text-ink shrink-0">
                    {entry.rank}º
                  </span>
                  <BirdAvatar
                    birdId={entry.player.avatar_bird}
                    size="xs"
                    isHost={entry.player.player_token === room.host_token}
                  />
                  <div className="flex-1 min-w-0">
                    <span className="font-display font-bold text-sm text-ink block truncate">
                      {entry.player.name}
                      {entry.player.id === currentPlayer.id ? ' (você)' : ''}
                    </span>
                    <span className="text-[10px] font-sans font-semibold text-flow-green">
                      {entry.majorityRounds}{' '}
                      {entry.majorityRounds === 1 ? 'rodada no bando' : 'rodadas no bando'}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-display font-extrabold text-base text-ink tabular-nums">
                      {entry.player.birds_count}
                    </span>
                    <span className="text-[10px] font-sans text-ink-muted ml-1">
                      {entry.player.birds_count === 1 ? 'pássaro' : 'pássaros'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </TactileCard>

        {errorMsg && (
          <div className="flex items-center gap-2 p-3 bg-rebel-coral-soft border-2 border-rebel-coral rounded-btn text-xs font-sans font-semibold text-ink">
            <AlertCircle size={15} className="text-rebel-coral shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </main>

      {/* Rodapé de Ações */}
      <footer className="sticky bottom-0 w-full z-30 bg-surface/95 backdrop-blur-sm border-t-2 border-ink shadow-[0_-4px_14px_-6px_rgba(58,47,42,0.14)] px-3 sm:px-4 py-3">
        <div className="max-w-3xl mx-auto">
          {isHost ? (
            <div className="flex flex-col sm:flex-row gap-2">
              <TactileButton
                variant="success"
                size="lg"
                fullWidth
                onClick={handlePlayAgain}
                disabled={isRematchLoading || isLobbyLoading}
              >
                {isRematchLoading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Preparando revanche...
                  </>
                ) : (
                  <>
                    <Play size={18} />
                    Jogar Novamente
                  </>
                )}
              </TactileButton>

              <TactileButton
                variant="secondary"
                size="lg"
                onClick={handleBackToLobby}
                disabled={isRematchLoading || isLobbyLoading}
                className="sm:w-52 shrink-0"
              >
                {isLobbyLoading ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <RotateCcw size={18} />
                )}
                Voltar ao Lobby
              </TactileButton>
            </div>
          ) : (
            <div className="w-full flex items-center justify-center gap-2 bg-surface border-2 border-ink rounded-card shadow-hard px-4 py-3.5 text-center">
              <span className="w-2.5 h-2.5 rounded-full bg-nest border border-ink animate-pulse shrink-0" />
              <span className="font-display font-bold text-xs sm:text-sm text-ink">
                Aguardando o líder iniciar a revanche...
              </span>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
};
