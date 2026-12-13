import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Copy,
  Check,
  Users,
  Play,
  Clock,
  Feather,
  AlertCircle,
  X,
  Loader2,
  Send,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  Bot,
  EyeOff,
} from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';
import { TactileCard } from '../ui/TactileCard';
import { SoundToggle } from '../ui/SoundToggle';
import { HowToPlayButton } from '../ui/HowToPlayModal';
import { LeaveRoomButton } from '../ui/LeaveRoomButton';
import { ThemeToggle } from '../ui/ThemeToggle';
import { BirdAvatar, BIRD_LIST, type BirdId } from '../birds/BirdAvatar';

const CustomDeckModal = lazy(() =>
  import('../ui/CustomDeckModal').then((m) => ({ default: m.CustomDeckModal }))
);
import { PlayerSeat } from '../game/PlayerSeat';
import { BirdCallButton, ThrowablePicker } from '../game/ReactionBar';
import { supabase } from '../../lib/supabase';
import { startGame } from '../../services/gameActions';
import { addTestBotsToRoom, isBotPlayer } from '../../utils/bots';
import { savePlayerBird } from '../../utils/session';
import { playPop } from '../../utils/sound';
import {
  getCustomQuestions,
  getRoomDeckMode,
  setRoomDeckMode,
  subscribeCustomQuestions,
  type DeckMode,
} from '../../utils/customQuestions';
import {
  getActiveQuestionPacks,
  PACK_COUNTS,
  QUESTION_PACKS,
  setActiveQuestionPacks,
  STANDARD_QUESTIONS,
  type QuestionPackId,
} from '../../data/questions';
import {
  MAX_SECRET_QUESTION_LENGTH,
  MAX_SECRET_QUESTIONS_PER_PLAYER,
} from '../../utils/secretHat';
import type { SecretPoolState, ThrowableItem } from '../../hooks/useRoomReactions';
import type { PlayerMemeVisual } from '../../utils/chaosEngine';
import type { GameMode, Player, Room } from '../../types/game';

interface LobbyViewProps {
  room: Room;
  players: Player[];
  currentPlayer: Player;
  onlineTokens: Set<string>;
  onSendBirdCall: () => void;
  isBirdCallThrottled: boolean;
  armedThrowItem: ThrowableItem | null;
  onSelectThrowItem: (item: ThrowableItem | null) => void;
  onThrowItem: (toPlayerId: string, item: ThrowableItem) => void;
  isThrowThrottled: boolean;
  secretPool: SecretPoolState;
  onSubmitSecretQuestion: (text: string) => Promise<{ ok: boolean; error?: string }>;
  perchShakeEnabled?: boolean;
  onTogglePerchShake?: (enabled: boolean) => void;
  impostorModeEnabled?: boolean;
  onToggleImpostorMode?: (enabled: boolean) => void;
  playerMemeVisuals?: Record<string, PlayerMemeVisual>;
  onLeaveRoom: () => Promise<void>;
  setRoomOptimistic: React.Dispatch<React.SetStateAction<Room | null>>;
  setPlayersOptimistic: React.Dispatch<React.SetStateAction<Player[]>>;
}

type NotebookTab = 'rules' | 'hat';

const POOL_OPTIONS = [30, 50, 72] as const;
const ROUNDS_OPTIONS = [8, 10, 15] as const;
const TIMER_OPTIONS = [30, 45, 60] as const;

