import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Feather,
  Loader2,
  LogOut,
  Users,
  Crown,
  WifiOff,
} from 'lucide-react';
import { TactileButton } from '../components/ui/TactileButton';
import { TactileCard } from '../components/ui/TactileCard';
import { SoundToggle } from '../components/ui/SoundToggle';
import { HowToPlayButton } from '../components/ui/HowToPlayModal';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { BirdAvatar, BIRD_LIST, type BirdId } from '../components/birds/BirdAvatar';
import { LobbyView } from '../components/lobby/LobbyView';
import { AnsweringView } from '../components/game/AnsweringView';
import { GroupingView } from '../components/game/GroupingView';
import { BirdsFlyingView } from '../components/game/BirdsFlyingView';
import { FloatingReactions } from '../components/game/ReactionBar';
import { ThrowablesOverlay } from '../components/game/ThrowablesOverlay';
import { ChaosOverlay } from '../components/game/ChaosOverlay';
import {
  SpecialPhasePopup,
  type SpecialPhaseKind,
  type SpecialPhasePopupData,
} from '../components/game/SpecialPhasePopup';

const FinishedView = lazy(() =>
  import('../components/game/FinishedView').then((m) => ({ default: m.FinishedView }))
);
import { useRoomRealtime } from '../hooks/useRoomRealtime';
import { useRoundRealtime } from '../hooks/useRoundRealtime';
import { useRoomReactions, type ThrowableItem } from '../hooks/useRoomReactions';
import {
  applyPerchTumbleTransfer,
  applySeagullPenalty,
  claimHost,
  fetchMatchHistory,
  getPendingImpostorPairForRound,
  joinRoomByCodeRpc,
  leaveRoom,
  removeOfflinePlayer,
  submitAnswer,
} from '../services/gameActions';
import {
  buildDisguisedAliasMap,
  computeNextRoundShameAccessories,
  getSeagullClicksNeeded,
  pickImpostorPlayer,
  SEAGULL_DURATION_MS,
  shouldTriggerDisguisedRound,
  type PlayerMemeVisual,
} from '../utils/chaosEngine';
import { isBotPlayer, pickBotAnswer } from '../utils/bots';
import { isSuddenDeathRound } from '../utils/forbiddenWords';
import {
  canTriggerPerchTumble,
  computeFallChance,
  computeRequiredShakers,
  getPerchTargetBelow,
  getRequiredShakeEnergy,
  sortPlayersForPerchRanking,
} from '../utils/perchRanking';
import { LATE_JOIN_GROUP_ID } from '../utils/grouping';
import {
  computeCurrentMajorityStreaks,
  getPlayerStatusBadges,
} from '../utils/playerMood';
import { computeLiveTelepathyPairs } from '../utils/liveRivalry';
import { playPop } from '../utils/sound';
import { ensureAnonymousAuth, supabase } from '../lib/supabase';
import {
  getOrCreatePlayerToken,
  getSavedBird,
  getSavedNickname,
  savePlayerBird,
  savePlayerNickname,
} from '../utils/session';
import type { Answer, Player, Room, Round, RoundModifier } from '../types/game';

interface RoomPageProps {
  onActiveModifierChange?: (modifier: RoundModifier) => void;
}

