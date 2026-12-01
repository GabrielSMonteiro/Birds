import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Copy,
  Check,
  Users,
  Lock,
  Play,
  Clock,
  Feather,
  Sparkles,
  AlertCircle,
  X,
  Loader2,
  Layers,
  Wand2,
  Send,
  Zap,
  Tv,
} from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';
import { TactileCard } from '../ui/TactileCard';
import { SoundToggle } from '../ui/SoundToggle';
import { HowToPlayButton } from '../ui/HowToPlayModal';
import { LeaveRoomButton } from '../ui/LeaveRoomButton';
import { ThemeToggle } from '../ui/ThemeToggle';
import { CustomDeckModal } from '../ui/CustomDeckModal';
import { BirdAvatar, BIRD_LIST, type BirdId } from '../birds/BirdAvatar';
import { PlayerSeat } from '../game/PlayerSeat';
import { BirdCallButton, ThrowablePicker } from '../game/ReactionBar';
import { supabase } from '../../lib/supabase';
import { startGame } from '../../services/gameActions';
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
  type QuestionPackId,
} from '../../data/questions';
import {
  MAX_SECRET_QUESTION_LENGTH,
  MAX_SECRET_QUESTIONS_PER_PLAYER,
} from '../../utils/secretHat';
import type { SecretPoolState, ThrowableItem } from '../../hooks/useRoomReactions';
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
  onLeaveRoom: () => Promise<void>;
  setRoomOptimistic: React.Dispatch<React.SetStateAction<Room | null>>;
  setPlayersOptimistic: React.Dispatch<React.SetStateAction<Player[]>>;
}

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
  onLeaveRoom,
  setRoomOptimistic,
  setPlayersOptimistic,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [showBirdModal, setShowBirdModal] = useState(false);
  const [showDeckModal, setShowDeckModal] = useState(false);
  const [birdModalError, setBirdModalError] = useState<string | null>(null);
  const [updatingBird, setUpdatingBird] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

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
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setActionError('Não foi possível copiar o link automaticamente.');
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

      if (updateErr) throw updateErr;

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

  const emptySlotsCount = Math.max(0, maxPlayers - players.length);

  return (
    <div className="min-h-[100dvh] bg-paper flex flex-col">
      {/* Cabeçalho da Sala */}
      <header className="w-full bg-surface border-b-2 border-ink shadow-hard-xs sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2">
          {/* Identidade + Código grande da sala */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-9 h-9 rounded-btn bg-nest border-2 border-ink shadow-hard-xs flex items-center justify-center shrink-0">
              <Feather size={18} className="text-ink" strokeWidth={2.5} />
            </div>
            <div className="min-w-0">
              <span className="block text-[10px] font-display font-bold uppercase tracking-wider text-ink-muted leading-none">
                Código da Sala
              </span>
              <span className="font-display font-extrabold text-xl sm:text-2xl tracking-[0.18em] text-ink leading-tight block">
                {room.code}
              </span>
            </div>
          </div>

          {/* Copiar Link + Som + Sair */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <TactileButton
              variant={copiedLink ? 'success' : 'primary'}
              size="sm"
              onClick={handleCopyLink}
              className="px-3 py-2 text-xs sm:text-sm"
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
              href={`/telao/${room.code}`}
              target="_blank"
              rel="noopener noreferrer"
              title="Abrir Modo Telão / TV em nova aba"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-btn bg-surface hover:bg-sand text-ink border-[1.5px] border-sepia shadow-hard-xs active:translate-y-[2px] active:shadow-none font-display font-bold text-xs transition-all cursor-pointer shrink-0 touch-manipulation"
            >
              <Tv size={14} className="text-sky shrink-0" />
              <span className="hidden md:inline">Abrir Telão</span>
            </a>

            <ThemeToggle />
            <HowToPlayButton />
            <SoundToggle />
            <LeaveRoomButton
              onConfirmLeave={onLeaveRoom}
              requireConfirm={false}
              showLabelOnDesktop
            />
          </div>
        </div>
      </header>

      {/* Conteúdo Principal do Lobby */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-4 py-5 space-y-5">
        {actionError && (
          <div className="flex items-center gap-2 p-3 bg-rebel-coral-soft border-2 border-rebel-coral rounded-btn text-xs font-sans font-semibold text-ink">
            <AlertCircle size={15} className="text-rebel-coral shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Grade dos 12 Assentos do Bando */}
        <TactileCard className="p-4 sm:p-5 space-y-4" size="md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users size={18} className="text-ink" />
              <h2 className="font-display font-extrabold text-lg text-ink leading-none">
                Assentos do Bando
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-sans text-ink-muted hidden sm:inline">
                Clique no seu avatar para trocar de pássaro
              </span>
              <span className="px-2.5 py-1 bg-sand border-2 border-ink rounded-full text-xs font-display font-bold text-ink tabular-nums">
                {players.length} / {maxPlayers} no bando
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2 sm:gap-2.5">
            {players.map((p) => {
              const isMe = p.id === currentPlayer.id;
              const isPlayerHost = p.player_token === room.host_token;
              const isPlayerOnline = isMe || onlineTokens.has(p.player_token);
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
                  onAvatarClick={isMe ? () => {
                    setBirdModalError(null);
                    setShowBirdModal(true);
                  } : undefined}
                  onKick={isHost && !isMe ? () => handleKickPlayer(p) : undefined}
                />
              );
            })}

            {/* Slots vazios estilizados completando os 12 assentos */}
            {Array.from({ length: emptySlotsCount }).map((_, idx) => (
              <div
                key={`empty-slot-${idx}`}
                className="min-h-[82px] sm:min-h-[88px] rounded-btn border-2 border-dashed border-ink/25 bg-sand/60 flex flex-col items-center justify-center p-2 text-center select-none"
              >
                <div className="w-7 h-7 rounded-full border-2 border-dashed border-ink/20 flex items-center justify-center text-[10px] font-display font-bold text-ink-muted/60">
                  {players.length + idx + 1}
                </div>
                <span className="text-[9px] font-sans font-semibold text-ink-muted/70 mt-1">
                  Livre
                </span>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-ink/15 flex flex-wrap items-center justify-between gap-2">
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

        {/* Cartola Secreta do Bando (qualquer jogador envia até 2 perguntas anônimas) */}
        <TactileCard className="p-4 sm:p-5 space-y-3" size="md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wand2 size={18} className="text-sky shrink-0" />
              <h2 className="font-display font-extrabold text-base sm:text-lg text-ink leading-none">
                Cartola Secreta do Bando
              </h2>
            </div>

            <span className="px-2.5 py-0.5 rounded-full bg-nest-soft border border-sepia/40 text-xs font-display font-bold text-ink tabular-nums">
              {secretPool.count === 0
                ? 'Cartola vazia'
                : `${secretPool.count} ${
                    secretPool.count === 1 ? 'pergunta secreta' : 'perguntas secretas'
                  } na cartola`}
            </span>
          </div>

          <p className="text-xs font-sans text-ink-muted leading-snug">
            Envie até {MAX_SECRET_QUESTIONS_PER_PLAYER} perguntas anônimas para surpreender a turma durante a partida. O autor só é revelado na Mesa de Julgamento!
          </p>

          {secretRemaining > 0 ? (
            <form onSubmit={handleSecretSubmit} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={secretInput}
                maxLength={MAX_SECRET_QUESTION_LENGTH}
                onChange={(e) => {
                  setSecretInput(e.target.value);
                  if (secretFeedback) setSecretFeedback(null);
                }}
                placeholder="Ex.: Quem do bando sobreviveria menos numa ilha?"
                className="flex-1 min-w-0 h-10 px-3 font-sans text-sm text-ink bg-sand border-[1.5px] border-sepia rounded-btn outline-none placeholder:text-ink-muted/70 focus:ring-2 focus:ring-nest"
              />
              <TactileButton
                type="submit"
                variant="primary"
                size="sm"
                disabled={secretInput.trim().length < 5 || isSubmittingSecret}
                className="h-10 px-4 py-0 shrink-0"
              >
                <Send size={13} />
                <span>
                  Enviar ({mySecretSentCount}/{MAX_SECRET_QUESTIONS_PER_PLAYER})
                </span>
              </TactileButton>
            </form>
          ) : (
            <div className="flex items-center gap-2 px-3 py-2 rounded-btn bg-flow-green-soft border border-flow-green text-xs font-display font-bold text-flow-green">
              <Check size={14} strokeWidth={3} />
              <span>
                Você já colocou suas {MAX_SECRET_QUESTIONS_PER_PLAYER} perguntas secretas na cartola!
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
        </TactileCard>

        {/* Painel de Regras da Partida */}
        <TactileCard className="p-4 sm:p-5 space-y-4" size="md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles size={18} className="text-nest" />
              <h2 className="font-display font-extrabold text-lg text-ink leading-none">
                Regras da Partida
              </h2>
            </div>

            {!isHost && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-sand border border-ink rounded-full text-[11px] font-display font-bold text-ink-muted">
                <Lock size={11} />
                Somente o líder edita
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Modo de Jogo */}
            <div className="space-y-2.5">
              <span className="block text-xs font-display font-bold uppercase tracking-wide text-ink-muted">
                Modo de Jogo
              </span>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'POOL' as GameMode, label: 'Bando de Pássaros', sub: 'Clássico' },
                    { id: 'ROUNDS' as GameMode, label: 'Rodadas Fixas', sub: 'Rápido' },
                  ] as const
                ).map((m) => {
                  const active = room.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => handleUpdateRoom({ mode: m.id })}
                      className={[
                        'p-2.5 rounded-btn border-2 text-left transition-all',
                        active
                          ? 'bg-nest/25 border-ink shadow-hard-xs'
                          : 'bg-sand/50 border-ink/30 text-ink-muted',
                        isHost
                          ? 'cursor-pointer hover:border-ink active:translate-y-[2px]'
                          : 'cursor-default opacity-90',
                      ].join(' ')}
                    >
                      <span className="font-display font-bold text-xs text-ink block leading-tight">
                        {m.label}
                      </span>
                      <span className="font-sans text-[10px] text-ink-muted font-semibold">
                        {m.sub}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Opções do Modo Selecionado */}
              {room.mode === 'POOL' ? (
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[11px] font-sans font-semibold text-ink-muted">
                      Estoque no Ninho: <strong className="text-ink">{room.birds_pool} pássaros</strong>
                    </span>
                    {isHost ? (
                      <button
                        type="button"
                        onClick={() => handleUpdateRoom({ birds_pool: recommendedPool })}
                        className="text-[11px] font-display font-bold text-sky hover:underline cursor-pointer"
                      >
                        Usar sugestão ({recommendedPool})
                      </button>
                    ) : (
                      <span className="text-[11px] font-sans text-ink-muted">
                        Sugestão p/ {players.length}: {recommendedPool}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {POOL_OPTIONS.map((count) => {
                      const selected = room.birds_pool === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          disabled={!isHost}
                          onClick={() => handleUpdateRoom({ birds_pool: count })}
                          className={[
                            'py-2 rounded-btn border-2 font-display font-bold text-xs transition-all',
                            selected
                              ? 'bg-nest text-ink border-ink shadow-hard-xs'
                              : 'bg-surface text-ink border-ink/30',
                            isHost
                              ? 'cursor-pointer hover:border-ink active:translate-y-[2px]'
                              : 'cursor-default',
                          ].join(' ')}
                        >
                          {count} pássaros
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  <span className="block text-[11px] font-sans font-semibold text-ink-muted">
                    Quantidade de rodadas: <strong className="text-ink">{room.total_rounds}</strong>
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {ROUNDS_OPTIONS.map((rounds) => {
                      const selected = room.total_rounds === rounds;
                      return (
                        <button
                          key={rounds}
                          type="button"
                          disabled={!isHost}
                          onClick={() => handleUpdateRoom({ total_rounds: rounds })}
                          className={[
                            'py-2 rounded-btn border-2 font-display font-bold text-xs transition-all',
                            selected
                              ? 'bg-nest text-ink border-ink shadow-hard-xs'
                              : 'bg-surface text-ink border-ink/30',
                            isHost
                              ? 'cursor-pointer hover:border-ink active:translate-y-[2px]'
                              : 'cursor-default',
                          ].join(' ')}
                        >
                          {rounds} rodadas
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Tempo por Pergunta */}
            <div className="space-y-2.5">
              <span className="flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wide text-ink-muted">
                <Clock size={13} />
                Tempo por Pergunta
              </span>

              <div className="grid grid-cols-3 gap-2">
                {TIMER_OPTIONS.map((seconds) => {
                  const selected = room.timer_seconds === seconds;
                  return (
                    <button
                      key={seconds}
                      type="button"
                      disabled={!isHost}
                      onClick={() => handleUpdateRoom({ timer_seconds: seconds })}
                      className={[
                        'py-3 rounded-btn border-2 font-display font-extrabold text-sm transition-all',
                        selected
                          ? 'bg-sky text-white border-ink shadow-hard-xs'
                          : 'bg-surface text-ink border-ink/30',
                        isHost
                          ? 'cursor-pointer hover:border-ink active:translate-y-[2px]'
                          : 'cursor-default',
                      ].join(' ')}
                    >
                      {seconds}s
                    </button>
                  );
                })}
              </div>

              <div className="p-3 bg-sand/70 border border-ink/20 rounded-btn text-xs font-sans text-ink-muted leading-relaxed">
                Cada jogador terá <strong className="text-ink">{room.timer_seconds} segundos</strong> para escrever na lousinha antes de os galhos serem revelados.
              </div>
            </div>
          </div>

          {/* Baralho de Perguntas (local na máquina do Host) */}
          <div className="pt-3 border-t border-ink/15 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wide text-ink-muted">
                <Layers size={13} />
                Baralho de Perguntas
              </span>

              <button
                type="button"
                onClick={() => setShowDeckModal(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-btn bg-surface hover:bg-sand border border-sepia shadow-hard-xs font-display font-bold text-xs text-ink transition-all cursor-pointer touch-manipulation"
              >
                <Layers size={12} className="text-nest" />
                <span>Meus Cards ({customCount})</span>
              </button>
            </div>

            {isHost ? (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'default' as DeckMode, label: 'Padrão (200)', sub: 'Clássico' },
                      { id: 'custom' as DeckMode, label: `Meus Cards (${customCount})`, sub: 'Só os seus' },
                      { id: 'mixed' as DeckMode, label: 'Misturado', sub: 'Prioriza os seus' },
                    ] as const
                  ).map((opt) => {
                    const selected = deckMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectDeckMode(opt.id)}
                        className={[
                          'p-2 rounded-btn border-2 text-left transition-all cursor-pointer active:translate-y-[2px]',
                          selected
                            ? 'bg-nest/25 border-ink shadow-hard-xs'
                            : 'bg-surface border-ink/30 hover:border-ink',
                        ].join(' ')}
                      >
                        <span className="font-display font-bold text-xs text-ink block leading-tight">
                          {opt.label}
                        </span>
                        <span className="font-sans text-[10px] text-ink-muted font-semibold">
                          {opt.sub}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {deckMode === 'custom' && customCount < 5 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-btn bg-rebel-coral-soft border border-rebel-coral text-xs font-sans text-ink">
                    <span>
                      {customCount === 0
                        ? 'Crie pelo menos 1 card para começar usando apenas Meus Cards.'
                        : `Você tem ${customCount} ${customCount === 1 ? 'card' : 'cards'} salvos. Recomendamos pelo menos 5 perguntas.`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowDeckModal(true)}
                      className="font-display font-bold text-rebel-coral hover:underline cursor-pointer"
                    >
                      Criar cards
                    </button>
                  </div>
                )}

                {/* Pacotes Temáticos (multi-seleção quando Padrão ou Misturado) */}
                {(deckMode === 'default' || deckMode === 'mixed') && (
                  <div className="pt-1 space-y-1.5">
                    <span className="block text-[11px] font-display font-bold text-ink-muted">
                      Pacotes temáticos ativos ({activePacks.length}/{QUESTION_PACKS.length}):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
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
                              active
                                ? 'bg-nest/30 border-ink text-ink shadow-hard-xs'
                                : 'bg-sand/50 border-ink/25 text-ink-muted hover:border-ink/60',
                              isLastActive ? 'cursor-not-allowed' : '',
                            ].join(' ')}
                          >
                            {active && <Check size={11} strokeWidth={3} className="text-flow-green" />}
                            <span>{pack.shortLabel}</span>
                            <span className="text-[10px] opacity-70 tabular-nums">
                              ({PACK_COUNTS[pack.id]})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs font-sans text-ink-muted">
                O líder escolhe o baralho da partida. Você já pode montar seus próprios cards clicando em{' '}
                <strong className="text-ink">Meus Cards</strong> para usar quando criar sua sala.
              </p>
            )}
          </div>

          {/* Toggle de Rodadas Especiais */}
          <div className="pt-3 border-t border-ink/15 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wide text-ink">
                <Zap size={13} className="text-nest shrink-0" />
                Rodadas Especiais
              </span>
              <p className="text-[11px] font-sans text-ink-muted leading-snug">
                Ninho Dourado (devolve 1 pássaro), Vento Forte (12s) e Bando Dobrado (penalidade 2x).
              </p>
            </div>

            {isHost ? (
              <button
                type="button"
                role="switch"
                aria-checked={specialRoundsEnabled}
                onClick={() => {
                  playPop();
                  handleUpdateRoom({ special_rounds_enabled: !specialRoundsEnabled });
                }}
                className={[
                  'inline-flex items-center gap-2 px-3 py-1.5 rounded-full border-2 border-ink shadow-hard-xs font-display font-extrabold text-xs transition-all cursor-pointer touch-manipulation shrink-0',
                  specialRoundsEnabled
                    ? 'bg-flow-green text-white'
                    : 'bg-sand text-ink-muted',
                ].join(' ')}
              >
                <span
                  className={[
                    'w-2.5 h-2.5 rounded-full border border-ink',
                    specialRoundsEnabled ? 'bg-white' : 'bg-ink-muted/40',
                  ].join(' ')}
                />
                <span>{specialRoundsEnabled ? 'Ativadas' : 'Desativadas'}</span>
              </button>
            ) : (
              <span
                className={[
                  'px-2.5 py-1 rounded-full border border-ink font-display font-bold text-[11px] shrink-0',
                  specialRoundsEnabled
                    ? 'bg-flow-green-soft text-flow-green'
                    : 'bg-sand text-ink-muted',
                ].join(' ')}
              >
                {specialRoundsEnabled ? 'Ativadas' : 'Desativadas'}
              </span>
            )}
          </div>
        </TactileCard>

        {/* Rodapé / Botão Principal */}
        <div className="space-y-2.5 pb-6">
          {isHost ? (
            <>
              {players.length < 3 && (
                <div className="flex items-center justify-center gap-2 px-3 py-2 bg-sand border-2 border-ink/30 rounded-btn text-xs font-sans font-semibold text-ink-muted text-center">
                  <AlertCircle size={14} className="text-nest shrink-0" />
                  <span>
                    Com 3 ou mais jogadores a disputa da maioria fica bem mais divertida.
                  </span>
                </div>
              )}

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
                      ? 'Adicione cards pessoais ou troque o baralho'
                      : players.length >= 2
                      ? 'Começar Partida'
                      : 'Aguardando mais 1 jogador para liberar'}
                  </>
                )}
              </TactileButton>
            </>
          ) : (
            <motion.div
              animate={{ scale: [1, 1.015, 1] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              className="w-full py-4 px-5 bg-surface border-2 border-ink rounded-card shadow-hard flex items-center justify-center gap-2.5 text-center"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-nest border border-ink animate-pulse" />
              <span className="font-display font-bold text-sm sm:text-base text-ink">
                Aguardando o líder iniciar o voo...
              </span>
            </motion.div>
          )}
        </div>
      </main>

      {/* Mini Modal de Troca de Pássaro (sem backdrop-blur conforme DESIGN.md) */}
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
                            ? 'bg-nest/25 border-ink shadow-hard-xs'
                            : takenBy
                            ? 'bg-sand/50 border-ink/20 opacity-45 cursor-not-allowed'
                            : 'bg-surface border-ink/30 hover:border-ink hover:bg-sand/40 cursor-pointer active:translate-y-[2px]',
                        ].join(' ')}
                      >
                        <BirdAvatar birdId={bird.id} size="sm" />
                        <span className="font-display font-bold text-[10px] text-ink truncate max-w-full">
                          {bird.name}
                        </span>
                        {takenBy && (
                          <span className="px-1.5 py-0.5 bg-ink text-surface rounded text-[8px] font-sans font-bold truncate max-w-full">
                            {takenBy.name}
                          </span>
                        )}
                        {isMine && (
                          <span className="px-1.5 py-0.5 bg-flow-green text-white rounded text-[8px] font-display font-bold">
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

      {/* Modal de Baralho Pessoal */}
      <CustomDeckModal
        isOpen={showDeckModal}
        onClose={() => setShowDeckModal(false)}
      />
    </div>
  );
};
