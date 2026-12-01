import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Home,
  Loader2,
  Maximize2,
  Minimize2,
  Tv,
  Volume2,
} from 'lucide-react';
import { TactileButton } from '../components/ui/TactileButton';
import { TactileCard } from '../components/ui/TactileCard';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { SoundToggle } from '../components/ui/SoundToggle';
import { BirdAvatar } from '../components/birds/BirdAvatar';
import { FloatingReactions } from '../components/game/ReactionBar';
import { ThrowablesOverlay } from '../components/game/ThrowablesOverlay';
import { TvLobbyView } from '../components/tv/TvLobbyView';
import { TvAnsweringView } from '../components/tv/TvAnsweringView';
import { TvGroupingView } from '../components/tv/TvGroupingView';
import { TvBirdsFlyingView } from '../components/tv/TvBirdsFlyingView';
import { TvFinishedView } from '../components/tv/TvFinishedView';
import { useRoomRealtime } from '../hooks/useRoomRealtime';
import { useRoundRealtime } from '../hooks/useRoundRealtime';
import { useRoomReactions } from '../hooks/useRoomReactions';
import { fetchMatchHistory } from '../services/gameActions';
import {
  computeCurrentMajorityStreaks,
  getPlayerStatusBadges,
} from '../utils/playerMood';
import { calculateMatchAwards } from '../utils/awards';
import { computeLiveTelepathyPairs } from '../utils/liveRivalry';
import { getSavedPlayerToken } from '../utils/session';
import {
  isAudioContextRunning,
  isSoundMuted,
  playPop,
  subscribeSoundMute,
  unlockAudioManually,
} from '../utils/sound';
import type { Answer, Round } from '../types/game';

/**
 * Modo Telão / TV (/telao/:code):
 * 100% espectador (read-only) — nunca insere em `players`, nunca altera `host_token`
 * e nunca grava no banco de dados.
 */