export const RoomPage: React.FC<RoomPageProps> = ({ onActiveModifierChange }) => {
  const { code = '' } = useParams<{ code: string }>();
  const navigate = useNavigate();

  const [playerToken, setPlayerToken] = useState<string>(() => getOrCreatePlayerToken());
  const [authReady, setAuthReady] = useState<boolean>(false);

  // Garante sessão anônima autenticada (JWT `auth.uid()`) antes de consultar/assinar sob RLS restritivo
  useEffect(() => {
    let active = true;
    void ensureAnonymousAuth().then((uid) => {
      if (!active) return;
      if (uid) {
        setPlayerToken(uid);
      }
      setAuthReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Estado do formulário de entrada rápida (para quem chega por link compartilhado)
  const [nickname, setNickname] = useState<string>(() => getSavedNickname());
  const [selectedBird, setSelectedBird] = useState<BirdId>(() => getSavedBird());
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isSubmittingJoin, setIsSubmittingJoin] = useState(false);

  // Controle para diferenciar saída voluntária de expulsão pelo Host
  const wasMemberRef = useRef(false);
  const isLeavingVoluntarilyRef = useRef(false);
  const [wasKicked, setWasKicked] = useState(false);

  // Descobre se o jogador já está na sala (via realtime)
  const [isMemberFlag, setIsMemberFlag] = useState(false);

  const {
    room,
    players,
    previewTakenBirds,
    previewPlayersCount,
    onlineTokens,
    loading,
    notFound,
    error,
    refetch: refetchRoom,
    setRoomOptimistic,
    setPlayersOptimistic,
  } = useRoomRealtime({
    roomCode: code,
    playerToken,
    trackPresence: isMemberFlag,
    enabled: authReady,
  });

  const {
    currentRound,
    answers,
    setCurrentRoundOptimistic,
    setAnswersOptimistic,
    refetchRound,
  } = useRoundRealtime(room, isMemberFlag);

  const handleRoomOptimisticUpdate = (patch: Partial<Room>) => {
    setRoomOptimistic((curr) => (curr ? { ...curr, ...patch } : curr));
  };

  const handleAnswerSaved = useCallback((saved: Answer) => {
    setAnswersOptimistic((prev) => {
      const exists = prev.some((a) => a.id === saved.id || a.player_id === saved.player_id);
      return exists
        ? prev.map((a) =>
            a.id === saved.id || a.player_id === saved.player_id ? saved : a
          )
        : [...prev, saved];
    });
  }, [setAnswersOptimistic]);

  const currentPlayer = useMemo(
    () => players.find((p) => p.player_token === playerToken) ?? null,
    [players, playerToken]
  );

  // Propaga modificador da rodada especial ativa para a atmosfera e pássaros de fundo
  const activeSpecialModifier: RoundModifier = useMemo(() => {
    if (!room || !currentPlayer || !currentRound?.modifier) return 'normal';
    if (
      room.status === 'ANSWERING' ||
      room.status === 'GROUPING' ||
      room.status === 'BIRDS_FLYING'
    ) {
      return currentRound.modifier;
    }
    return 'normal';
  }, [room, currentPlayer, currentRound?.modifier]);

  useEffect(() => {
    onActiveModifierChange?.(activeSpecialModifier);
  }, [activeSpecialModifier, onActiveModifierChange]);

  useEffect(() => {
    return () => {
      onActiveModifierChange?.('normal');
    };
  }, [onActiveModifierChange]);

  // Bots de teste respondem automaticamente (controlado exclusivamente pelo Host)
  const botSubmittingKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!room || !currentPlayer || room.status !== 'ANSWERING' || !currentRound) return;
    if (room.host_token !== currentPlayer.player_token) return;
    if (currentRound.round_number !== room.current_round) return;

    const answeredIds = new Set(answers.map((a) => a.player_id));
    const pendingBots = players.filter(
      (p) => isBotPlayer(p) && !answeredIds.has(p.id)
    );
    if (pendingBots.length === 0) return;

    const humanAnswered = players.some(
      (p) => !isBotPlayer(p) && answeredIds.has(p.id)
    );

    const timers: number[] = [];
    pendingBots.forEach((bot, idx) => {
      const submitKey = `${currentRound.id}:${bot.id}`;
      if (botSubmittingKeysRef.current.has(submitKey)) return;

      const delayMs = humanAnswered ? 750 + idx * 500 : 3400 + idx * 1100;
      const timerId = window.setTimeout(async () => {
        if (botSubmittingKeysRef.current.has(submitKey)) return;
        botSubmittingKeysRef.current.add(submitKey);
        try {
          const botText = pickBotAnswer(
            currentRound.question_text,
            currentRound.forbidden_word,
            idx
          );
          const saved = await submitAnswer(currentRound.id, bot.id, botText, false);
          handleAnswerSaved(saved);
        } catch (err) {
          botSubmittingKeysRef.current.delete(submitKey);
          console.error('Erro na resposta automática do bot:', err);
        }
      }, delayMs);

      timers.push(timerId);
    });

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [
    room,
    currentPlayer,
    currentRound,
    players,
    answers,
    handleAnswerSaved,
  ]);

  // Streaks consecutivos na maioria e Telepatia ao vivo (1 query leve por rodada/revoada)
  const [historyRounds, setHistoryRounds] = useState<Round[]>([]);
  const [historyAnswers, setHistoryAnswers] = useState<Answer[]>([]);
  const lastHistoryFetchKeyRef = useRef<string>('');

  useEffect(() => {
    if (!room || !currentPlayer) return;
    if (room.status === 'LOBBY') {
      setHistoryRounds([]);
      setHistoryAnswers([]);
      lastHistoryFetchKeyRef.current = '';
      return;
    }

    const roundNum = currentRound?.round_number ?? room.current_round ?? 0;
    const triggerStatus = room.status === 'BIRDS_FLYING' ? 'BIRDS_FLYING' : 'ROUND';
    const fetchKey = `${room.id}:${roundNum}:${triggerStatus}`;

    if (lastHistoryFetchKeyRef.current === fetchKey) return;
    lastHistoryFetchKeyRef.current = fetchKey;

    let active = true;
    fetchMatchHistory(room.id)
      .then(({ rounds: histRounds, answers: histAnswers }) => {
        if (!active) return;
        setHistoryRounds(histRounds);
        setHistoryAnswers(histAnswers);
      })
      .catch(() => {
        // fallback silencioso se falhar a leitura do histórico
      });

    return () => {
      active = false;
    };
  }, [room?.id, room?.status, room?.current_round, currentRound?.round_number, currentPlayer?.id]);

  const playerStreaks = useMemo(
    () => computeCurrentMajorityStreaks(players, historyRounds, historyAnswers),
    [players, historyRounds, historyAnswers]
  );

  const liveTelepathyPairs = useMemo(
    () => computeLiveTelepathyPairs(players, historyRounds, historyAnswers),
    [players, historyRounds, historyAnswers]
  );

  const playerStatusBadges = useMemo(() => {
    if (!room || room.status === 'LOBBY') return {};
    return getPlayerStatusBadges(players, playerStreaks);
  }, [room, players, playerStreaks]);

  // Mantém o canal de reações/notificações ativo em todas as fases (inclusive ANSWERING para player_left)
  const socialChannelEnabled = Boolean(currentPlayer && room);

  const [armedThrowItem, setArmedThrowItem] = useState<ThrowableItem | null>(null);
  const [leftToast, setLeftToast] = useState<{ id: string; text: string } | null>(null);
  const [soloClosedInfo, setSoloClosedInfo] = useState<{
    leaverName: string | null;
    wasHost: boolean;
  } | null>(null);
  const leftToastTimerRef = useRef<number | null>(null);
  const prevPlayersRef = useRef<Player[]>([]);
  const prevHostTokenRef = useRef<string | null>(null);
  const lastLeftPlayerRef = useRef<{ name: string; wasHost: boolean } | null>(null);
  const notifiedLeftIdsRef = useRef<Set<string>>(new Set());
  const recentlyReplacedHostTokenRef = useRef<string | null>(null);

  const showPlayerLeftToast = useCallback(
    (
      leftPlayerId: string,
      leftPlayerName: string,
      options?: { wasHost?: boolean; becameNewHost?: boolean }
    ) => {
      if (!leftPlayerName || notifiedLeftIdsRef.current.has(leftPlayerId)) return;
      notifiedLeftIdsRef.current.add(leftPlayerId);
      lastLeftPlayerRef.current = {
        name: leftPlayerName,
        wasHost: Boolean(options?.wasHost),
      };
      window.setTimeout(() => {
        notifiedLeftIdsRef.current.delete(leftPlayerId);
      }, 6000);

      const text = options?.wasHost
        ? options.becameNewHost
          ? `${leftPlayerName} (líder) saiu da sala · Você agora é o líder!`
          : `${leftPlayerName} (líder) saiu da sala`
        : `${leftPlayerName} saiu da sala`;

      playPop();
      setLeftToast({
        id: `${leftPlayerId}-${Date.now()}`,
        text,
      });
      if (leftToastTimerRef.current !== null) {
        window.clearTimeout(leftToastTimerRef.current);
      }
      leftToastTimerRef.current = window.setTimeout(() => {
        setLeftToast(null);
        leftToastTimerRef.current = null;
      }, 4500);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (leftToastTimerRef.current !== null) {
        window.clearTimeout(leftToastTimerRef.current);
      }
    };
  }, []);

  // Detecta jogadores removidos da lista via Realtime/refetch (fallback mesmo sem broadcast)
  useEffect(() => {
    const prev = prevPlayersRef.current;
    const prevHostTok = prevHostTokenRef.current;
    if (prev.length > 0 && currentPlayer) {
      const currentIds = new Set(players.map((p) => p.id));
      for (const oldPlayer of prev) {
        if (oldPlayer.id !== currentPlayer.id && !currentIds.has(oldPlayer.id)) {
          const wasHost = Boolean(prevHostTok && oldPlayer.player_token === prevHostTok);
          const becameNewHost = Boolean(
            wasHost && room && room.host_token === currentPlayer.player_token
          );
          showPlayerLeftToast(oldPlayer.id, oldPlayer.name, { wasHost, becameNewHost });
        }
      }
    }
    prevPlayersRef.current = players;
    if (room?.host_token) {
      prevHostTokenRef.current = room.host_token;
    }
  }, [players, currentPlayer, room?.host_token, showPlayerLeftToast]);

  const handleBroadcastPlayerLeft = useCallback(
    (payload: { id: string; playerId: string; playerName: string }) => {
      if (currentPlayer && payload.playerId === currentPlayer.id) return;
      const departing = prevPlayersRef.current.find((p) => p.id === payload.playerId);
      const wasHost = Boolean(
        departing &&
          prevHostTokenRef.current &&
          departing.player_token === prevHostTokenRef.current
      );
      setPlayersOptimistic((prev) => prev.filter((p) => p.id !== payload.playerId));
      showPlayerLeftToast(payload.playerId, payload.playerName, { wasHost });
    },
    [currentPlayer, setPlayersOptimistic, showPlayerLeftToast]
  );

  useEffect(() => {
    if (room?.status === 'ANSWERING') {
      setArmedThrowItem(null);
    }
  }, [room?.status]);

  const {
    floatingReactions,
    sendReaction,
    isThrottled: isReactionThrottled,
    activeBirdCalls,
    sendBirdCall,
    isBirdCallThrottled,
    incomingThrows,
    sendThrow,
    isThrowThrottled,
    activeProtests,
    protestCounts,
    sendProtestBranch,
    isProtestThrottled,
    branchReactionCounts,
    floatingBranchStickers,
    sendBranchReaction,
    isBranchReactThrottled,
    podiumStamps,
    sendPodiumStamp,
    sendPlayerLeft,
    secretPool,
    submitSecretQuestion,
    perchShakeEnabled,
    setPerchShakeSetting,
    lastPerchTumbleRound,
    perchActivity,
    recentPerchTumble,
    recentPerchHold,
    isPerchShakeThrottled,
    sendPerchShake,
    broadcastPerchTumble,
    broadcastPerchHold,
    resetPerchCooldown,
    tomatoSplatteredIds,
    flowerCleansedIds,
    shameAccessories,
    broadcastShameAccessories,
    matchPearl,
    broadcastMatchPearl,
    choirBurst,
    seagullEvent,
    seagullOutcome,
    spawnSeagullEvent,
    sendSeagullClick,
    broadcastSeagullOutcome,
    activeLeaderPrank,
    prankUsedByMe,
    sendLeaderPrank,
    deferLeaderPrank,
    disguisedRoundNumber,
    broadcastDisguisedRound,
    impostorModeEnabled,
    setImpostorModeSetting,
    activeImpostorRound,
    broadcastImpostorRound,
    impostorVotes,
    sendImpostorVote,
    impostorVerdict,
    broadcastImpostorVerdict,
    resetMatchChaosState,
  } = useRoomReactions({
    roomCode: room?.code ?? null,
    enabled: socialChannelEnabled,
    roundKey: currentRound?.id ?? null,
    playerId: currentPlayer?.id,
    playerName: currentPlayer?.name,
    avatarBird: currentPlayer?.avatar_bird,
    isHost: Boolean(room && currentPlayer && room.host_token === currentPlayer.player_token),
    playersCount: players.length,
    onPlayerLeft: handleBroadcastPlayerLeft,
  });

  const [flyingFlightComplete, setFlyingFlightComplete] = useState(false);
  const [phasePopup, setPhasePopup] = useState<SpecialPhasePopupData | null>(null);
  const shownPhaseKeysRef = useRef<Set<string>>(new Set());
  const tumbledThisRoundRef = useRef<string[]>([]);
  const lastRoundInitIdRef = useRef<string | null>(null);
  const lastShameRoundRef = useRef<number | null>(null);
  const seagullTriggeredForMatchRef = useRef<boolean>(false);
  const seagullResolvingRef = useRef<boolean>(false);
  const seagullTimeoutRef = useRef<number | null>(null);
  const prevImpostorIdRef = useRef<string | null>(null);
  const prevRoomStatusRef = useRef<Room['status'] | null>(null);
  const matchRound1IdRef = useRef<string | null>(null);
  const roomStatusRef = useRef<Room['status'] | null>(room?.status ?? null);
  roomStatusRef.current = room?.status ?? null;

  // Mapa unificado de efeitos visuais de meme por jogador (molho de tomate, flor e acessórios da vergonha)
  const playerMemeVisuals = useMemo<Record<string, PlayerMemeVisual>>(() => {
    const map: Record<string, PlayerMemeVisual> = {};
    for (const p of players) {
      const tomatoSplattered = Boolean(tomatoSplatteredIds[p.id]);
      const flowerCleansed = Boolean(flowerCleansedIds[p.id]);
      const shameAccessory = shameAccessories[p.id] ?? null;
      if (tomatoSplattered || flowerCleansed || shameAccessory) {
        map[p.id] = { tomatoSplattered, flowerCleansed, shameAccessory };
      }
    }
    return map;
  }, [players, tomatoSplatteredIds, flowerCleansedIds, shameAccessories]);

  const isDisguisedRound = Boolean(
    currentRound && disguisedRoundNumber === currentRound.round_number
  );

  const disguisedAliases = useMemo(() => {
    if (!isDisguisedRound || !currentRound) return undefined;
    return buildDisguisedAliasMap(players, currentRound.round_number);
  }, [isDisguisedRound, currentRound, players]);

  // Zera cooldown dos poleiros e estado caótico ao voltar ao Lobby OU iniciar Revanche Direta (FINISHED -> ANSWERING / nova Rodada 1)
  useEffect(() => {
    const status = room?.status ?? null;
    const isRoundOne = Boolean(currentRound && currentRound.round_number === 1);
    const isDirectRematch =
      prevRoomStatusRef.current === 'FINISHED' && status === 'ANSWERING';
    const isNewMatchRoundOne =
      status === 'ANSWERING' &&
      isRoundOne &&
      Boolean(
        currentRound?.id &&
          matchRound1IdRef.current !== null &&
          matchRound1IdRef.current !== currentRound.id
      );

    if (status === 'LOBBY' || isDirectRematch || isNewMatchRoundOne) {
      resetPerchCooldown();
      resetMatchChaosState();
      tumbledThisRoundRef.current = [];
      lastRoundInitIdRef.current = null;
      lastShameRoundRef.current = null;
      shownPhaseKeysRef.current.clear();
      setPhasePopup(null);
      seagullTriggeredForMatchRef.current = false;
      seagullResolvingRef.current = false;
      prevImpostorIdRef.current = null;
      if (seagullTimeoutRef.current !== null) {
        window.clearTimeout(seagullTimeoutRef.current);
        seagullTimeoutRef.current = null;
      }
      matchRound1IdRef.current = status === 'LOBBY' ? null : (isRoundOne ? currentRound!.id : null);
    } else if (isRoundOne && currentRound?.id && matchRound1IdRef.current === null) {
      matchRound1IdRef.current = currentRound.id;
    }

    prevRoomStatusRef.current = status;
  }, [room?.status, currentRound?.id, currentRound?.round_number, resetPerchCooldown, resetMatchChaosState]);

  // Exibe pop-up explicativo automático quando iniciar uma rodada especial, Ave Impostora, Bando Disfarçado ou Morte Súbita
  useEffect(() => {
    if (!room || !currentPlayer || !currentRound || room.status !== 'ANSWERING') {
      setPhasePopup(null);
      return;
    }
    if (currentRound.round_number !== room.current_round) return;

    let kind: SpecialPhaseKind | null = null;
    const activeModifier =
      currentRound.modifier && currentRound.modifier !== 'normal'
        ? currentRound.modifier
        : null;

    if (isSuddenDeathRound(room, currentRound.round_number)) {
      kind = 'sudden_death';
    } else if (
      activeImpostorRound &&
      activeImpostorRound.roundNumber === currentRound.round_number
    ) {
      kind = 'impostor';
    } else if (isDisguisedRound) {
      kind = 'disguised';
    } else if (activeModifier) {
      kind = activeModifier;
    } else if (currentRound.author_name) {
      kind = 'secret_hat';
    }

    if (!kind) return;
    const secondaryModifier =
      activeModifier && activeModifier !== kind ? activeModifier : null;
    const key = `${currentRound.id}:${kind}`;
    if (shownPhaseKeysRef.current.has(key)) return;
    shownPhaseKeysRef.current.add(key);

    setPhasePopup({
      key,
      kind,
      forbiddenWord:
        kind === 'forbidden_word' || secondaryModifier === 'forbidden_word'
          ? currentRound.forbidden_word
          : null,
      secondaryModifier,
    });
  }, [room, currentPlayer, currentRound, activeImpostorRound, isDisguisedRound]);

  // Adia o Susto do Último Lugar caso a rodada sorteada seja Vento Forte (12s) — justo com o relógio curto!
  useEffect(() => {
    if (!room || !currentPlayer || !currentRound || !activeLeaderPrank) return;
    if (room.status !== 'ANSWERING') return;
    if (room.host_token !== currentPlayer.player_token) return;
    if (
      currentRound.modifier === 'fast_wind' &&
      activeLeaderPrank.forRoundNumber === currentRound.round_number
    ) {
      void deferLeaderPrank(currentRound.round_number + 1);
    }
  }, [room, currentPlayer, currentRound, activeLeaderPrank, deferLeaderPrank]);

  // Limpa flag de voo completo e cancela timer pendente da Gaivota Ladrã ao sair de BIRDS_FLYING
  useEffect(() => {
    if (room?.status !== 'BIRDS_FLYING') {
      setFlyingFlightComplete(false);
      if (seagullTimeoutRef.current !== null) {
        window.clearTimeout(seagullTimeoutRef.current);
        seagullTimeoutRef.current = null;
        seagullResolvingRef.current = true;
      }
    }
  }, [room?.status]);

  useEffect(() => {
    return () => {
      if (seagullTimeoutRef.current !== null) {
        window.clearTimeout(seagullTimeoutRef.current);
        seagullTimeoutRef.current = null;
      }
    };
  }, []);

  // Ao entrar numa nova rodada (ANSWERING), Host inicializa Ave Impostora ou Bando Disfarçado
  useEffect(() => {
    if (!room || !currentPlayer || !currentRound) return;
    if (room.status !== 'ANSWERING') return;
    if (room.host_token !== currentPlayer.player_token) return;
    if (lastRoundInitIdRef.current === currentRound.id) return;
    lastRoundInitIdRef.current = currentRound.id;
    tumbledThisRoundRef.current = [];

    const pendingPair = getPendingImpostorPairForRound(room.id, currentRound.round_number);
    if (pendingPair && players.length >= 3) {
      const chosen = pickImpostorPlayer(players, prevImpostorIdRef.current);
      if (chosen) {
        prevImpostorIdRef.current = chosen.id;
        void broadcastDisguisedRound(null);
        void broadcastImpostorRound({
          roundNumber: currentRound.round_number,
          impostorPlayerId: chosen.id,
          impostorName: chosen.name,
          impostorQuestionText: pendingPair.impostorText,
          majorityQuestionText: pendingPair.majorityText,
        });
        return;
      }
    }

    void broadcastImpostorRound(null);
    const shouldDisguise = shouldTriggerDisguisedRound(
      room.special_rounds_enabled !== false,
      currentRound.round_number,
      currentRound.modifier ?? 'normal'
    );
    void broadcastDisguisedRound(shouldDisguise ? currentRound.round_number : null);
  }, [
    room,
    currentPlayer,
    currentRound,
    players,
    broadcastImpostorRound,
    broadcastDisguisedRound,
  ]);

  // Atualiza placar otimista e marca "estrelinhas tontas" quando alguém cai do poleiro
  const lastHandledTumbleIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!recentPerchTumble) return;
    if (lastHandledTumbleIdRef.current === recentPerchTumble.id) return;
    lastHandledTumbleIdRef.current = recentPerchTumble.id;
    if (!tumbledThisRoundRef.current.includes(recentPerchTumble.fallenPlayerId)) {
      tumbledThisRoundRef.current.push(recentPerchTumble.fallenPlayerId);
    }
    setPlayersOptimistic((prev) =>
      prev.map((p) => {
        if (p.id === recentPerchTumble.fallenPlayerId) {
          return { ...p, birds_count: recentPerchTumble.newFallenBirds };
        }
        if (p.id === recentPerchTumble.belowPlayerId) {
          return { ...p, birds_count: recentPerchTumble.newBelowBirds };
        }
        return p;
      })
    );
    if (room && currentPlayer && room.host_token === currentPlayer.player_token) {
      void broadcastShameAccessories({
        ...shameAccessories,
        [recentPerchTumble.fallenPlayerId]: 'dizzy_stars',
      });
    }
  }, [recentPerchTumble, setPlayersOptimistic, room, currentPlayer, shameAccessories, broadcastShameAccessories]);

  // Host computa Acessórios da Vergonha para a próxima rodada ao finalizar o voo
  useEffect(() => {
    if (!room || !currentPlayer || !currentRound) return;
    if (room.status !== 'BIRDS_FLYING' || !flyingFlightComplete) return;
    if (room.host_token !== currentPlayer.player_token) return;
    if (lastShameRoundRef.current === currentRound.round_number) return;
    lastShameRoundRef.current = currentRound.round_number;

    const nextAccessories = computeNextRoundShameAccessories(
      answers,
      players,
      tumbledThisRoundRef.current
    );
    void broadcastShameAccessories(nextAccessories);
  }, [
    room,
    currentPlayer,
    currentRound,
    flyingFlightComplete,
    answers,
    players,
    broadcastShameAccessories,
  ]);

  // Host acompanha reações "Quê?!" no GROUPING para eleger a "Pérola da Partida"
  useEffect(() => {
    if (!room || !currentPlayer || !currentRound) return;
    if (room.status !== 'GROUPING') return;
    if (room.host_token !== currentPlayer.player_token) return;

    let bestGroupId: string | null = null;
    let bestCount = matchPearl?.whatCount ?? 0;

    for (const [groupId, counts] of Object.entries(branchReactionCounts)) {
      if ((counts?.what ?? 0) > bestCount) {
        bestCount = counts.what;
        bestGroupId = groupId;
      }
    }
    if (!bestGroupId) return;

    const sampleAnswer = answers.find(
      (a) => a.group_id === bestGroupId && a.raw_text && a.raw_text.trim().length > 0
    );
    if (!sampleAnswer) return;
    const author = players.find((p) => p.id === sampleAnswer.player_id);
    if (!author) return;

    void broadcastMatchPearl({
      answerText: sampleAnswer.raw_text,
      playerId: author.id,
      playerName: author.name,
      playerBird: author.avatar_bird,
      questionText: currentRound.question_text,
      whatCount: bestCount,
      roundNumber: currentRound.round_number,
    });
  }, [
    room,
    currentPlayer,
    currentRound,
    branchReactionCounts,
    answers,
    players,
    matchPearl,
    broadcastMatchPearl,
  ]);

  // Evento relâmpago (1x por partida): Gaivota Ladrã em BIRDS_FLYING (a partir da Rodada 2)
  useEffect(() => {
    if (!room || !currentPlayer || !currentRound) return;
    if (room.status !== 'BIRDS_FLYING' || !flyingFlightComplete) return;
    if (room.host_token !== currentPlayer.player_token) return;
    if (seagullTriggeredForMatchRef.current || seagullEvent) return;
    if (currentRound.round_number < 2 || players.length < 2) return;

    seagullTriggeredForMatchRef.current = true;
    const randomVictim = players[Math.floor(Math.random() * players.length)];
    if (!randomVictim) return;

    const clicksNeeded = getSeagullClicksNeeded(players.length);
    const spawnTimer = window.setTimeout(() => {
      // Alvo mantido em segredo enquanto a Gaivota voa para a sala inteira querer espantar!
      void spawnSeagullEvent(randomVictim.id, 'alguém aleatório', clicksNeeded).then((ev) => {
        seagullResolvingRef.current = false;
        if (seagullTimeoutRef.current !== null) {
          window.clearTimeout(seagullTimeoutRef.current);
        }
        seagullTimeoutRef.current = window.setTimeout(() => {
          seagullTimeoutRef.current = null;
          if (seagullResolvingRef.current || roomStatusRef.current !== 'BIRDS_FLYING') return;
          seagullResolvingRef.current = true;
          applySeagullPenalty(randomVictim)
            .then(({ newBirdsCount }) =>
              broadcastSeagullOutcome({
                seagullId: ev.id,
                scaredOff: false,
                leaderId: randomVictim.id,
                leaderName: randomVictim.name,
                newLeaderBirds: newBirdsCount,
              })
            )
            .catch(() => {
              seagullResolvingRef.current = false;
            });
        }, SEAGULL_DURATION_MS);
      });
    }, 900);

    return () => window.clearTimeout(spawnTimer);
  }, [
    room,
    currentPlayer,
    currentRound,
    flyingFlightComplete,
    seagullEvent,
    players,
    spawnSeagullEvent,
    broadcastSeagullOutcome,
  ]);

  // Host detecta quando a sala atingiu os cliques necessários para espantar a Gaivota Ladrã
  useEffect(() => {
    if (!room || !currentPlayer || !seagullEvent) return;
    if (room.host_token !== currentPlayer.player_token) return;
    if (seagullEvent.clicks < seagullEvent.clicksNeeded) return;
    if (seagullResolvingRef.current) return;

    seagullResolvingRef.current = true;
    if (seagullTimeoutRef.current !== null) {
      window.clearTimeout(seagullTimeoutRef.current);
      seagullTimeoutRef.current = null;
    }
    void broadcastSeagullOutcome({
      seagullId: seagullEvent.id,
      scaredOff: true,
      leaderId: seagullEvent.leaderId,
      leaderName: seagullEvent.leaderName,
    });
  }, [room, currentPlayer, seagullEvent, broadcastSeagullOutcome]);

  // Atualiza placar otimista se a Gaivota Ladrã escapou e largou +1 pássaro no líder
  useEffect(() => {
    if (!seagullOutcome || seagullOutcome.scaredOff) return;
    if (typeof seagullOutcome.newLeaderBirds !== 'number') return;
    setPlayersOptimistic((prev) =>
      prev.map((p) =>
        p.id === seagullOutcome.leaderId
          ? { ...p, birds_count: seagullOutcome.newLeaderBirds! }
          : p
      )
    );
  }, [seagullOutcome, setPlayersOptimistic]);

  // Resolução autoritativa pelo Host: quando >= 80% dos outros sacodem bastante um poleiro, sorteia queda!
  const lastPerchAttemptAtRef = useRef<Record<string, number>>({});
  const resolvingPerchRef = useRef<boolean>(false);

  useEffect(() => {
    if (!room || !currentPlayer || !perchShakeEnabled) return;
    if (room.host_token !== currentPlayer.player_token) return;
    if (room.status !== 'GROUPING' && room.status !== 'BIRDS_FLYING') return;
    if (resolvingPerchRef.current) return;

    const ranked = sortPlayersForPerchRanking(players);
    const requiredShakers = computeRequiredShakers(ranked.length);
    if (!requiredShakers) return;

    const minEnergy = getRequiredShakeEnergy(requiredShakers);
    const roundNumber = currentRound?.round_number ?? room.current_round ?? 1;
    const now = Date.now();

    for (let idx = 0; idx < ranked.length - 1; idx++) {
      const target = ranked[idx];
      const act = perchActivity[target.id];
      if (!act) continue;
      if (act.shakerIds.length < requiredShakers || act.shakeEnergy < minEnergy) continue;

      const allowed = canTriggerPerchTumble({
        enabled: perchShakeEnabled,
        totalPlayers: ranked.length,
        currentRoundNumber: roundNumber,
        lastTumbleRound: lastPerchTumbleRound,
        targetIndex: idx,
      });
      if (!allowed) continue;

      const lastTry = lastPerchAttemptAtRef.current[target.id] ?? 0;
      if (now - lastTry < 2200) continue;

      const below = getPerchTargetBelow(ranked, target.id);
      if (!below) continue;

      lastPerchAttemptAtRef.current[target.id] = now;
      const fallChance = computeFallChance({
        shakeEnergy: act.shakeEnergy,
        requiredShakers,
        braceCount: act.braceCount,
      });

      if (Math.random() < fallChance) {
        resolvingPerchRef.current = true;
        applyPerchTumbleTransfer(target, below)
          .then(({ fallenBirdsCount, belowBirdsCount, transferredFromBelow }) => {
            return broadcastPerchTumble({
              fallenPlayerId: target.id,
              fallenName: target.name,
              fallenBird: target.avatar_bird,
              belowPlayerId: below.id,
              belowName: below.name,
              roundNumber,
              newFallenBirds: fallenBirdsCount,
              newBelowBirds: belowBirdsCount,
              transferredFromBelow,
            });
          })
          .catch((err) => {
            console.error('Erro ao aplicar queda do poleiro:', err);
          })
          .finally(() => {
            resolvingPerchRef.current = false;
          });
      } else {
        void broadcastPerchHold(target.id, target.name);
      }
      break;
    }
  }, [
    room,
    currentPlayer,
    players,
    currentRound?.round_number,
    perchShakeEnabled,
    lastPerchTumbleRound,
    perchActivity,
    broadcastPerchTumble,
    broadcastPerchHold,
  ]);

  const onlineTokensRef = useRef<Set<string>>(onlineTokens);
  onlineTokensRef.current = onlineTokens;

  // Recuperação de Host offline: transfere liderança automaticamente após janela de reconexão (F5-safe)
  const [hostOfflineLong, setHostOfflineLong] = useState(false);
  const [isClaimingHost, setIsClaimingHost] = useState(false);
  const [claimHostError, setClaimHostError] = useState<string | null>(null);
  const autoClaimedHostTokenRef = useRef<string | null>(null);

  const isHostCurrentlyOnline = Boolean(room && onlineTokens.has(room.host_token));
  const shouldWatchHostOffline = Boolean(
    room &&
      currentPlayer &&
      players.length >= 2 &&
      room.host_token !== currentPlayer.player_token &&
      onlineTokens.has(currentPlayer.player_token) &&
      !isHostCurrentlyOnline
  );

  useEffect(() => {
    if (!shouldWatchHostOffline || !room || !currentPlayer) {
      setHostOfflineLong(false);
      setClaimHostError(null);
      autoClaimedHostTokenRef.current = null;
      return;
    }

    const offlineHostToken = room.host_token;
    const onlineHumans = players
      .filter((p) => !isBotPlayer(p) && onlineTokens.has(p.player_token))
      .sort((a, b) => new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime());

    const isDesignatedNextHost = onlineHumans[0]?.id === currentPlayer.id;
    const autoClaimDelayMs = room.status === 'LOBBY' ? 5000 : 10000;

    let autoClaimTimer: number | null = null;
    if (isDesignatedNextHost && autoClaimedHostTokenRef.current !== offlineHostToken) {
      autoClaimTimer = window.setTimeout(() => {
        if (onlineTokensRef.current.has(offlineHostToken)) return;
        autoClaimedHostTokenRef.current = offlineHostToken;
        void claimHost(room.id, currentPlayer.player_token).then((res) => {
          if (res.ok) {
            recentlyReplacedHostTokenRef.current = offlineHostToken;
            setHostOfflineLong(false);
            handleRoomOptimisticUpdate({ host_token: currentPlayer.player_token });
          } else {
            autoClaimedHostTokenRef.current = null;
          }
        });
      }, autoClaimDelayMs);
    }

    const bannerTimerId = window.setTimeout(() => {
      setHostOfflineLong(true);
    }, 10000);

    return () => {
      if (autoClaimTimer !== null) window.clearTimeout(autoClaimTimer);
      window.clearTimeout(bannerTimerId);
    };
  }, [
    shouldWatchHostOffline,
    room?.id,
    room?.status,
    room?.host_token,
    currentPlayer?.id,
    currentPlayer?.player_token,
    players,
    onlineTokens,
  ]);

  // Remoção automática por Presence (ao fechar aba/navegador/cair internet, preservando reconexão F5!)
  const offlineEvictTimersRef = useRef<Map<string, number>>(new Map());
  const seenOnlineTokensRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    onlineTokens.forEach((tok) => seenOnlineTokensRef.current.add(tok));
  }, [onlineTokens]);

  useEffect(() => {
    const timers = offlineEvictTimersRef.current;
    const isCurrentHost = Boolean(
      room && currentPlayer && room.host_token === currentPlayer.player_token
    );
    const isHostPresenceConnected = Boolean(
      currentPlayer && onlineTokens.has(currentPlayer.player_token)
    );

    if (!isCurrentHost || !isHostPresenceConnected || !room || !currentPlayer) {
      timers.forEach((tid) => window.clearTimeout(tid));
      timers.clear();
      return;
    }

    const activePlayerIds = new Set(players.map((p) => p.id));
    timers.forEach((tid, pid) => {
      if (!activePlayerIds.has(pid)) {
        window.clearTimeout(tid);
        timers.delete(pid);
      }
    });

    // Janela de tolerância: 4s no Lobby / 10s em partida (sobrevive a F5 sem perder pontos, mas limpa aba fechada rápido)
    const baseGraceMs = room.status === 'LOBBY' ? 4000 : 10000;

    for (const p of players) {
      if (p.id === currentPlayer.id || isBotPlayer(p)) continue;

      if (onlineTokens.has(p.player_token)) {
        const existingTimer = timers.get(p.id);
        if (existingTimer !== undefined) {
          window.clearTimeout(existingTimer);
          timers.delete(p.id);
        }
        continue;
      }

      if (!timers.has(p.id)) {
        const wasSeenOnline = seenOnlineTokensRef.current.has(p.player_token);
        const isDepartedHost = recentlyReplacedHostTokenRef.current === p.player_token;
        const delayMs = isDepartedHost
          ? 1500
          : wasSeenOnline
          ? baseGraceMs
          : Math.max(baseGraceMs, 8000);
        const targetId = p.id;
        const targetToken = p.player_token;
        const targetName = p.name;

        const tid = window.setTimeout(() => {
          timers.delete(targetId);
          if (onlineTokensRef.current.has(targetToken)) return;
          void removeOfflinePlayer(targetId).then((removed) => {
            if (!removed) return;
            if (recentlyReplacedHostTokenRef.current === targetToken) {
              recentlyReplacedHostTokenRef.current = null;
            }
            setPlayersOptimistic((prev) => prev.filter((item) => item.id !== targetId));
            void sendPlayerLeft({ playerId: targetId, playerName: targetName });
            showPlayerLeftToast(targetId, targetName, {
              wasHost: isDepartedHost,
              becameNewHost: isDepartedHost,
            });
          });
        }, delayMs);

        timers.set(targetId, tid);
      }
    }
  }, [
    room?.id,
    room?.status,
    room?.host_token,
    currentPlayer?.id,
    currentPlayer?.player_token,
    players,
    onlineTokens,
    setPlayersOptimistic,
    sendPlayerLeft,
    showPlayerLeftToast,
  ]);

  // Encerra a sala automaticamente se uma partida em andamento ficar com apenas 1 jogador
  useEffect(() => {
    if (loading || !room || !currentPlayer || soloClosedInfo || isLeavingVoluntarilyRef.current) {
      return;
    }
    const isActiveMatch =
      room.status === 'ANSWERING' ||
      room.status === 'GROUPING' ||
      room.status === 'BIRDS_FLYING';
    if (!isActiveMatch || players.length > 1) return;

    const lastLeft = lastLeftPlayerRef.current;
    isLeavingVoluntarilyRef.current = true;
    setSoloClosedInfo({
      leaverName: lastLeft?.name ?? null,
      wasHost: Boolean(lastLeft?.wasHost),
    });
    void leaveRoom(room, players, currentPlayer).catch(() => {
      // ignora erro de limpeza se a sala já foi removida no servidor
    });
  }, [loading, room, currentPlayer, players, soloClosedInfo]);

  useEffect(() => {
    const timers = offlineEvictTimersRef.current;
    return () => {
      timers.forEach((tid) => window.clearTimeout(tid));
      timers.clear();
    };
  }, []);

  const handleLeaveRoom = async () => {
    if (!room || !currentPlayer) {
      navigate('/', { replace: true });
      return;
    }
    isLeavingVoluntarilyRef.current = true;
    try {
      await sendPlayerLeft();
      // Pequena janela para o broadcast sair pelo WebSocket antes de desmontar o canal
      await new Promise((resolve) => window.setTimeout(resolve, 120));
      await leaveRoom(room, players, currentPlayer);
    } finally {
      navigate('/', { replace: true });
    }
  };

  const handleClaimHost = async () => {
    if (!room || !currentPlayer || isClaimingHost) return;
    setIsClaimingHost(true);
    setClaimHostError(null);

    const res = await claimHost(room.id, currentPlayer.player_token);
    if (res.ok) {
      playPop();
      setHostOfflineLong(false);
      handleRoomOptimisticUpdate({ host_token: currentPlayer.player_token });
    } else {
      setClaimHostError(res.error ?? 'Não foi possível assumir a liderança.');
    }
    setIsClaimingHost(false);
  };

  const hostOfflineBanner = (
    <>
      <AnimatePresence>
        {leftToast && (
          <motion.div
            key={leftToast.id}
            initial={{ opacity: 0, y: -16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            className="fixed top-14 left-1/2 -translate-x-1/2 z-[80] pointer-events-none px-3 max-w-[92vw]"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface border-2 border-rebel-coral shadow-hard text-xs sm:text-sm font-display font-extrabold text-ink">
              <LogOut size={14} className="text-rebel-coral shrink-0" />
              <span className="truncate">{leftToast.text}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {hostOfflineLong && shouldWatchHostOffline && (
        <motion.div
          initial={{ y: -48, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -48, opacity: 0 }}
          className="sticky top-0 z-[45] w-full bg-nest-soft border-b-2 border-ink shadow-hard-xs px-3 py-2"
        >
          <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-display font-bold text-ink">
              <WifiOff size={15} className="text-rebel-coral shrink-0" />
              <span>O líder perdeu a conexão.</span>
              {claimHostError && (
                <span className="text-[11px] font-sans font-semibold text-rebel-coral">
                  ({claimHostError})
                </span>
              )}
            </div>

            <TactileButton
              variant="primary"
              size="sm"
              onClick={handleClaimHost}
              disabled={isClaimingHost}
              className="py-1.5 px-3 text-xs"
            >
              {isClaimingHost ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  Assumindo...
                </>
              ) : (
                <>
                  <Crown size={13} />
                  Assumir liderança
                </>
              )}
            </TactileButton>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );

  // Sincroniza flag de presença e detecta expulsão
  useEffect(() => {
    if (currentPlayer) {
      wasMemberRef.current = true;
      setIsMemberFlag(true);
      setWasKicked(false);
    } else {
      setIsMemberFlag(false);
      if (wasMemberRef.current && !isLeavingVoluntarilyRef.current && !loading && room) {
        setWasKicked(true);
      }
    }
  }, [currentPlayer, loading, room]);

  // Mapa de pássaros já escolhidos na sala (inclui previewTakenBirds sob RLS restritivo antes de entrar)
  const takenBirdMap = useMemo(() => {
    const map = new Map<BirdId, Player | null>();
    previewTakenBirds.forEach((b) => map.set(b as BirdId, null));
    players.forEach((p) => map.set(p.avatar_bird, p));
    return map;
  }, [players, previewTakenBirds]);

  const effectivePlayersCount = Math.max(players.length, previewPlayersCount);

  // Se o pássaro selecionado no modal rápido já foi pego, sugere automaticamente o próximo livre
  useEffect(() => {
    if (currentPlayer) return;
    if (takenBirdMap.has(selectedBird)) {
      const nextFree = BIRD_LIST.find((b) => !takenBirdMap.has(b.id));
      if (nextFree) {
        setSelectedBird(nextFree.id);
      }
    }
  }, [takenBirdMap, selectedBird, currentPlayer]);

  const handleQuickJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !supabase || isSubmittingJoin) return;

    setJoinError(null);
    const trimmedName = nickname.trim();
    if (trimmedName.length < 2) {
      setJoinError('Digite um apelido com pelo menos 2 letras.');
      return;
    }
    if (trimmedName.length > 16) {
      setJoinError('O apelido pode ter no máximo 16 caracteres.');
      return;
    }

    setIsSubmittingJoin(true);
    try {
      const birdDef = BIRD_LIST.find((b) => b.id === selectedBird) ?? BIRD_LIST[0];

      // 1) Tenta entrada atômica via RPC SECURITY DEFINER (funciona sob RLS restritivo e valida pontuação no servidor)
      const rpcJoin = await joinRoomByCodeRpc({
        code: room.code,
        name: trimmedName,
        avatarBird: selectedBird,
        color: birdDef.bgColor,
      });

      if (rpcJoin.ok) {
        savePlayerNickname(trimmedName);
        savePlayerBird(selectedBird);
        setIsMemberFlag(true);
        setPlayersOptimistic((prev) =>
          prev.some((p) => p.id === rpcJoin.player.id) ? prev : [...prev, rpcJoin.player]
        );
        await refetchRoom();
        await refetchRound();
        return;
      }

      if (!rpcJoin.rpcUnavailable) {
        if (rpcJoin.code === 'BIRD_TAKEN') {
          await refetchRoom();
          const freeBird = BIRD_LIST.find((b) => b.id !== selectedBird && !takenBirdMap.has(b.id));
          if (freeBird) {
            setSelectedBird(freeBird.id);
            setJoinError(
              `${rpcJoin.birdOwner ?? 'Outro jogador'} acabou de pegar esse pássaro. Selecionamos ${freeBird.name}, é só confirmar!`
            );
          } else {
            setJoinError(rpcJoin.error);
          }
          return;
        }
        setJoinError(rpcJoin.error);
        return;
      }

      // 2) Fallback pré-migração: fluxo direto quando a RPC ainda não foi instalada no Supabase
      // Consulta estado fresco do banco para tratar condições de corrida
      const { data: freshRoom, error: roomErr } = await supabase
        .from('rooms')
        .select('*')
        .eq('id', room.id)
        .maybeSingle();

      if (roomErr) throw roomErr;
      if (!freshRoom) {
        setJoinError('Essa sala não existe mais.');
        return;
      }
      if (freshRoom.status === 'FINISHED') {
        setJoinError('Essa partida já terminou.');
        return;
      }

      const { data: freshPlayersData, error: playersErr } = await supabase
        .from('players')
        .select('*')
        .eq('room_id', room.id)
        .order('joined_at', { ascending: true });

      if (playersErr) throw playersErr;

      const freshPlayers = (freshPlayersData ?? []) as Player[];

      // Já entrou antes (clique duplo ou outra aba com mesmo token)
      const alreadyIn = freshPlayers.find((p) => p.player_token === playerToken);
      if (alreadyIn) {
        setPlayersOptimistic(freshPlayers);
        return;
      }

      if (freshPlayers.length >= room.max_players) {
        setPlayersOptimistic(freshPlayers);
        setJoinError(`Essa sala já está lotada (${freshPlayers.length}/${room.max_players}).`);
        return;
      }

      // Verifica colisão de pássaro em tempo real
      const birdOwner = freshPlayers.find((p) => p.avatar_bird === selectedBird);
      if (birdOwner) {
        setPlayersOptimistic(freshPlayers);
        const freeBird = BIRD_LIST.find(
          (b) => !freshPlayers.some((p) => p.avatar_bird === b.id)
        );
        if (freeBird) {
          setSelectedBird(freeBird.id);
          setJoinError(
            `${birdOwner.name} acabou de pegar esse pássaro. Selecionamos ${freeBird.name}, é só confirmar!`
          );
        } else {
          setJoinError('Todos os pássaros já foram escolhidos nessa sala.');
        }
        return;
      }

      // Pontuação inicial justa para entrada com partida em andamento
      const isFreshRoundOneAnswering =
        freshRoom.status === 'ANSWERING' && (freshRoom.current_round ?? 0) <= 1;
      const initialBirdsCount =
        freshRoom.status === 'LOBBY' || isFreshRoundOneAnswering
          ? 0
          : Math.max(0, ...freshPlayers.map((p) => p.birds_count));

      const { data: insertedPlayer, error: insertErr } = await supabase
        .from('players')
        .insert({
          room_id: room.id,
          player_token: playerToken,
          name: trimmedName,
          avatar_bird: selectedBird,
          color: birdDef.bgColor,
          birds_count: initialBirdsCount,
          is_connected: true,
        })
        .select('*')
        .single();

      if (insertErr) {
        if (insertErr.code === '23505') {
          const { data: reloaded } = await supabase
            .from('players')
            .select('*')
            .eq('room_id', room.id)
            .order('joined_at', { ascending: true });
          if (reloaded) setPlayersOptimistic(reloaded as Player[]);
          return;
        }
        throw insertErr;
      }

      // Se entrou em GROUPING ou BIRDS_FLYING, marca __LATE_JOIN__ na rodada ativa (0 pássaros, sem timeout)
      if (
        insertedPlayer &&
        (freshRoom.status === 'GROUPING' || freshRoom.status === 'BIRDS_FLYING')
      ) {
        let activeRoundId = currentRound?.id ?? null;
        if (!activeRoundId) {
          const { data: latestRound } = await supabase
            .from('rounds')
            .select('id')
            .eq('room_id', room.id)
            .order('round_number', { ascending: false })
            .order('ends_at', { ascending: false, nullsFirst: false })
            .limit(1)
            .maybeSingle();
          activeRoundId = latestRound?.id ?? null;
        }

        if (activeRoundId) {
          const { data: lateMarker } = await supabase
            .from('answers')
            .upsert(
              {
                round_id: activeRoundId,
                player_id: (insertedPlayer as Player).id,
                raw_text: LATE_JOIN_GROUP_ID,
                group_id: LATE_JOIN_GROUP_ID,
                birds_received: 0,
                submitted_at: new Date().toISOString(),
              },
              { onConflict: 'round_id,player_id' }
            )
            .select('*')
            .single();

          if (lateMarker) {
            handleAnswerSaved(lateMarker as Answer);
          }
        }
      }

      savePlayerNickname(trimmedName);
      savePlayerBird(selectedBird);

      if (insertedPlayer) {
        setPlayersOptimistic((prev) => {
          const typed = insertedPlayer as Player;
          return prev.some((p) => p.id === typed.id) ? prev : [...prev, typed];
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro inesperado ao entrar.';
      setJoinError(`Não foi possível entrar na sala: ${msg}`);
    } finally {
      setIsSubmittingJoin(false);
    }
  };

  // --- 1. Carregando ---
  if (loading) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center px-4 gap-3">
        <TactileCard className="p-6 flex flex-col items-center gap-3 max-w-xs w-full text-center">
          <Loader2 size={28} className="animate-spin text-nest" />
          <p className="font-display font-bold text-base text-ink">
            Encontrando o bando {code.toUpperCase()}...
          </p>
        </TactileCard>
      </div>
    );
  }

  // --- 1.5. Partida encerrada porque só restou 1 jogador na sala ---
  if (soloClosedInfo) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-4">
        <TactileCard className="p-6 max-w-sm w-full text-center space-y-4">
          <div className="mx-auto">
            <BirdAvatar birdId="coruja" size="lg" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display font-extrabold text-2xl text-ink">
              Sala encerrada
            </h2>
            <p className="text-sm font-sans text-ink-muted leading-relaxed">
              {soloClosedInfo.leaverName ? (
                <>
                  <strong className="text-ink">
                    {soloClosedInfo.leaverName}
                    {soloClosedInfo.wasHost ? ' (líder)' : ''}
                  </strong>{' '}
                  saiu da sala e só restou você na partida. Como não dá para continuar sozinho, o bando foi encerrado.
                </>
              ) : (
                <>
                  Só restou você na partida. Como não dá para continuar sozinho, a sala foi encerrada automaticamente.
                </>
              )}
            </p>
          </div>
          <TactileButton variant="primary" fullWidth onClick={() => navigate('/', { replace: true })}>
            <ArrowLeft size={16} />
            Voltar para a Home
          </TactileButton>
        </TactileCard>
      </div>
    );
  }

  // --- 2. Erro de configuração / rede ---
  if (error) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-4">
        <TactileCard className="p-6 max-w-sm w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-rebel-coral-soft border-2 border-ink mx-auto flex items-center justify-center">
            <AlertCircle size={24} className="text-rebel-coral" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display font-extrabold text-xl text-ink">Ops! Algo deu errado</h2>
            <p className="text-xs font-sans text-ink-muted leading-relaxed">{error}</p>
          </div>
          <TactileButton variant="primary" fullWidth onClick={() => navigate('/')}>
            <ArrowLeft size={16} />
            Voltar à Tela Inicial
          </TactileButton>
        </TactileCard>
      </div>
    );
  }

  // --- 3. Sala não encontrada ou encerrada ---
  if (notFound || !room) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-4">
        <TactileCard className="p-6 max-w-sm w-full text-center space-y-4">
          <div className="mx-auto">
            <BirdAvatar birdId="coruja" size="lg" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display font-extrabold text-2xl text-ink">Sala não encontrada</h2>
            <p className="text-sm font-sans text-ink-muted">
              O código <strong className="text-ink">{code.toUpperCase()}</strong> não existe ou o bando já se desfez.
            </p>
          </div>
          <TactileButton variant="primary" fullWidth onClick={() => navigate('/')}>
            <ArrowLeft size={16} />
            Voltar para a Home
          </TactileButton>
        </TactileCard>
      </div>
    );
  }

  // --- 4. Expulso pelo Host ---
  if (wasKicked && !currentPlayer) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-4">
        <TactileCard className="p-6 max-w-sm w-full text-center space-y-4">
          <div className="mx-auto">
            <BirdAvatar birdId="pombo" size="lg" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display font-extrabold text-2xl text-ink">
              Você saiu do galho
            </h2>
            <p className="text-sm font-sans text-ink-muted">
              O líder da sala <strong>{room.code}</strong> removeu você do lobby.
            </p>
          </div>
          <TactileButton variant="primary" fullWidth onClick={() => navigate('/')}>
            <ArrowLeft size={16} />
            Voltar para a Home
          </TactileButton>
        </TactileCard>
      </div>
    );
  }

  // --- 5. Jogador JÁ ESTÁ na sala (reconexão F5 ou entrou agora) ---
  if (currentPlayer) {
    if (room.status === 'LOBBY') {
      return (
        <>
          {hostOfflineBanner}
          <LobbyView
            room={room}
            players={players}
            currentPlayer={currentPlayer}
            onlineTokens={onlineTokens}
            onSendBirdCall={sendBirdCall}
            isBirdCallThrottled={isBirdCallThrottled}
            armedThrowItem={armedThrowItem}
            onSelectThrowItem={setArmedThrowItem}
            onThrowItem={sendThrow}
            isThrowThrottled={isThrowThrottled}
            secretPool={secretPool}
            onSubmitSecretQuestion={submitSecretQuestion}
            perchShakeEnabled={perchShakeEnabled}
            onTogglePerchShake={(next) => {
              void setPerchShakeSetting(next);
            }}
            impostorModeEnabled={impostorModeEnabled}
            onToggleImpostorMode={(next) => {
              void setImpostorModeSetting(next);
            }}
            playerMemeVisuals={playerMemeVisuals}
            onLeaveRoom={handleLeaveRoom}
            setRoomOptimistic={setRoomOptimistic}
            setPlayersOptimistic={setPlayersOptimistic}
          />
          <ThrowablesOverlay
            throws={incomingThrows}
            activeBirdCalls={activeBirdCalls}
          />
          <ChaosOverlay
            seagullEvent={seagullEvent}
            seagullOutcome={seagullOutcome}
            onClickSeagull={() => void sendSeagullClick()}
            choirBurst={choirBurst}
          />
        </>
      );
    }

    if (room.status === 'ANSWERING') {
      return (
        <>
          {hostOfflineBanner}
          <AnsweringView
            room={room}
            players={players}
            currentPlayer={currentPlayer}
            currentRound={currentRound}
            answers={answers}
            onlineTokens={onlineTokens}
            playerStatusBadges={playerStatusBadges}
            playerMemeVisuals={playerMemeVisuals}
            activeLeaderPrank={activeLeaderPrank}
            activeImpostorRound={activeImpostorRound}
            isDisguisedRound={isDisguisedRound}
            onAnswerSaved={handleAnswerSaved}
            onAllInUsed={() => {
              setPlayersOptimistic((prev) =>
                prev.map((p) =>
                  p.id === currentPlayer.id ? { ...p, all_in_used: true } : p
                )
              );
            }}
            onLeaveRoom={handleLeaveRoom}
            onQuestionSwapped={() => {
              if (activeImpostorRound) {
                void broadcastImpostorRound(null);
              }
            }}
            onRoundOptimisticUpdate={setCurrentRoundOptimistic}
            onRoomOptimisticUpdate={handleRoomOptimisticUpdate}
          />
          <SpecialPhasePopup phase={phasePopup} onClose={() => setPhasePopup(null)} />
        </>
      );
    }

    if (room.status === 'GROUPING') {
      return (
        <>
          {hostOfflineBanner}
          <GroupingView
            room={room}
            players={players}
            currentPlayer={currentPlayer}
            currentRound={currentRound}
            answers={answers}
            playerStatusBadges={playerStatusBadges}
            onSendBirdCall={sendBirdCall}
            isBirdCallThrottled={isBirdCallThrottled}
            armedThrowItem={armedThrowItem}
            onSelectThrowItem={setArmedThrowItem}
            onThrowItem={sendThrow}
            isThrowThrottled={isThrowThrottled}
            activeProtests={activeProtests}
            protestCounts={protestCounts}
            onProtestBranch={sendProtestBranch}
            isProtestThrottled={isProtestThrottled}
            branchReactionCounts={branchReactionCounts}
            floatingBranchStickers={floatingBranchStickers}
            onSendBranchReaction={sendBranchReaction}
            isBranchReactThrottled={isBranchReactThrottled}
            perchShakeEnabled={perchShakeEnabled}
            lastPerchTumbleRound={lastPerchTumbleRound}
            perchActivity={perchActivity}
            recentPerchTumble={recentPerchTumble}
            recentPerchHold={recentPerchHold}
            isPerchShakeThrottled={isPerchShakeThrottled}
            onShakePerch={(targetId, kind) => {
              void sendPerchShake(targetId, kind);
            }}
            isDisguisedRound={isDisguisedRound}
            disguisedAliases={disguisedAliases}
            activeImpostorRound={activeImpostorRound}
            impostorVotes={impostorVotes}
            onSendImpostorVote={(roundNum, suspectId, accusation) => {
              void sendImpostorVote(roundNum, suspectId, accusation);
            }}
            onBroadcastImpostorVerdict={broadcastImpostorVerdict}
            playerMemeVisuals={playerMemeVisuals}
            onLeaveRoom={handleLeaveRoom}
            onAnswersOptimisticUpdate={setAnswersOptimistic}
            onRoomOptimisticUpdate={handleRoomOptimisticUpdate}
          />
          <FloatingReactions reactions={floatingReactions} />
          <ThrowablesOverlay
            throws={incomingThrows}
            activeBirdCalls={activeBirdCalls}
          />
          <ChaosOverlay
            seagullEvent={seagullEvent}
            seagullOutcome={seagullOutcome}
            onClickSeagull={() => void sendSeagullClick()}
            choirBurst={choirBurst}
          />
        </>
      );
    }

    if (room.status === 'BIRDS_FLYING') {
      return (
        <>
          {hostOfflineBanner}
          <BirdsFlyingView
            room={room}
            players={players}
            currentPlayer={currentPlayer}
            currentRound={currentRound}
            answers={answers}
            onlineTokens={onlineTokens}
            playerStatusBadges={playerStatusBadges}
            liveTelepathyPairs={liveTelepathyPairs}
            onSendReaction={sendReaction}
            isReactionThrottled={isReactionThrottled}
            onSendBirdCall={sendBirdCall}
            isBirdCallThrottled={isBirdCallThrottled}
            armedThrowItem={armedThrowItem}
            onSelectThrowItem={setArmedThrowItem}
            onThrowItem={sendThrow}
            isThrowThrottled={isThrowThrottled}
            perchShakeEnabled={perchShakeEnabled}
            lastPerchTumbleRound={lastPerchTumbleRound}
            perchActivity={perchActivity}
            recentPerchTumble={recentPerchTumble}
            recentPerchHold={recentPerchHold}
            isPerchShakeThrottled={isPerchShakeThrottled}
            onShakePerch={(targetId, kind) => {
              void sendPerchShake(targetId, kind);
            }}
            playerMemeVisuals={playerMemeVisuals}
            wasDisguisedRound={isDisguisedRound}
            activeImpostorRound={activeImpostorRound}
            impostorVerdict={impostorVerdict}
            prankUsedByMe={prankUsedByMe}
            activeLeaderPrank={activeLeaderPrank}
            onSendLeaderPrank={(targetId, forRoundNumber) => {
              void sendLeaderPrank(targetId, forRoundNumber);
            }}
            onFlightCompleteChange={setFlyingFlightComplete}
            onLeaveRoom={handleLeaveRoom}
            onRoomOptimisticUpdate={handleRoomOptimisticUpdate}
          />
          <FloatingReactions reactions={floatingReactions} />
          <ThrowablesOverlay
            throws={incomingThrows}
            activeBirdCalls={activeBirdCalls}
          />
          <ChaosOverlay
            seagullEvent={seagullEvent}
            seagullOutcome={seagullOutcome}
            onClickSeagull={() => void sendSeagullClick()}
            choirBurst={choirBurst}
          />
        </>
      );
    }

    return (
      <>
        {hostOfflineBanner}
        <Suspense
          fallback={
            <div className="min-h-[100dvh] flex items-center justify-center px-4">
              <TactileCard className="p-6 max-w-xs w-full flex flex-col items-center gap-3 text-center">
                <Loader2 size={26} className="animate-spin text-nest" />
                <p className="font-display font-bold text-sm text-ink">
                  Montando o Pódio Final...
                </p>
              </TactileCard>
            </div>
          }
        >
          <FinishedView
            room={room}
            players={players}
            currentPlayer={currentPlayer}
            onSendReaction={sendReaction}
            isReactionThrottled={isReactionThrottled}
            onSendBirdCall={sendBirdCall}
            isBirdCallThrottled={isBirdCallThrottled}
            armedThrowItem={armedThrowItem}
            onSelectThrowItem={setArmedThrowItem}
            onThrowItem={sendThrow}
            isThrowThrottled={isThrowThrottled}
            podiumStamps={podiumStamps}
            onAddPodiumStamp={sendPodiumStamp}
            matchPearl={matchPearl}
            onLeaveRoom={handleLeaveRoom}
            onRoomOptimisticUpdate={handleRoomOptimisticUpdate}
            onPlayersOptimisticUpdate={setPlayersOptimistic}
          />
        </Suspense>
        <FloatingReactions reactions={floatingReactions} />
        <ThrowablesOverlay
          throws={incomingThrows}
          activeBirdCalls={activeBirdCalls}
        />
        <ChaosOverlay
          seagullEvent={seagullEvent}
          seagullOutcome={seagullOutcome}
          onClickSeagull={() => void sendSeagullClick()}
          choirBurst={choirBurst}
        />
      </>
    );
  }

  // Novo jogador via link direto: bloqueia apenas se a partida terminou ou a sala lotou
  if (room.status === 'FINISHED') {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-4">
        <TactileCard className="p-6 max-w-sm w-full text-center space-y-4">
          <div className="mx-auto">
            <BirdAvatar birdId="arara" size="lg" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display font-extrabold text-2xl text-ink">
              Essa partida já terminou
            </h2>
            <p className="text-sm font-sans text-ink-muted">
              A partida da sala <strong>{room.code}</strong> já chegou ao pódio final. Aguarde a revanche ou crie uma nova sala!
            </p>
          </div>
          <TactileButton variant="primary" fullWidth onClick={() => navigate('/')}>
            <ArrowLeft size={16} />
            Voltar para a Home
          </TactileButton>
        </TactileCard>
      </div>
    );
  }

  if (effectivePlayersCount >= room.max_players) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-4">
        <TactileCard className="p-6 max-w-sm w-full text-center space-y-4">
          <div className="mx-auto">
            <BirdAvatar birdId="flamingo" size="lg" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display font-extrabold text-2xl text-ink">
              Sala lotada ({effectivePlayersCount}/{room.max_players})
            </h2>
            <p className="text-sm font-sans text-ink-muted">
              Todos os 12 galhos da sala <strong>{room.code}</strong> já estão ocupados.
            </p>
          </div>
          <TactileButton variant="primary" fullWidth onClick={() => navigate('/')}>
            <ArrowLeft size={16} />
            Voltar para a Home
          </TactileButton>
        </TactileCard>
      </div>
    );
  }

  // --- 7. Card de Entrada Rápida via link compartilhado ---
  const selectedDef = BIRD_LIST.find((b) => b.id === selectedBird);

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center px-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-ink-muted hover:text-ink transition-colors cursor-pointer touch-manipulation"
          >
            <ArrowLeft size={14} />
            Voltar à Home
          </button>

          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-surface border-2 border-ink rounded-full shadow-hard-xs text-xs font-display font-bold text-ink">
              <Users size={13} />
              {effectivePlayersCount} / {room.max_players} no bando
            </span>
            <ThemeToggle />
            <HowToPlayButton />
            <SoundToggle />
          </div>
        </div>

        <TactileCard className="p-5 sm:p-6 space-y-4" size="lg">
          <div className="text-center space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 bg-nest border-2 border-ink rounded-full text-xs font-display font-extrabold tracking-widest text-ink">
              <Feather size={12} />
              SALA {room.code}
            </div>
            <h1 className="font-display font-extrabold text-2xl text-ink pt-1">
              Entrar no Bando
            </h1>
            <p className="text-xs font-sans text-ink-muted">
              Escolha seu apelido e um pássaro livre para pousar na mesa.
            </p>
            {room.status !== 'LOBBY' && (
              <div className="mt-2 px-3 py-2 bg-nest-soft border-2 border-ink rounded-btn text-xs font-display font-bold text-ink">
                Partida em andamento (Rodada {Math.max(1, room.current_round)}). Você já pode entrar no bando!
              </div>
            )}
          </div>

          <form onSubmit={handleQuickJoin} className="space-y-4">
            {/* Apelido */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="quick-join-nickname"
                  className="text-xs font-display font-bold uppercase tracking-wide text-ink"
                >
                  Seu Apelido
                </label>
                <span className="text-[11px] font-sans text-ink-muted tabular-nums">
                  {nickname.trim().length}/16
                </span>
              </div>
              <input
                id="quick-join-nickname"
                type="text"
                autoFocus
                value={nickname}
                maxLength={16}
                onChange={(e) => {
                  setNickname(e.target.value);
                  if (joinError) setJoinError(null);
                }}
                placeholder="Seu nome na mesa"
                className="w-full px-4 py-3 font-sans font-bold text-base text-ink bg-sand border-2 border-ink rounded-btn outline-none placeholder:font-sans placeholder:font-medium placeholder:text-base placeholder:text-ink-muted focus:ring-2 focus:ring-nest focus:ring-offset-1"
              />
            </div>

            {/* Grade de 12 pássaros com indisponíveis marcados */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-display font-bold uppercase tracking-wide text-ink">
                  Escolha seu Pássaro
                </label>
                {selectedDef && !takenBirdMap.has(selectedBird) && (
                  <span className="text-xs font-display font-bold text-sky">
                    {selectedDef.name}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-4 gap-2">
                {BIRD_LIST.map((bird) => {
                  const owner = takenBirdMap.get(bird.id);
                  const isTaken = takenBirdMap.has(bird.id);
                  const isSelected = !isTaken && selectedBird === bird.id;

                  return (
                    <button
                      key={bird.id}
                      type="button"
                      disabled={isTaken}
                      onClick={() => {
                        setSelectedBird(bird.id);
                        if (joinError) setJoinError(null);
                      }}
                      className={[
                        'relative flex flex-col items-center gap-0.5 p-1.5 rounded-btn border-2 transition-all touch-manipulation',
                        isTaken
                          ? 'bg-sand/50 border-ink/20 opacity-45 cursor-not-allowed'
                          : isSelected
                          ? 'bg-nest/25 border-ink shadow-hard-xs cursor-pointer'
                          : 'bg-surface border-ink/25 hover:border-ink cursor-pointer active:scale-95',
                      ].join(' ')}
                    >
                      <BirdAvatar birdId={bird.id} size="sm" />
                      <span className="text-[11px] leading-tight font-display font-semibold text-ink whitespace-nowrap">
                        {bird.name}
                      </span>
                      {isTaken && (
                        <span className="px-1.5 py-0.5 bg-ink text-surface rounded text-[8px] font-sans font-bold truncate max-w-full">
                          {owner?.name ?? 'Em uso'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {joinError && (
              <div className="flex items-start gap-2 p-3 bg-rebel-coral-soft border-2 border-rebel-coral rounded-btn text-xs font-sans font-semibold text-ink">
                <AlertCircle size={15} className="text-rebel-coral shrink-0 mt-0.5" />
                <span>{joinError}</span>
              </div>
            )}

            <TactileButton
              type="submit"
              variant="success"
              size="lg"
              fullWidth
              disabled={isSubmittingJoin || takenBirdMap.has(selectedBird)}
            >
              {isSubmittingJoin ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Entrando no bando...
                </>
              ) : room.status !== 'LOBBY' ? (
                'Entrar na Partida'
              ) : (
                'Entrar no Lobby'
              )}
            </TactileButton>
          </form>
        </TactileCard>
      </motion.div>
    </div>
  );
};