export const LobbyView: React.FC<LobbyViewProps> = ({
  room,
  players,
  currentPlayer,
  onlineTokens,
  onSendBirdCall,
  isBirdCallThrottled,
  armedThrowItem,
  onSelectThrowItem,
  onThrowItem,
  isThrowThrottled,
  secretPool,
  onSubmitSecretQuestion,
  perchShakeEnabled = true,
  onTogglePerchShake,
  impostorModeEnabled = false,
  onToggleImpostorMode,
  playerMemeVisuals,
  onLeaveRoom,
  setRoomOptimistic,
  setPlayersOptimistic,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showBirdModal, setShowBirdModal] = useState(false);
  const [showDeckModal, setShowDeckModal] = useState(false);
  const [birdModalError, setBirdModalError] = useState<string | null>(null);
  const [updatingBird, setUpdatingBird] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isAddingBots, setIsAddingBots] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Estado visual do Caderno da Sala
  const [notebookTab, setNotebookTab] = useState<NotebookTab>('rules');
  const [packsExpanded, setPacksExpanded] = useState(false);

  const [customCount, setCustomCount] = useState<number>(() => getCustomQuestions().length);
  const [deckMode, setDeckMode] = useState<DeckMode>(() => getRoomDeckMode(room.code));
  const [activePacks, setActivePacks] = useState<QuestionPackId[]>(() =>
    getActiveQuestionPacks()
  );

  // Cartola Secreta do Bando
  const [secretInput, setSecretInput] = useState('');
  const [secretFeedback, setSecretFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);
  const [isSubmittingSecret, setIsSubmittingSecret] = useState(false);

  const mySecretSentCount = useMemo(
    () => secretPool.submittedByIds.filter((id) => id === currentPlayer.id).length,
    [secretPool.submittedByIds, currentPlayer.id]
  );
  const secretRemaining = Math.max(0, MAX_SECRET_QUESTIONS_PER_PLAYER - mySecretSentCount);

  useEffect(() => {
    setDeckMode(getRoomDeckMode(room.code));
  }, [room.code]);

  useEffect(() => {
    return subscribeCustomQuestions(() => {
      setCustomCount(getCustomQuestions().length);
    });
  }, []);

  const handleSelectDeckMode = (mode: DeckMode) => {
    setDeckMode(mode);
    setRoomDeckMode(room.code, mode);
    playPop();
  };

  const handleTogglePack = (packId: QuestionPackId) => {
    const isCurrentlyOn = activePacks.includes(packId);
    if (isCurrentlyOn && activePacks.length <= 1) {
      return; // Impede desmarcar o último pacote ativo
    }
    const next = isCurrentlyOn
      ? activePacks.filter((id) => id !== packId)
      : [...activePacks, packId];
    const saved = setActiveQuestionPacks(next);
    setActivePacks(saved);
    playPop();
  };

  const handleSecretSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secretInput.trim() || isSubmittingSecret || secretRemaining <= 0) return;
    setIsSubmittingSecret(true);
    setSecretFeedback(null);
    try {
      const res = await onSubmitSecretQuestion(secretInput);
      if (res.ok) {
        playPop();
        setSecretInput('');
        setSecretFeedback({
          type: 'ok',
          msg: 'Pergunta colocada na cartola! Ninguém sabe o que você escreveu.',
        });
      } else {
        setSecretFeedback({
          type: 'err',
          msg: res.error ?? 'Não foi possível enviar a pergunta.',
        });
      }
    } finally {
      setIsSubmittingSecret(false);
    }
  };

  const specialRoundsEnabled = room.special_rounds_enabled !== false;

  const isHost = room.host_token === currentPlayer.player_token;
  const maxPlayers = room.max_players || 12;
  const recommendedPool = Math.max(30, players.length * 6);
  const isCustomDeckBlocked = isHost && deckMode === 'custom' && customCount === 0;
  const canStart = players.length >= 2 && !isCustomDeckBlocked;

  // Mapa de pássaros ocupados por OUTROS jogadores
  const takenByOthers = useMemo(() => {
    const map = new Map<BirdId, Player>();
    players.forEach((p) => {
      if (p.id !== currentPlayer.id) {
        map.set(p.avatar_bird, p);
      }
    });
    return map;
  }, [players, currentPlayer.id]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      playPop();
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setActionError('Não foi possível copiar o link automaticamente.');
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      playPop();
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setActionError('Não foi possível copiar o código automaticamente.');
    }
  };

  const handleUpdateRoom = async (patch: Partial<Room>) => {
    if (!isHost || !supabase) return;
    setActionError(null);

    const prevRoom = room;
    setRoomOptimistic((curr) => (curr ? { ...curr, ...patch } : curr));

    const { error } = await supabase
      .from('rooms')
      .update(patch)
      .eq('id', room.id);

    if (error) {
      setRoomOptimistic(prevRoom);
      setActionError('Erro ao atualizar regras da sala.');
    }
  };

  const handleSelectBird = async (birdId: BirdId) => {
    if (!supabase || updatingBird) return;
    if (birdId === currentPlayer.avatar_bird) {
      setShowBirdModal(false);
      return;
    }

    setBirdModalError(null);
    setUpdatingBird(true);

    try {
      // Verifica corrida: confere no banco se alguém pegou este pássaro no mesmo segundo
      const { data: latestPlayers, error: fetchErr } = await supabase
        .from('players')
        .select('*')
        .eq('room_id', room.id);

      if (fetchErr) throw fetchErr;

      const latestList = (latestPlayers ?? []) as Player[];
      const conflict = latestList.find(
        (p) => p.id !== currentPlayer.id && p.avatar_bird === birdId
      );

      if (conflict) {
        setPlayersOptimistic(latestList);
        setBirdModalError(
          `${conflict.name} acabou de escolher esse pássaro! Escolha outro livre.`
        );
        return;
      }

      const birdDef = BIRD_LIST.find((b) => b.id === birdId) ?? BIRD_LIST[0];

      const { error: updateErr } = await supabase
        .from('players')
        .update({
          avatar_bird: birdId,
          color: birdDef.bgColor,
        })
        .eq('id', currentPlayer.id);

      if (updateErr) {
        if (updateErr.code === '23505') {
          const { data: refreshed } = await supabase
            .from('players')
            .select('*')
            .eq('room_id', room.id);
          const refreshedList = (refreshed ?? latestList) as Player[];
          setPlayersOptimistic(refreshedList);
          const owner = refreshedList.find(
            (p) => p.id !== currentPlayer.id && p.avatar_bird === birdId
          );
          setBirdModalError(
            owner
              ? `${owner.name} acabou de escolher esse pássaro! Escolha outro livre.`
              : 'Outro jogador acabou de escolher esse pássaro! Escolha outro livre.'
          );
          return;
        }
        throw updateErr;
      }

      savePlayerBird(birdId);
      setPlayersOptimistic((prev) =>
        prev.map((p) =>
          p.id === currentPlayer.id
            ? { ...p, avatar_bird: birdId, color: birdDef.bgColor }
            : p
        )
      );
      setShowBirdModal(false);
    } catch {
      setBirdModalError('Não foi possível trocar de pássaro. Tente novamente.');
    } finally {
      setUpdatingBird(false);
    }
  };

  const handleKickPlayer = async (target: Player) => {
    if (!isHost || !supabase || target.id === currentPlayer.id) return;
    setActionError(null);

    setPlayersOptimistic((prev) => prev.filter((p) => p.id !== target.id));
    const { error } = await supabase.from('players').delete().eq('id', target.id);
    if (error) {
      setActionError(`Não foi possível remover ${target.name}.`);
    }
  };

  const handleStartGame = async () => {
    if (!isHost || !canStart || !supabase || isStarting) return;
    setIsStarting(true);
    setActionError(null);

    try {
      const { room: updatedRoom } = await startGame(room, players);
      setRoomOptimistic(updatedRoom);
      setPlayersOptimistic((prev) =>
        prev.map((p) => ({ ...p, birds_count: 0, all_in_used: false }))
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível iniciar a partida.';
      setActionError(msg);
    } finally {
      setIsStarting(false);
    }
  };

  const handleAddBots = async () => {
    if (!isHost || isAddingBots || isStarting || players.length >= 3) return;
    setIsAddingBots(true);
    setActionError(null);
    try {
      const inserted = await addTestBotsToRoom(room.id, players, 3);
      if (inserted.length > 0) {
        playPop();
        setPlayersOptimistic((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          return [...prev, ...inserted.filter((b) => !existingIds.has(b.id))];
        });
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Não foi possível adicionar bots.');
    } finally {
      setIsAddingBots(false);
    }
  };

  const whatsappInviteHref = useMemo(() => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const text = `Bora jogar Voe Junto! Entra na sala ${room.code}: ${url}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [room.code]);

  const emptySlotsCount = Math.max(0, maxPlayers - players.length);

  const renderSecretHatContent = () => (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <img
            src="/art/icon-hat.webp"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="w-7 h-7 object-contain shrink-0"
          />
          <div className="min-w-0">
            <h3 className="font-display font-extrabold text-sm sm:text-base text-ink leading-tight">
              Cartola Secreta
            </h3>
            <p className="text-[11px] font-sans text-ink-muted leading-tight">
              Autor revelado só no julgamento
            </p>
          </div>
        </div>

        <span className="px-2.5 py-0.5 rounded-full bg-sand border border-sepia/40 text-[11px] font-display font-bold text-ink tabular-nums shrink-0">
          {secretPool.count === 0
            ? 'Vazia'
            : `${secretPool.count} ${secretPool.count === 1 ? 'pergunta' : 'perguntas'}`}
        </span>
      </div>

      <p className="text-xs font-sans text-ink-muted leading-snug">
        Mande até {MAX_SECRET_QUESTIONS_PER_PLAYER} perguntas anônimas para surpreender a mesa.
      </p>

      {secretRemaining > 0 ? (
        <form onSubmit={handleSecretSubmit} className="space-y-2">
          <input
            type="text"
            value={secretInput}
            maxLength={MAX_SECRET_QUESTION_LENGTH}
            onChange={(e) => {
              setSecretInput(e.target.value);
              if (secretFeedback) setSecretFeedback(null);
            }}
            placeholder="Ex.: Quem sobreviveria menos numa ilha?"
            className="w-full h-10 px-3 font-sans text-sm text-ink bg-sand border-[1.5px] border-sepia rounded-btn outline-none placeholder:text-ink-muted/70 focus:ring-2 focus:ring-nest"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-sans text-ink-muted tabular-nums">
                {secretInput.trim().length}/{MAX_SECRET_QUESTION_LENGTH}
              </span>
              <button
                type="button"
                onClick={() => {
                  playPop();
                  setSecretInput((prev) => {
                    const sep = prev.length > 0 && !prev.endsWith(' ') ? ' ' : '';
                    return `${prev}${sep}@`.slice(0, MAX_SECRET_QUESTION_LENGTH);
                  });
                }}
                title="Insere @ para sortear o nome de alguém da sala"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sand hover:bg-nest/30 border border-sepia/40 font-display font-bold text-[10px] text-ink transition-colors cursor-pointer shrink-0"
              >
                <span>Inserir @ (jogador)</span>
              </button>
            </div>
            <TactileButton
              type="submit"
              variant="primary"
              size="sm"
              disabled={secretInput.trim().length < 5 || isSubmittingSecret}
              className="h-9 px-4 py-0 shrink-0"
            >
              <Send size={13} />
              <span>
                Enviar ({mySecretSentCount}/{MAX_SECRET_QUESTIONS_PER_PLAYER})
              </span>
            </TactileButton>
          </div>
        </form>
      ) : (
        <div className="flex items-center gap-2 px-3 py-2 rounded-btn bg-flow-green-soft border border-flow-green text-xs font-display font-bold text-flow-green">
          <Check size={14} strokeWidth={3} className="shrink-0" />
          <span>
            Você já colocou suas {MAX_SECRET_QUESTIONS_PER_PLAYER} perguntas na cartola!
          </span>
        </div>
      )}

      {secretFeedback && (
        <div
          className={[
            'text-xs font-sans font-semibold px-3 py-1.5 rounded-btn border',
            secretFeedback.type === 'ok'
              ? 'bg-flow-green-soft border-flow-green text-flow-green'
              : 'bg-rebel-coral-soft border-rebel-coral text-ink',
          ].join(' ')}
        >
          {secretFeedback.msg}
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-paper flex flex-col overflow-x-hidden">
      {/* Cabeçalho responsivo: 2 linhas organizadas no mobile, 1 linha limpa no desktop */}
      <header className="w-full bg-surface border-b-2 border-ink shadow-hard-xs sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-3 sm:px-5 py-2 flex flex-wrap md:flex-nowrap items-center justify-between gap-2">
          {/* Linha 1 Esq (Mobile) / Esq (Desktop): Selo clicável do Código da Sala */}
          <button
            type="button"
            onClick={handleCopyCode}
            title="Clique para copiar o código da sala"
            className="order-1 flex items-center gap-2 sm:gap-2.5 min-w-0 text-left rounded-btn pr-1.5 -ml-0.5 hover:bg-sand/70 active:scale-[0.98] transition-all cursor-pointer touch-manipulation"
          >
            <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-btn bg-nest border-2 border-ink shadow-hard-xs flex items-center justify-center shrink-0">
              {copiedCode ? (
                <Check size={15} className="text-ink" strokeWidth={3} />
              ) : (
                <Feather size={15} className="text-ink" strokeWidth={2.5} />
              )}
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] sm:text-[10px] font-display font-bold uppercase tracking-wider text-ink-muted leading-none">
                {copiedCode ? (
                  <span className="text-flow-green">Código copiado</span>
                ) : (
                  <>
                    <span className="sm:hidden">Sala</span>
                    <span className="hidden sm:inline">Código da Sala</span>
                  </>
                )}
              </span>
              <span className="font-display font-extrabold text-lg sm:text-2xl tracking-[0.14em] sm:tracking-[0.16em] text-ink leading-tight block">
                {room.code}
              </span>
            </div>
          </button>

          {/* Linha 1 Dir (Mobile) / Dir (Desktop): Utilitários compactos sem cortar na borda */}
          <div className="order-2 md:order-3 flex items-center gap-1 sm:gap-1.5 shrink-0">
            <ThemeToggle />
            <HowToPlayButton />
            <SoundToggle />
            <LeaveRoomButton
              onConfirmLeave={onLeaveRoom}
              requireConfirm={false}
              showLabelOnDesktop
            />
          </div>

          {/* Linha 2 (Mobile) / Centro-Dir (Desktop): Convite */}
          <div className="order-3 w-full md:order-2 md:w-auto md:ml-auto flex items-center gap-2">
            <TactileButton
              variant={copiedLink ? 'success' : 'primary'}
              size="sm"
              onClick={handleCopyLink}
              className="flex-1 md:flex-initial h-9 py-0 px-3 text-xs sm:text-sm"
            >
              {copiedLink ? (
                <>
                  <Check size={14} strokeWidth={3} />
                  <span>Link copiado</span>
                </>
              ) : (
                <>
                  <Copy size={14} />
                  <span>Copiar Link</span>
                </>
              )}
            </TactileButton>

            <a
              href={whatsappInviteHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => playPop()}
              title="Convidar amigos pelo WhatsApp"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-btn border-2 border-ink bg-flow-green-soft hover:bg-flow-green text-flow-green hover:text-white shadow-hard-xs active:translate-y-[2px] active:shadow-none font-display font-extrabold text-xs sm:text-sm transition-all shrink-0 cursor-pointer touch-manipulation"
            >
              <MessageCircle size={14} strokeWidth={2.5} />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      </header>

      {/* Mesa Principal do Lobby (2 colunas no desktop sem rolagem) */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-5 py-3 sm:py-4 flex flex-col justify-center">
        {actionError && (
          <div className="mb-3 flex items-center gap-2 p-2.5 bg-rebel-coral-soft border-2 border-rebel-coral rounded-btn text-xs font-sans font-semibold text-ink">
            <AlertCircle size={15} className="text-rebel-coral shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.85fr] gap-4 lg:gap-5 items-start">
          {/* COLUNA ESQUERDA (Protagonista): O Bando + Barra de Canto e Arremessos */}
          <TactileCard className="p-3.5 sm:p-4 space-y-3" size="md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users size={18} className="text-ink shrink-0" />
                <h2 className="font-display font-extrabold text-base sm:text-lg text-ink leading-none">
                  Assentos do Bando
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-sans text-ink-muted hidden sm:inline">
                  Clique no seu pássaro para trocar
                </span>
                <span className="px-2.5 py-0.5 bg-sand border-[1.5px] border-sepia rounded-full text-xs font-display font-bold text-ink tabular-nums">
                  {players.length} / {maxPlayers}
                </span>
              </div>
            </div>

            {/* Grade limpa dos 12 assentos (3x4 no mobile, 4x3 no desktop) */}
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {players.map((p) => {
                const isMe = p.id === currentPlayer.id;
                const isPlayerHost = p.player_token === room.host_token;
                const isPlayerOnline =
                  isMe || isBotPlayer(p) || onlineTokens.has(p.player_token);
                const canThrowAtPlayer = Boolean(armedThrowItem && !isMe);

                return (
                  <PlayerSeat
                    key={p.id}
                    player={{
                      id: p.id,
                      name: p.name,
                      birdId: p.avatar_bird,
                      birdCount: p.birds_count,
                      isHost: isPlayerHost,
                      isConnected: p.is_connected,
                      memeVisual: playerMemeVisuals?.[p.id],
                    }}
                    compact
                    isCurrentPlayer={isMe}
                    isOnline={isPlayerOnline}
                    isThrowTargetable={canThrowAtPlayer}
                    onThrowTargetClick={
                      canThrowAtPlayer && armedThrowItem
                        ? () => onThrowItem(p.id, armedThrowItem)
                        : undefined
                    }
                    onAvatarClick={
                      isMe
                        ? () => {
                          setBirdModalError(null);
                          setShowBirdModal(true);
                        }
                        : undefined
                    }
                    onKick={isHost && !isMe ? () => handleKickPlayer(p) : undefined}
                  />
                );
              })}

              {/* Slots vazios discretos completando os 12 galhos */}
              {Array.from({ length: emptySlotsCount }).map((_, idx) => (
                <div
                  key={`empty-slot-${idx}`}
                  className="min-h-[82px] sm:min-h-[86px] rounded-btn border-[1.5px] border-dashed border-ink/20 bg-sand/45 flex flex-col items-center justify-center p-2 text-center select-none"
                >
                  <div className="w-6 h-6 rounded-full border border-dashed border-ink/25 flex items-center justify-center text-[10px] font-display font-bold text-ink-muted/65 tabular-nums">
                    {players.length + idx + 1}
                  </div>
                  <span className="text-[9px] font-sans font-semibold text-ink-muted/65 mt-1">
                    Livre
                  </span>
                </div>
              ))}
            </div>

            {/* Barra social tátil: Cantar + Tomate / Papel / Flor */}
            <div className="pt-2.5 border-t border-ink/15 flex flex-wrap items-center justify-between gap-2">
              <BirdCallButton
                birdId={currentPlayer.avatar_bird}
                onCall={onSendBirdCall}
                disabled={isBirdCallThrottled}
                showPrefix
              />

              <ThrowablePicker
                armedItem={armedThrowItem}
                onSelectItem={onSelectThrowItem}
                isThrottled={isThrowThrottled}
                compact
              />
            </div>

            <p className="sm:hidden text-[11px] font-sans text-ink-muted text-center">
              Toque no seu pássaro para trocar de avatar no lobby.
            </p>
          </TactileCard>

          {/* COLUNA DIREITA: Caderno da Sala (Regras + Cartola) + Começar Partida sempre visível */}
          <div className="space-y-3">
            <TactileCard className="p-3.5 sm:p-4 space-y-3" size="md">
              {isHost ? (
                <>
                  {/* Abas táteis do Caderno da Sala */}
                  <div
                    role="tablist"
                    aria-label="Caderno da Sala"
                    className="grid grid-cols-2 gap-1.5 p-1 bg-sand/70 rounded-btn border border-sepia/30"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={notebookTab === 'rules'}
                      onClick={() => {
                        setNotebookTab('rules');
                        playPop();
                      }}
                      className={[
                        'flex items-center justify-center gap-2 py-1.5 px-2.5 rounded-lg border-[1.5px] font-display font-extrabold text-xs sm:text-sm transition-all cursor-pointer touch-manipulation',
                        notebookTab === 'rules'
                          ? 'lobby-pill-selected'
                          : 'border-transparent text-ink-muted hover:text-ink',
                      ].join(' ')}
                    >
                      <img
                        src="/art/icon-rules.webp"
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="w-5 h-5 object-contain shrink-0"
                      />
                      <span>Regras</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={notebookTab === 'hat'}
                      onClick={() => {
                        setNotebookTab('hat');
                        playPop();
                      }}
                      className={[
                        'flex items-center justify-center gap-2 py-1.5 px-2.5 rounded-lg border-[1.5px] font-display font-extrabold text-xs sm:text-sm transition-all cursor-pointer touch-manipulation',
                        notebookTab === 'hat'
                          ? 'lobby-pill-selected'
                          : 'border-transparent text-ink-muted hover:text-ink',
                      ].join(' ')}
                    >
                      <img
                        src="/art/icon-hat.webp"
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="w-5 h-5 object-contain shrink-0"
                      />
                      <span>Cartola ({secretPool.count})</span>
                    </button>
                  </div>

                  {notebookTab === 'rules' ? (
                    <div className="space-y-3">
                      {/* Linha 1: Modo + Tempo lado a lado */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1.5">
                          <span className="block text-[11px] font-display font-bold uppercase tracking-wide text-ink-muted">
                            Modo
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            {(
                              [
                                { id: 'POOL' as GameMode, label: 'Bando', sub: 'Clássico' },
                                { id: 'ROUNDS' as GameMode, label: 'Rodadas', sub: 'Rápido' },
                              ] as const
                            ).map((m) => {
                              const active = room.mode === m.id;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => {
                                    playPop();
                                    handleUpdateRoom({ mode: m.id });
                                  }}
                                  className={[
                                    'py-1.5 px-2 rounded-btn border-[1.5px] text-left transition-all cursor-pointer active:translate-y-[1px] touch-manipulation',
                                    active ? 'lobby-pill-selected' : 'lobby-pill-idle',
                                  ].join(' ')}
                                >
                                  <span className="font-display font-extrabold text-xs block leading-tight">
                                    {m.label}
                                  </span>
                                  <span className="lobby-pill-sub font-sans text-[10px] font-semibold block leading-tight">
                                    {m.sub}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="flex items-center gap-1 text-[11px] font-display font-bold uppercase tracking-wide text-ink-muted">
                            <Clock size={12} />
                            Tempo
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {TIMER_OPTIONS.map((seconds) => {
                              const selected = room.timer_seconds === seconds;
                              return (
                                <button
                                  key={seconds}
                                  type="button"
                                  onClick={() => {
                                    playPop();
                                    handleUpdateRoom({ timer_seconds: seconds });
                                  }}
                                  className={[
                                    'py-2 rounded-btn border-[1.5px] font-display font-extrabold text-xs transition-all cursor-pointer active:translate-y-[1px] touch-manipulation tabular-nums',
                                    selected ? 'lobby-pill-selected' : 'lobby-pill-idle',
                                  ].join(' ')}
                                >
                                  {seconds}s
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Linha 2: Estoque no Ninho OU Quantidade de Rodadas */}
                      {room.mode === 'POOL' ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-display font-bold uppercase tracking-wide text-ink-muted">
                              Estoque no Ninho:{' '}
                              <strong className="text-ink tabular-nums">{room.birds_pool}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                playPop();
                                handleUpdateRoom({ birds_pool: recommendedPool });
                              }}
                              className="text-[11px] font-display font-bold text-sky hover:underline cursor-pointer"
                            >
                              Sugestão ({recommendedPool})
                            </button>
                          </div>

                          <div className="grid grid-cols-3 gap-1.5">
                            {POOL_OPTIONS.map((count) => {
                              const selected = room.birds_pool === count;
                              return (
                                <button
                                  key={count}
                                  type="button"
                                  onClick={() => {
                                    playPop();
                                    handleUpdateRoom({ birds_pool: count });
                                  }}
                                  className={[
                                    'py-1.5 rounded-btn border-[1.5px] font-display font-bold text-xs transition-all cursor-pointer active:translate-y-[1px] touch-manipulation tabular-nums',
                                    selected ? 'lobby-pill-selected' : 'lobby-pill-idle',
                                  ].join(' ')}
                                >
                                  {count} pássaros
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <span className="block text-[11px] font-display font-bold uppercase tracking-wide text-ink-muted">
                            Total de Rodadas:{' '}
                            <strong className="text-ink tabular-nums">{room.total_rounds}</strong>
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {ROUNDS_OPTIONS.map((rounds) => {
                              const selected = room.total_rounds === rounds;
                              return (
                                <button
                                  key={rounds}
                                  type="button"
                                  onClick={() => {
                                    playPop();
                                    handleUpdateRoom({ total_rounds: rounds });
                                  }}
                                  className={[
                                    'py-1.5 rounded-btn border-[1.5px] font-display font-bold text-xs transition-all cursor-pointer active:translate-y-[1px] touch-manipulation tabular-nums',
                                    selected ? 'lobby-pill-selected' : 'lobby-pill-idle',
                                  ].join(' ')}
                                >
                                  {rounds} rodadas
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Linha 3: Baralho de Perguntas */}
                      <div className="pt-2.5 border-t border-ink/15 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[11px] font-display font-bold uppercase tracking-wide text-ink-muted">
                            <img
                              src="/art/icon-deck.webp"
                              alt=""
                              aria-hidden="true"
                              draggable={false}
                              className="w-5 h-5 object-contain shrink-0"
                            />
                            <span>Baralho</span>
                          </span>

                          <button
                            type="button"
                            onClick={() => setShowDeckModal(true)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-btn bg-surface hover:bg-sand border border-sepia/60 shadow-hard-xs font-display font-bold text-[11px] text-ink transition-all cursor-pointer touch-manipulation"
                          >
                            <span>Meus Cards ({customCount})</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              {
                                id: 'default' as DeckMode,
                                label: `Padrão (${STANDARD_QUESTIONS.length})`,
                              },
                              {
                                id: 'custom' as DeckMode,
                                label: `Meus (${customCount})`,
                              },
                              {
                                id: 'mixed' as DeckMode,
                                label: 'Misturado',
                              },
                            ] as const
                          ).map((opt) => {
                            const selected = deckMode === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => handleSelectDeckMode(opt.id)}
                                className={[
                                  'py-1.5 px-1.5 rounded-btn border-[1.5px] font-display font-bold text-[11px] sm:text-xs text-center transition-all cursor-pointer active:translate-y-[1px] touch-manipulation whitespace-nowrap',
                                  selected ? 'lobby-pill-selected' : 'lobby-pill-idle',
                                ].join(' ')}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        {deckMode === 'custom' && customCount < 5 && (
                          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-btn bg-rebel-coral-soft border border-rebel-coral text-[11px] font-sans text-ink">
                            <span>
                              {customCount === 0
                                ? 'Crie ao menos 1 card para usar Meus Cards.'
                                : `Você tem ${customCount} ${customCount === 1 ? 'card' : 'cards'
                                } (ideal: 5+).`}
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowDeckModal(true)}
                              className="font-display font-bold text-rebel-coral hover:underline cursor-pointer shrink-0"
                            >
                              Criar
                            </button>
                          </div>
                        )}

                        {/* Pacotes Temáticos (recolhidos por padrão em 1 linha limpa) */}
                        {(deckMode === 'default' || deckMode === 'mixed') && (
                          <div className="space-y-1.5">
                            <button
                              type="button"
                              onClick={() => setPacksExpanded((prev) => !prev)}
                              aria-expanded={packsExpanded}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-btn bg-sand/55 hover:bg-sand border border-sepia/30 text-xs font-display font-bold text-ink transition-colors cursor-pointer touch-manipulation"
                            >
                              <span className="tabular-nums">
                                Pacotes ativos: {activePacks.length}/{QUESTION_PACKS.length}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                                <span>{packsExpanded ? 'Ocultar' : 'Filtrar'}</span>
                                {packsExpanded ? (
                                  <ChevronUp size={13} />
                                ) : (
                                  <ChevronDown size={13} />
                                )}
                              </span>
                            </button>

                            <AnimatePresence initial={false}>
                              {packsExpanded && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.18 }}
                                  className="overflow-hidden"
                                >
                                  <div className="pt-1 flex flex-wrap gap-1.5">
                                    {QUESTION_PACKS.map((pack) => {
                                      const active = activePacks.includes(pack.id);
                                      const isLastActive = active && activePacks.length === 1;
                                      return (
                                        <button
                                          key={pack.id}
                                          type="button"
                                          onClick={() => handleTogglePack(pack.id)}
                                          title={
                                            isLastActive
                                              ? 'Mantenha pelo menos 1 pacote ativo'
                                              : pack.description
                                          }
                                          aria-pressed={active}
                                          className={[
                                            'inline-flex items-center gap-1 px-2.5 py-1 rounded-full border-[1.5px] font-display font-bold text-[11px] transition-all cursor-pointer touch-manipulation',
                                            active ? 'lobby-pill-selected' : 'lobby-pill-idle',
                                            isLastActive ? 'cursor-not-allowed' : '',
                                          ].join(' ')}
                                        >
                                          <span>{pack.shortLabel}</span>
                                          <span className="lobby-pill-sub text-[10px] tabular-nums">
                                            ({PACK_COUNTS[pack.id]})
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        )}
                      </div>

                      {/* Linha 4: Rodadas Especiais (1 linha refinada com ícone aquarela) */}
                      <div className="pt-2.5 border-t border-ink/15 flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src="/art/icon-special.webp"
                            alt=""
                            aria-hidden="true"
                            draggable={false}
                            className="w-6 h-6 object-contain shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="block text-xs font-display font-extrabold text-ink leading-tight">
                              Rodadas Especiais
                            </span>
                            <span className="block text-[10px] font-sans text-ink-muted truncate">
                              Ninho Dourado, Vento 12s, Dobrado, Bico Calado, Disfarçado
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={specialRoundsEnabled}
                          onClick={() => {
                            playPop();
                            handleUpdateRoom({
                              special_rounds_enabled: !specialRoundsEnabled,
                            });
                          }}
                          className={[
                            'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border-[1.5px] font-display font-extrabold text-[11px] transition-all cursor-pointer touch-manipulation shrink-0',
                            specialRoundsEnabled ? 'lobby-pill-selected' : 'lobby-pill-idle',
                          ].join(' ')}
                        >
                          <span
                            className={[
                              'w-2 h-2 rounded-full',
                              specialRoundsEnabled ? 'bg-[#2A2118]' : 'bg-ink-muted/45',
                            ].join(' ')}
                          />
                          <span>{specialRoundsEnabled ? 'Ativadas' : 'Off'}</span>
                        </button>
                      </div>

                      {/* Linha 5: Modos extras compactos lado a lado (Poleiros Clicáveis + Ave Impostora) */}
                      {(onTogglePerchShake || onToggleImpostorMode) && (
                        <div className="pt-2.5 border-t border-ink/15 grid grid-cols-2 gap-2">
                          {onTogglePerchShake && (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={perchShakeEnabled}
                              aria-label="Alternar Poleiros Clicáveis"
                              title="80% sacode (20% de chance): quem cai desce 1 posição ficando com +1 pássaro acima do colocado debaixo · 1x por partida"
                              onClick={() => {
                                playPop();
                                onTogglePerchShake(!perchShakeEnabled);
                              }}
                              className={[
                                'flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-btn border-[1.5px] transition-all cursor-pointer touch-manipulation text-left',
                                perchShakeEnabled ? 'lobby-pill-selected' : 'lobby-pill-idle',
                              ].join(' ')}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Feather size={14} className="shrink-0" strokeWidth={2.5} />
                                <div className="min-w-0">
                                  <span className="block font-display font-extrabold text-[11px] leading-tight truncate">
                                    Poleiros
                                  </span>
                                  <span className="block lobby-pill-sub font-sans text-[9px] leading-tight truncate">
                                    1x/partida (20%)
                                  </span>
                                </div>
                              </div>
                              <span className="font-display font-extrabold text-[10px] shrink-0">
                                {perchShakeEnabled ? 'ON' : 'Off'}
                              </span>
                            </button>
                          )}

                          {onToggleImpostorMode && (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={impostorModeEnabled}
                              aria-label="Alternar Ave Impostora"
                              title="1 jogador secreto recebe uma pergunta diferente e a sala vota nos Galhos para descobri-la (3+ jogadores)"
                              onClick={() => {
                                playPop();
                                onToggleImpostorMode(!impostorModeEnabled);
                              }}
                              className={[
                                'flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-btn border-[1.5px] transition-all cursor-pointer touch-manipulation text-left',
                                impostorModeEnabled ? 'lobby-pill-selected' : 'lobby-pill-idle',
                              ].join(' ')}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <EyeOff size={14} className="shrink-0" strokeWidth={2.5} />
                                <div className="min-w-0">
                                  <span className="block font-display font-extrabold text-[11px] leading-tight truncate">
                                    Impostora
                                  </span>
                                  <span className="block lobby-pill-sub font-sans text-[9px] leading-tight truncate">
                                    Votação nos galhos
                                  </span>
                                </div>
                              </div>
                              <span className="font-display font-extrabold text-[10px] shrink-0">
                                {impostorModeEnabled ? 'ON' : 'Off'}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    renderSecretHatContent()
                  )}
                </>
              ) : (
                <>
                  {/* Visão Convidado: Resumo compacto das regras + Cartola Secreta aberta direto */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-btn bg-sand/70 border border-sepia/30">
                    <div className="flex items-center gap-1.5 text-[11px] font-display font-bold text-ink min-w-0">
                      <img
                        src="/art/icon-rules.webp"
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="w-4 h-4 object-contain shrink-0"
                      />
                      <span className="truncate tabular-nums">
                        {room.mode === 'POOL'
                          ? `Bando ${room.birds_pool}`
                          : `${room.total_rounds} rodadas`}{' '}
                        · {room.timer_seconds}s · Especiais{' '}
                        {specialRoundsEnabled ? 'ON' : 'OFF'} · Poleiros{' '}
                        {perchShakeEnabled ? 'ON' : 'OFF'}
                        {impostorModeEnabled ? ' · Impostora ON' : ''}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowDeckModal(true)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface hover:bg-sand border border-sepia/45 font-display font-bold text-[10px] text-ink transition-colors cursor-pointer shrink-0"
                    >
                      <img
                        src="/art/icon-deck.webp"
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="w-3.5 h-3.5 object-contain shrink-0"
                      />
                      <span>Meus Cards ({customCount})</span>
                    </button>
                  </div>

                  {renderSecretHatContent()}
                </>
              )}
            </TactileCard>

            {/* Botão Começar Partida sempre visível abaixo do Caderno */}
            {isHost ? (
              <div className="space-y-1.5">
                <TactileButton
                  variant="success"
                  size="lg"
                  fullWidth
                  onClick={handleStartGame}
                  disabled={!canStart || isStarting}
                >
                  {isStarting ? (
                    <>
                      <Loader2 size={20} className="animate-spin" />
                      Preparando o ninho...
                    </>
                  ) : (
                    <>
                      <Play size={20} />
                      {isCustomDeckBlocked
                        ? 'Adicione cards ou troque o baralho'
                        : players.length >= 2
                          ? 'Começar Partida'
                          : 'Aguardando mais 1 jogador'}
                    </>
                  )}
                </TactileButton>

                {players.length < 3 && (
                  <div className="flex flex-col items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={handleAddBots}
                      disabled={isAddingBots || isStarting}
                      className="w-full inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-btn bg-surface hover:bg-sand text-ink border-[1.5px] border-sepia/55 shadow-hard-xs active:translate-y-[1px] font-display font-bold text-xs transition-all cursor-pointer touch-manipulation disabled:opacity-50"
                    >
                      {isAddingBots ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>Chamando bots...</span>
                        </>
                      ) : (
                        <>
                          <Bot size={14} className="text-sky" />
                          <span>Testar sozinho (adicionar bots)</span>
                        </>
                      )}
                    </button>
                    <p className="text-[11px] font-sans text-ink-muted text-center">
                      Com 3+ jogadores a disputa da maioria fica melhor.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <motion.div
                animate={{ scale: [1, 1.015, 1] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                className="w-full py-3.5 px-4 bg-surface border-2 border-ink rounded-card shadow-hard flex items-center justify-center gap-2.5 text-center"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-nest border border-ink animate-pulse" />
                <span className="font-display font-bold text-sm text-ink">
                  Aguardando o líder iniciar o voo...
                </span>
              </motion.div>
            )}
          </div>
        </div>
      </main>

      {/* Mini Modal de Troca de Pássaro */}
      <AnimatePresence>
        {showBirdModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !updatingBird && setShowBirdModal(false)}
            className="fixed inset-0 z-50 bg-ink/55 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.92, y: 12, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md"
            >
              <TactileCard className="p-5 space-y-4" size="lg">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display font-extrabold text-lg text-ink">
                      Trocar de Pássaro
                    </h3>
                    <p className="text-xs font-sans text-ink-muted">
                      Escolha um pássaro livre na sala
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowBirdModal(false)}
                    className="p-1.5 rounded-btn border-2 border-ink bg-sand hover:bg-nest/30 text-ink transition-colors cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                {birdModalError && (
                  <div className="flex items-start gap-2 p-2.5 bg-rebel-coral-soft border-2 border-rebel-coral rounded-btn text-xs font-sans font-semibold text-ink">
                    <AlertCircle size={14} className="text-rebel-coral shrink-0 mt-0.5" />
                    <span>{birdModalError}</span>
                  </div>
                )}

                <div className="grid grid-cols-4 gap-2">
                  {BIRD_LIST.map((bird) => {
                    const takenBy = takenByOthers.get(bird.id);
                    const isMine = bird.id === currentPlayer.avatar_bird;
                    const disabled = Boolean(takenBy) || updatingBird;

                    return (
                      <button
                        key={bird.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleSelectBird(bird.id)}
                        className={[
                          'relative flex flex-col items-center gap-1 p-2 rounded-btn border-2 transition-all',
                          isMine
                            ? 'lobby-pill-selected'
                            : takenBy
                              ? 'bg-sand/50 border-ink/20 opacity-45 cursor-not-allowed'
                              : 'bg-surface border-ink/30 hover:border-ink hover:bg-sand/40 cursor-pointer active:translate-y-[2px]',
                        ].join(' ')}
                      >
                        <BirdAvatar birdId={bird.id} size="sm" />
                        <span
                          className={[
                            'font-display font-bold text-[10px] truncate max-w-full',
                            isMine ? 'text-[#2A2118]' : 'text-ink',
                          ].join(' ')}
                        >
                          {bird.name}
                        </span>
                        {takenBy && (
                          <span className="px-1.5 py-0.5 bg-ink text-surface rounded text-[8px] font-sans font-bold truncate max-w-full">
                            {takenBy.name}
                          </span>
                        )}
                        {isMine && (
                          <span className="px-1.5 py-0.5 bg-[#2A2118] text-[#FFFDF9] rounded text-[8px] font-display font-bold">
                            Atual
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </TactileCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal de Baralho Pessoal (carregado sob demanda) */}
      {showDeckModal && (
        <Suspense fallback={null}>
          <CustomDeckModal
            isOpen={showDeckModal}
            onClose={() => setShowDeckModal(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