export const TvRoomPage: React.FC = () => {
  const { code = '' } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  const cameFromRoom = Boolean(
    (location.state as { fromRoom?: boolean } | null)?.fromRoom
  );
  const savedPlayerToken = useMemo(() => getSavedPlayerToken(), []);

  const spectatorToken = useMemo(
    () => `tv-spectator-${Math.random().toString(36).slice(2, 8)}`,
    []
  );

  // trackPresence: false garante que o Telão nunca ocupe vaga ou apareça no Presence
  const { room, players, onlineTokens, loading, notFound, error } = useRoomRealtime({
    roomCode: code,
    playerToken: spectatorToken,
    trackPresence: false,
  });

  const { currentRound, answers } = useRoundRealtime(room);

  // Recebe todos os eventos Broadcast em modo espectador (sem playerId)
  const {
    floatingReactions,
    activeBirdCalls,
    incomingThrows,
    activeProtests,
    protestCounts,
    branchReactionCounts,
    floatingBranchStickers,
    secretPool,
  } = useRoomReactions({
    roomCode: room?.code ?? null,
    enabled: Boolean(room),
    roundKey: currentRound?.id ?? null,
    isHost: false,
  });

  // Histórico leve para streaks vivos (coroa/nuvem/aura) e prêmios do Pódio Final
  const [historyRounds, setHistoryRounds] = useState<Round[]>([]);
  const [historyAnswers, setHistoryAnswers] = useState<Answer[]>([]);
  const lastFetchKeyRef = useRef<string>('');

  useEffect(() => {
    if (!room) return;
    if (room.status === 'LOBBY') {
      setHistoryRounds([]);
      setHistoryAnswers([]);
      lastFetchKeyRef.current = '';
      return;
    }

    const roundNum = currentRound?.round_number ?? room.current_round ?? 0;
    const key = `${room.id}:${room.status}:${roundNum}`;
    if (lastFetchKeyRef.current === key) return;
    lastFetchKeyRef.current = key;

    let active = true;
    fetchMatchHistory(room.id)
      .then(({ rounds: r, answers: a }) => {
        if (!active) return;
        setHistoryRounds(r);
        setHistoryAnswers(a);
      })
      .catch(() => {
        // fallback silencioso
      });

    return () => {
      active = false;
    };
  }, [room?.id, room?.status, room?.current_round, currentRound?.round_number]);

  const playerStreaks = useMemo(
    () => computeCurrentMajorityStreaks(players, historyRounds, historyAnswers),
    [players, historyRounds, historyAnswers]
  );

  const playerStatusBadges = useMemo(() => {
    if (!room || room.status === 'LOBBY') return {};
    return getPlayerStatusBadges(players, playerStreaks);
  }, [room, players, playerStreaks]);

  const awardsResult = useMemo(
    () => calculateMatchAwards(players, historyRounds, historyAnswers),
    [players, historyRounds, historyAnswers]
  );

  const liveTelepathyPairs = useMemo(
    () => computeLiveTelepathyPairs(players, historyRounds, historyAnswers),
    [players, historyRounds, historyAnswers]
  );

  // Detecta se o usuário já possui sessão/participação ativa nesta sala
  const hasPlayerSessionInRoom = useMemo(() => {
    if (!room || !savedPlayerToken) return false;
    if (room.host_token === savedPlayerToken) return true;
    return players.some((p) => p.player_token === savedPlayerToken);
  }, [room, players, savedPlayerToken]);

  const handleReturnToRoom = () => {
    if (!room) {
      navigate('/');
      return;
    }
    if (room.status === 'FINISHED' && !hasPlayerSessionInRoom && !cameFromRoom) {
      navigate('/');
      return;
    }
    navigate(`/sala/${room.code}`);
  };

  // Desbloqueio explícito de áudio do navegador no Telão
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() => isAudioContextRunning());
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());

  useEffect(() => {
    return subscribeSoundMute((m) => setMuted(m));
  }, []);

  useEffect(() => {
    const checkUnlock = () => {
      if (isAudioContextRunning()) {
        setAudioUnlocked(true);
      }
    };
    window.addEventListener('pointerdown', checkUnlock, { passive: true });
    return () => window.removeEventListener('pointerdown', checkUnlock);
  }, []);

  const handleUnlockAudio = async () => {
    const ok = await unlockAudioManually();
    if (ok) {
      setAudioUnlocked(true);
      playPop();
    } else {
      setAudioUnlocked(true);
    }
  };

  // Controle de Tela Cheia (Fullscreen API com fallback seguro)
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // ignora silenciosamente se o navegador bloquear fullscreen
    }
  };

  // --- Carregando ---
  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-6">
        <TactileCard className="p-8 flex flex-col items-center gap-4 max-w-sm w-full text-center">
          <Loader2 size={32} className="animate-spin text-nest" />
          <p className="font-display font-extrabold text-xl text-ink">
            Conectando Telão na sala {code.toUpperCase()}...
          </p>
        </TactileCard>
      </div>
    );
  }

  // --- Erro ---
  if (error) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-6">
        <TactileCard className="p-8 max-w-md w-full text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-rebel-coral-soft border-2 border-ink mx-auto flex items-center justify-center">
            <AlertCircle size={28} className="text-rebel-coral" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display font-extrabold text-2xl text-ink">
              Erro ao conectar Telão
            </h2>
            <p className="text-sm font-sans text-ink-muted">{error}</p>
          </div>
          <TactileButton variant="primary" fullWidth onClick={() => navigate('/')}>
            <ArrowLeft size={16} />
            Voltar à Tela Inicial
          </TactileButton>
        </TactileCard>
      </div>
    );
  }

  // --- Sala inexistente ou encerrada ---
  if (notFound || !room) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-6">
        <TactileCard className="p-8 max-w-md w-full text-center space-y-4">
          <div className="mx-auto">
            <BirdAvatar birdId="coruja" size="xl" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display font-extrabold text-2xl text-ink">
              Sala {code.toUpperCase()} não encontrada ou encerrada
            </h2>
            <p className="text-sm font-sans text-ink-muted">
              Confira o código de 4 letras no celular do líder e tente abrir o Telão novamente.
            </p>
          </div>
          <TactileButton variant="primary" fullWidth onClick={() => navigate('/')}>
            <ArrowLeft size={16} />
            Voltar à Tela Inicial
          </TactileButton>
        </TactileCard>
      </div>
    );
  }

  return (
    <div className="relative min-h-[100dvh] bg-paper overflow-x-hidden">
      {/* Selo discreto no canto superior esquerdo */}
      <div className="fixed top-3 left-3 z-40 inline-flex items-center gap-1.5 px-3 h-9 rounded-btn bg-surface/90 border-[1.5px] border-sepia shadow-hard-xs font-display font-extrabold text-xs text-ink">
        <Tv size={14} className="text-sky shrink-0" />
        <span>Telão</span>
        <span className="text-ink-muted">|</span>
        <span className="tracking-widest">{room.code}</span>
      </div>

      {/* Banner flutuante de desbloqueio de áudio (some automaticamente ao clicar) */}
      <AnimatePresence>
        {!audioUnlocked && !muted && (
          <motion.div
            initial={{ y: -24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -24, opacity: 0 }}
            className="fixed top-3 left-1/2 -translate-x-1/2 z-50"
          >
            <button
              type="button"
              onClick={handleUnlockAudio}
              className="inline-flex items-center gap-2 px-4 h-9 rounded-full bg-nest text-[#262322] border-2 border-ink shadow-hard font-display font-extrabold text-xs sm:text-sm cursor-pointer hover:scale-[1.02] active:translate-y-[1px] transition-transform whitespace-nowrap"
            >
              <Volume2 size={15} strokeWidth={2.6} />
              <span>Clique para ativar o som do Telão</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Barra discreta no canto superior direito: Tema + Som + Tela Cheia + Voltar à Sala + Início */}
      <div className="fixed top-3 right-3 z-40 flex items-center gap-1.5">
        <ThemeToggle />
        <SoundToggle />
        <button
          type="button"
          onClick={handleToggleFullscreen}
          title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
          aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
          className="inline-flex items-center justify-center w-9 h-9 rounded-btn bg-surface hover:bg-sand text-ink border-[1.5px] border-sepia shadow-hard-xs active:translate-y-[2px] active:shadow-none transition-all cursor-pointer"
        >
          {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
        <button
          type="button"
          onClick={handleReturnToRoom}
          title={
            hasPlayerSessionInRoom || cameFromRoom
              ? 'Voltar para sua sala mantendo seu jogador'
              : `Ir para a sala ${room.code}`
          }
          aria-label="Voltar à Sala"
          className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-btn bg-surface hover:bg-sand text-ink border-[1.5px] border-sepia shadow-hard-xs active:translate-y-[2px] active:shadow-none font-display font-bold text-xs transition-all cursor-pointer"
        >
          <ArrowLeft size={14} className="shrink-0" />
          <span className="hidden sm:inline">Voltar à Sala</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/')}
          title="Voltar ao Início"
          aria-label="Voltar ao Início"
          className="inline-flex items-center justify-center w-9 h-9 rounded-btn bg-surface hover:bg-sand text-ink-muted hover:text-ink border-[1.5px] border-sepia shadow-hard-xs active:translate-y-[2px] active:shadow-none transition-all cursor-pointer"
        >
          <Home size={15} />
        </button>
      </div>

      {/* Roteamento interno por fase da sala */}
      {room.status === 'LOBBY' && (
        <TvLobbyView
          room={room}
          players={players}
          onlineTokens={onlineTokens}
          secretPool={secretPool}
        />
      )}

      {room.status === 'ANSWERING' && (
        <TvAnsweringView
          room={room}
          players={players}
          currentRound={currentRound}
          answers={answers}
          playerStatusBadges={playerStatusBadges}
        />
      )}

      {room.status === 'GROUPING' && (
        <TvGroupingView
          room={room}
          players={players}
          currentRound={currentRound}
          answers={answers}
          playerStatusBadges={playerStatusBadges}
          activeProtests={activeProtests}
          protestCounts={protestCounts}
          branchReactionCounts={branchReactionCounts}
          floatingBranchStickers={floatingBranchStickers}
        />
      )}

      {room.status === 'BIRDS_FLYING' && (
        <TvBirdsFlyingView
          room={room}
          players={players}
          currentRound={currentRound}
          answers={answers}
          onlineTokens={onlineTokens}
          playerStatusBadges={playerStatusBadges}
          liveTelepathyPairs={liveTelepathyPairs}
        />
      )}

      {room.status === 'FINISHED' && (
        <TvFinishedView
          room={room}
          result={awardsResult}
          totalRounds={historyRounds.length || room.current_round}
        />
      )}

      {/* Camadas vivas globais: reações flutuantes + tomates/flores/cantos */}
      <FloatingReactions reactions={floatingReactions} />
      <ThrowablesOverlay
        throws={incomingThrows}
        activeBirdCalls={activeBirdCalls}
      />
    </div>
  );
};
