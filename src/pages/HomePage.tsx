import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  ArrowRight,
  Trophy,
  Feather,
  Wind,
  AlertCircle,
  Loader2,
  Tv,
  Volume2,
  Check,
  X,
} from 'lucide-react';
import { TactileButton } from '../components/ui/TactileButton';
import { TactileCard } from '../components/ui/TactileCard';
import { SoundToggle } from '../components/ui/SoundToggle';
import { HowToPlayButton } from '../components/ui/HowToPlayModal';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { FlightDiaryButton } from '../components/ui/FlightDiaryModal';
import { BIRD_LIST, type BirdId } from '../components/birds/BirdAvatar';

const CustomDeckModal = lazy(() =>
  import('../components/ui/CustomDeckModal').then((m) => ({
    default: m.CustomDeckModal,
  }))
);
import { STANDARD_QUESTIONS } from '../data/questions';
import { supabase, isSupabaseConfigured, supabaseConfigError } from '../lib/supabase';
import { BIRD_CALL_LABELS, playBirdCall, playPop } from '../utils/sound';
import {
  decodeDeckFromParam,
  getCustomQuestions,
  getSavedPreferredDeckMode,
  importSharedDeckTexts,
  setRoomDeckMode,
  setSavedPreferredDeckMode,
  subscribeCustomQuestions,
  type DeckMode,
} from '../utils/customQuestions';
import {
  generateRoomCode,
  getOrCreatePlayerToken,
  getSavedBird,
  getSavedNickname,
  normalizeRoomCode,
  savePlayerBird,
  savePlayerNickname,
} from '../utils/session';
import type { Room } from '../types/game';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();

  const [nickname, setNickname] = useState<string>(() => getSavedNickname());
  const [selectedBird, setSelectedBird] = useState<BirdId>(() => getSavedBird());
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);

  // Animação e balãozinho do canto do pássaro ao clicar no retrato
  const [callBubbleText, setCallBubbleText] = useState<string | null>(null);
  const [callPulseKey, setCallPulseKey] = useState(0);
  const callTimerRef = useRef<number | null>(null);

  // Baralho local pessoal + importação via link ?deck=...
  const [customCount, setCustomCount] = useState<number>(() => getCustomQuestions().length);
  const [deckMode, setDeckMode] = useState<DeckMode>(() => getSavedPreferredDeckMode());
  const [isDeckModalOpen, setIsDeckModalOpen] = useState(false);
  const [sharedDeckPreview, setSharedDeckPreview] = useState<string[] | null>(null);
  const [sharedDeckNotice, setSharedDeckNotice] = useState<string | null>(null);

  useEffect(() => {
    return subscribeCustomQuestions(() => {
      setCustomCount(getCustomQuestions().length);
    });
  }, []);

  // Detecta baralho compartilhado via URL (?deck=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const rawDeck = params.get('deck');
    if (!rawDeck) return;

    const decoded = decodeDeckFromParam(rawDeck);
    if (decoded.length > 0) {
      setSharedDeckPreview(decoded);
    }

    params.delete('deck');
    const cleanSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
  }, []);

  const handleConfirmImportSharedDeck = () => {
    if (!sharedDeckPreview || sharedDeckPreview.length === 0) return;
    const res = importSharedDeckTexts(sharedDeckPreview);
    playPop();
    setSharedDeckPreview(null);
    if (res.importedCount > 0) {
      setDeckMode('mixed');
      setSavedPreferredDeckMode('mixed');
      setSharedDeckNotice(
        `${res.importedCount} ${res.importedCount === 1 ? 'card importado' : 'cards importados'} para Meus Cards!`
      );
    } else {
      setSharedDeckNotice('Todos os cards desse link já estavam salvos em Meus Cards.');
    }
    window.setTimeout(() => setSharedDeckNotice(null), 4000);
  };

  useEffect(() => {
    return () => {
      if (callTimerRef.current !== null) {
        window.clearTimeout(callTimerRef.current);
      }
    };
  }, []);

  const handleSelectBird = (birdId: BirdId) => {
    setSelectedBird(birdId);
    if (callTimerRef.current !== null) {
      window.clearTimeout(callTimerRef.current);
      callTimerRef.current = null;
    }
    setCallBubbleText(null);
  };

  const handlePreviewBirdCall = () => {
    playBirdCall(selectedBird);
    setCallPulseKey((k) => k + 1);
    setCallBubbleText(BIRD_CALL_LABELS[selectedBird] ?? 'Piu!');
    if (callTimerRef.current !== null) {
      window.clearTimeout(callTimerRef.current);
    }
    callTimerRef.current = window.setTimeout(() => {
      setCallBubbleText(null);
      callTimerRef.current = null;
    }, 1450);
  };

  const handleSelectDeckMode = (mode: DeckMode) => {
    setDeckMode(mode);
    setSavedPreferredDeckMode(mode);
    playPop();
    if (errorMsg) setErrorMsg(null);
  };

  const isCustomDeckBlocked = deckMode === 'custom' && customCount === 0;
  const selectedBirdDef = BIRD_LIST.find((b) => b.id === selectedBird) ?? BIRD_LIST[0];

  const validateNickname = (): string | null => {
    const trimmed = nickname.trim();
    if (trimmed.length < 2) {
      return 'Digite um apelido com pelo menos 2 letras.';
    }
    if (trimmed.length > 16) {
      return 'O apelido pode ter no máximo 16 caracteres.';
    }
    return null;
  };

  const handleCreateRoom = async () => {
    setErrorMsg(null);

    if (!isSupabaseConfigured || !supabase) {
      setErrorMsg(supabaseConfigError ?? 'Supabase não configurado.');
      return;
    }

    const nickErr = validateNickname();
    if (nickErr) {
      setErrorMsg(nickErr);
      return;
    }

    setIsCreating(true);
    try {
      const playerToken = getOrCreatePlayerToken();
      const trimmedName = nickname.trim();
      savePlayerNickname(trimmedName);
      savePlayerBird(selectedBird);

      // Gera código único verificando colisão na tabela rooms
      let createdRoom: Room | null = null;
      for (let attempt = 0; attempt < 6; attempt++) {
        const candidateCode = generateRoomCode(4);

        const { data: existing } = await supabase
          .from('rooms')
          .select('id')
          .eq('code', candidateCode)
          .maybeSingle();

        if (existing) continue;

        const { data: insertedRoom, error: roomErr } = await supabase
          .from('rooms')
          .insert({
            code: candidateCode,
            host_token: playerToken,
            status: 'LOBBY',
            mode: 'POOL',
            max_players: 12,
            birds_pool: 50,
            total_rounds: 10,
            current_round: 0,
            timer_seconds: 45,
            special_rounds_enabled: true,
          })
          .select('*')
          .single();

        if (!roomErr && insertedRoom) {
          createdRoom = insertedRoom as Room;
          break;
        }

        // Se houve colisão concorrente no unique(code), tenta outro código
        if (roomErr?.code !== '23505') {
          throw roomErr;
        }
      }

      if (!createdRoom) {
        setErrorMsg('Não conseguimos gerar um código livre agora. Tente novamente.');
        return;
      }

      const { error: playerErr } = await supabase.from('players').insert({
        room_id: createdRoom.id,
        player_token: playerToken,
        name: trimmedName,
        avatar_bird: selectedBird,
        color: selectedBirdDef.bgColor,
        birds_count: 0,
        is_connected: true,
      });

      if (playerErr) {
        // Limpa sala órfã se falhou ao inserir o criador
        await supabase.from('rooms').delete().eq('id', createdRoom.id);
        throw playerErr;
      }

      setRoomDeckMode(createdRoom.code, deckMode);
      navigate(`/sala/${createdRoom.code}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao criar a sala.';
      setErrorMsg(`Erro ao criar sala: ${message}`);
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinRoom = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);

    if (!isSupabaseConfigured || !supabase) {
      setErrorMsg(supabaseConfigError ?? 'Supabase não configurado.');
      return;
    }

    const code = normalizeRoomCode(roomCodeInput);
    if (code.length < 4) {
      setErrorMsg('Digite o código completo de 4 caracteres da sala.');
      return;
    }

    // Salva preferências caso o usuário já tenha preenchido antes de entrar
    if (nickname.trim().length >= 2) {
      savePlayerNickname(nickname.trim());
    }
    savePlayerBird(selectedBird);

    setIsJoining(true);
    try {
      const playerToken = getOrCreatePlayerToken();

      const { data: roomData, error: roomErr } = await supabase
        .from('rooms')
        .select('*')
        .eq('code', code)
        .maybeSingle();

      if (roomErr) {
        throw roomErr;
      }

      if (!roomData) {
        setErrorMsg('Sala não encontrada. Confira o código e tente novamente.');
        return;
      }

      const targetRoom = roomData as Room;

      const { data: playersData, error: playersErr } = await supabase
        .from('players')
        .select('id, player_token')
        .eq('room_id', targetRoom.id);

      if (playersErr) {
        throw playersErr;
      }

      const existingPlayers = playersData ?? [];
      const isAlreadyMember = existingPlayers.some((p) => p.player_token === playerToken);

      if (!isAlreadyMember) {
        if (targetRoom.status === 'FINISHED') {
          setErrorMsg('Essa partida já terminou.');
          return;
        }
        if (existingPlayers.length >= targetRoom.max_players) {
          setErrorMsg(`Essa sala já está lotada (${existingPlayers.length}/${targetRoom.max_players}).`);
          return;
        }
      }

      navigate(`/sala/${targetRoom.code}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao buscar a sala.';
      setErrorMsg(`Não foi possível entrar: ${message}`);
    } finally {
      setIsJoining(false);
    }
  };

  const handleOpenTvMode = () => {
    setErrorMsg(null);
    const code = normalizeRoomCode(roomCodeInput);
    if (code.length < 4) {
      setErrorMsg('Digite o código completo de 4 caracteres para abrir o Telão.');
      return;
    }
    navigate(`/telao/${code}`);
  };

  return (
    <div className="relative min-h-[100dvh] [@media(min-width:768px)_and_(min-height:700px)]:h-[100dvh] flex flex-col justify-between px-3 py-2 sm:px-6 sm:py-3 overflow-x-hidden">
      {/* Barra superior limpa e simétrica (apenas utilitários à direita) */}
      <header className="w-full max-w-[920px] mx-auto flex justify-end items-center gap-1 sm:gap-1.5 shrink-0 relative z-20">
        <ThemeToggle />
        <FlightDiaryButton />
        <HowToPlayButton />
        <SoundToggle />
      </header>

      {/* Miolo centralizado: Cabeçalho + Card principal + Pílula de regras */}
      <main className="flex-1 flex flex-col items-center justify-center gap-2 sm:gap-3 w-full py-1">
        {/* Logo ilustrada com Bem-te-vi em aquarela pousado no título */}
        <motion.div
          initial={{ y: -10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 220, damping: 22 }}
          className="flex flex-col items-center gap-0.5 pt-6 sm:pt-8 shrink-0"
        >
          <div className="relative inline-block text-center">
            <img
              src="/art/bem-te-vi.webp"
              alt="Bem-te-vi pousado no título"
              draggable={false}
              className="absolute -top-7 -right-4 sm:-top-9 sm:-right-5 w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 object-contain pointer-events-none z-10 rotate-6 drop-shadow-[0_4px_6px_rgba(90,74,66,0.2)]"
            />
            <h1 className="font-display font-extrabold text-[34px] sm:text-5xl text-ink tracking-tight leading-none">
              Segue o{' '}
              <span className="relative inline-block text-nest drop-shadow-[0_2px_0_#5A4A42]">
                Bando
              </span>
            </h1>
          </div>
          <p className="text-ink-muted font-sans text-xs sm:text-sm text-center leading-tight">
            Pense igual à maioria. Quem foge leva{' '}
            <strong className="text-rebel-coral">pássaros pra casa</strong>.
          </p>
        </motion.div>

        {/* Aviso amigável se Supabase não estiver configurado */}
        {!isSupabaseConfigured && (
          <div className="w-full max-w-[440px] md:max-w-[840px] lg:max-w-[920px] bg-rebel-coral-soft border-2 border-ink rounded-card shadow-hard p-2.5 flex items-start gap-2.5 text-xs text-ink">
            <AlertCircle size={17} className="text-rebel-coral shrink-0 mt-0.5" />
            <p className="font-sans leading-relaxed">{supabaseConfigError}</p>
          </div>
        )}

        {/* Card principal: 1 coluna compacta no mobile e 2 colunas equilibradas no desktop */}
        <TactileCard
          className="w-full max-w-[440px] md:max-w-[840px] lg:max-w-[920px] p-3.5 sm:p-5 md:p-5 lg:p-6"
          size="md"
        >
          <div className="flex flex-col gap-2.5 sm:gap-3 md:grid md:grid-cols-[340px_1fr] md:gap-6 md:items-center">
            {/* COLUNA ESQUERDA (Desktop): Identidade -> Criar Sala + Baralho -> Entrar
                No mobile, usa display:contents para manter Identidade -> Vitrine -> Ações */}
            <div className="contents md:flex md:flex-col md:gap-3">
              {/* 1. Card de Identidade Unificado (Retrato clicável + Nome + Apelido) */}
              <div className="order-1 home-identity-card rounded-2xl border-[1.5px] p-2.5 md:p-3 space-y-2 md:space-y-2.5">
                {/* Retrato clicável no Desktop (toca canto + pulinho + balãozinho) */}
                <button
                  type="button"
                  onClick={handlePreviewBirdCall}
                  title={`Clique para ouvir ${selectedBirdDef.name}`}
                  className="hidden md:flex w-full items-center gap-3 text-left rounded-xl p-1 -m-1 hover:bg-surface/45 transition-colors cursor-pointer group"
                >
                  <div className="relative w-20 h-20 lg:w-[88px] lg:h-[88px] shrink-0 flex items-center justify-center rounded-2xl home-bird-halo">
                    <motion.div
                      key={`${selectedBirdDef.id}-${callPulseKey}`}
                      initial={{ y: 6, scale: 0.92, rotate: -3 }}
                      animate={
                        callPulseKey > 0
                          ? { y: [0, -10, 0], scale: [1, 1.1, 1], rotate: [0, -6, 4, 0] }
                          : { y: [6, -3, 0], scale: [0.92, 1.04, 1], rotate: [-3, 2, 0] }
                      }
                      transition={{ type: 'spring', stiffness: 420, damping: 16 }}
                      className="w-full h-full flex items-center justify-center"
                    >
                      <img
                        src={`/art/${selectedBirdDef.id}.webp`}
                        alt={selectedBirdDef.name}
                        draggable={false}
                        className="w-full h-full object-contain drop-shadow-[0_5px_9px_rgba(90,74,66,0.22)] group-hover:scale-105 transition-transform"
                      />
                    </motion.div>

                    {/* Balãozinho com onomatopeia do canto */}
                    <AnimatePresence>
                      {callBubbleText && (
                        <motion.span
                          key={`bubble-${callPulseKey}`}
                          initial={{ opacity: 0, y: 6, scale: 0.78 }}
                          animate={{ opacity: 1, y: -4, scale: 1 }}
                          exit={{ opacity: 0, y: -12, scale: 0.85 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                          className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-surface border-[1.5px] border-ink shadow-hard-xs font-display font-extrabold text-[11px] text-ink whitespace-nowrap z-20 pointer-events-none"
                        >
                          {callBubbleText}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>

                  <div className="min-w-0 flex-1">
                    <span className="block text-[10px] font-display font-bold uppercase tracking-wider text-ink-muted">
                      Seu Pássaro
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-display font-extrabold text-xl lg:text-2xl text-ink leading-tight truncate">
                        {selectedBirdDef.name}
                      </span>
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-surface/85 border border-sepia/35 text-ink-muted group-hover:text-ink group-hover:border-sepia transition-colors shrink-0">
                        <Volume2 size={12} />
                      </span>
                    </div>
                    <span className="block text-[11px] font-sans text-ink-muted mt-0.5">
                      Toque no pássaro para ouvir o canto
                    </span>
                  </div>
                </button>

                {/* Campo: Seu Apelido integrado no mesmo bloco */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="home-nickname"
                      className="block text-[11px] font-display font-bold text-ink uppercase tracking-wide"
                    >
                      Seu Apelido
                    </label>
                    <span className="text-[11px] font-sans text-ink-muted tabular-nums">
                      {nickname.trim().length}/16
                    </span>
                  </div>
                  <input
                    id="home-nickname"
                    type="text"
                    value={nickname}
                    maxLength={16}
                    onChange={(e) => {
                      setNickname(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Como a galera te chama?"
                    className="w-full h-10 px-3 font-hand text-xl text-ink bg-surface border-2 border-ink rounded-btn outline-none placeholder:font-sans placeholder:text-sm placeholder:text-ink-muted focus:ring-2 focus:ring-nest focus:ring-offset-1 transition-all"
                  />
                </div>
              </div>

              {/* Mensagem de erro tátil */}
              {errorMsg && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="order-3 md:order-none flex items-start gap-2 p-2 bg-rebel-coral-soft border-2 border-rebel-coral rounded-btn text-xs font-sans font-semibold text-ink"
                >
                  <AlertCircle size={15} className="text-rebel-coral shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </motion.div>
              )}

              {sharedDeckNotice && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="order-3 md:order-none flex items-center gap-2 p-2 bg-flow-green-soft border-2 border-flow-green rounded-btn text-xs font-display font-bold text-flow-green"
                >
                  <Check size={14} strokeWidth={3} className="shrink-0" />
                  <span>{sharedDeckNotice}</span>
                </motion.div>
              )}

              {/* 2. Criar Sala + Baralho & 3. Entrar em uma Sala */}
              <div className="order-4 md:order-none space-y-2.5">
                {/* Bloco Criar Nova Sala + Seletor de Baralho integrado */}
                <div className="space-y-2">
                  <TactileButton
                    variant="primary"
                    size="md"
                    fullWidth
                    className="h-11 py-0"
                    onClick={handleCreateRoom}
                    disabled={isCreating || isJoining || !isSupabaseConfigured || isCustomDeckBlocked}
                  >
                    {isCreating ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Criando Sala...
                      </>
                    ) : (
                      <>
                        <Users size={16} />
                        Criar Nova Sala
                      </>
                    )}
                  </TactileButton>

                  {/* Seletor de Baralho + link discreto para Meus Cards */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-display font-bold uppercase tracking-wide text-ink-muted">
                        Baralho da partida
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsDeckModalOpen(true)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sand/70 hover:bg-sand border border-sepia/35 font-display font-bold text-[11px] text-ink transition-colors cursor-pointer touch-manipulation"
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

                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'default' as DeckMode, label: `Padrão (${STANDARD_QUESTIONS.length})` },
                          { id: 'custom' as DeckMode, label: `Meus (${customCount})` },
                          { id: 'mixed' as DeckMode, label: 'Misturado' },
                        ] as const
                      ).map((opt) => {
                        const active = deckMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSelectDeckMode(opt.id)}
                            className={[
                              'py-1.5 px-1 rounded-btn border-[1.5px] font-display font-bold text-[10px] sm:text-[11px] leading-tight transition-all cursor-pointer touch-manipulation whitespace-nowrap',
                              active ? 'lobby-pill-selected' : 'lobby-pill-idle',
                            ].join(' ')}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {deckMode === 'custom' && customCount < 5 && (
                      <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-rebel-coral-soft/80 border border-rebel-coral/50 text-[11px] font-sans text-ink">
                        <span className="truncate">
                          {customCount === 0
                            ? 'Adicione cards para jogar só com os seus.'
                            : `Só ${customCount} ${customCount === 1 ? 'card' : 'cards'} (ideal: 5+).`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsDeckModalOpen(true)}
                          className="font-display font-bold text-rebel-coral hover:underline shrink-0 cursor-pointer"
                        >
                          Criar cards
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Divisor */}
                <div className="flex items-center gap-2 text-[10px] font-display font-bold uppercase text-ink-muted">
                  <div className="h-[1.5px] flex-1 bg-ink/15" />
                  <span>ou entre em uma sala</span>
                  <div className="h-[1.5px] flex-1 bg-ink/15" />
                </div>

                {/* 3. Entrar com Código confortável + Modo Telão abaixo sem espremer */}
                <div className="space-y-1.5">
                  <form onSubmit={handleJoinRoom} className="flex gap-2">
                    <input
                      type="text"
                      value={roomCodeInput}
                      onChange={(e) => {
                        setRoomCodeInput(normalizeRoomCode(e.target.value));
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="K7X2"
                      maxLength={4}
                      aria-label="Código da sala"
                      className="w-28 sm:w-32 h-10 px-2.5 font-display font-extrabold text-base tracking-[0.18em] text-ink text-center bg-sand border-2 border-ink rounded-btn outline-none uppercase placeholder:text-ink-muted/60 focus:ring-2 focus:ring-sky focus:ring-offset-1 shrink-0"
                    />
                    <TactileButton
                      type="submit"
                      variant="secondary"
                      size="md"
                      fullWidth
                      className="h-10 py-0 px-3"
                      disabled={roomCodeInput.length < 4 || isJoining || isCreating || !isSupabaseConfigured}
                    >
                      {isJoining ? (
                        <>
                          <Loader2 size={15} className="animate-spin" />
                          <span>...</span>
                        </>
                      ) : (
                        <>
                          <ArrowRight size={15} />
                          <span>Entrar</span>
                        </>
                      )}
                    </TactileButton>
                  </form>

                  <button
                    type="button"
                    onClick={handleOpenTvMode}
                    disabled={isJoining || isCreating || !isSupabaseConfigured}
                    className={[
                      'w-full h-8 px-3 rounded-btn border flex items-center justify-center gap-1.5 font-display font-bold text-[11px] transition-all cursor-pointer touch-manipulation',
                      roomCodeInput.length === 4
                        ? 'bg-sand/85 hover:bg-sand border-sepia/55 text-ink'
                        : 'bg-sand/40 hover:bg-sand/70 border-sepia/25 text-ink-muted hover:text-ink',
                    ].join(' ')}
                  >
                    <Tv size={13} className="text-sky shrink-0" />
                    <span>Abrir código no Modo Telão (TV)</span>
                  </button>
                </div>
              </div>
            </div>

            {/* COLUNA DIREITA (Desktop) / MEIO (Mobile): Vitrine 4x3 das 12 Aves */}
            <div className="order-2 md:order-none space-y-1.5 md:space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-display font-bold text-ink uppercase tracking-wide">
                  Escolha seu pássaro
                </label>

                {/* Selo compacto clicável da ave escolhida (Mobile — toca o canto ao clicar!) */}
                <div className="relative md:hidden">
                  <button
                    type="button"
                    onClick={handlePreviewBirdCall}
                    className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sand border border-sepia/35 active:scale-95 transition-transform cursor-pointer"
                  >
                    <img
                      src={`/art/${selectedBirdDef.id}.webp`}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="w-5 h-5 object-contain"
                    />
                    <span className="text-xs font-display font-bold text-ink leading-none">
                      {selectedBirdDef.name}
                    </span>
                    <Volume2 size={11} className="text-ink-muted shrink-0" />
                  </button>

                  <AnimatePresence>
                    {callBubbleText && (
                      <motion.span
                        key={`mob-bubble-${callPulseKey}`}
                        initial={{ opacity: 0, y: 4, scale: 0.8 }}
                        animate={{ opacity: 1, y: -6, scale: 1 }}
                        exit={{ opacity: 0, y: -12, scale: 0.85 }}
                        className="absolute -top-6 right-0 px-2 py-0.5 rounded-full bg-surface border-[1.5px] border-ink shadow-hard-xs font-display font-extrabold text-[10px] text-ink whitespace-nowrap z-20 pointer-events-none"
                      >
                        {callBubbleText}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5 md:gap-2">
                {BIRD_LIST.map((bird) => {
                  const isSelected = selectedBird === bird.id;
                  return (
                    <motion.button
                      type="button"
                      key={bird.id}
                      whileTap={{ scale: 0.94 }}
                      onClick={() => handleSelectBird(bird.id)}
                      title={bird.name}
                      aria-pressed={isSelected}
                      className={[
                        'group flex flex-col items-center justify-center gap-0.5 md:gap-1 p-1 md:p-1.5 rounded-xl md:rounded-2xl transition-all cursor-pointer touch-manipulation',
                        isSelected
                          ? 'border-2 home-bird-selected'
                          : 'border-[1.5px] home-bird-idle',
                      ].join(' ')}
                    >
                      <div
                        className={[
                          'w-11 h-11 sm:w-14 sm:h-14 md:w-16 md:h-16 lg:w-[68px] lg:h-[68px] rounded-xl flex items-center justify-center transition-transform duration-150 group-hover:scale-105',
                          isSelected ? 'home-bird-halo' : '',
                        ].join(' ')}
                      >
                        <img
                          src={`/art/${bird.id}.webp`}
                          alt={bird.name}
                          draggable={false}
                          loading="eager"
                          className="w-full h-full object-contain scale-[1.06] drop-shadow-[0_2px_4px_rgba(90,74,66,0.16)]"
                        />
                      </div>
                      <span
                        className={[
                          'text-[11px] md:text-xs font-display leading-tight text-ink whitespace-nowrap',
                          isSelected ? 'font-extrabold' : 'font-semibold',
                        ].join(' ')}
                      >
                        {bird.name}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </div>
        </TactileCard>

        {/* Pílula horizontal compacta das regras em linha única */}
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.16 }}
          className="bg-surface/90 border border-sepia/30 rounded-full px-3.5 py-1.5 shadow-sm flex items-center justify-center gap-2.5 sm:gap-5 text-[11px] sm:text-xs font-display font-bold text-ink shrink-0"
        >
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Trophy size={13} className="text-flow-green shrink-0" />
            <span>Maioria:</span>
            <span className="text-flow-green font-extrabold">0</span>
          </span>

          <span className="h-3.5 w-px bg-sepia/25 shrink-0" aria-hidden="true" />

          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Feather size={13} className="text-nest shrink-0" />
            <span>Minoria:</span>
            <span className="text-amber-600 font-extrabold">+1</span>
          </span>

          <span className="h-3.5 w-px bg-sepia/25 shrink-0" aria-hidden="true" />

          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Wind size={13} className="text-rebel-coral shrink-0" />
            <span>Único:</span>
            <span className="text-rebel-coral font-extrabold">+2</span>
          </span>
        </motion.div>
      </main>

      {/* Equilíbrio vertical discreto em relação à barra superior */}
      <div className="h-1 shrink-0 hidden md:block" aria-hidden="true" />

      {/* Modal de Baralho Pessoal (carregado sob demanda) */}
      {isDeckModalOpen && (
        <Suspense fallback={null}>
          <CustomDeckModal
            isOpen={isDeckModalOpen}
            onClose={() => setIsDeckModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Modal de Confirmação de Importação de Baralho Compartilhado (?deck=...) */}
      <AnimatePresence>
        {sharedDeckPreview && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSharedDeckPreview(null)}
            className="fixed inset-0 z-[85] bg-ink/55 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="shared-deck-title"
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
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-btn bg-sand border border-sepia/45 flex items-center justify-center shrink-0 p-1">
                      <img
                        src="/art/icon-deck.webp"
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div>
                      <h3
                        id="shared-deck-title"
                        className="font-display font-extrabold text-lg text-ink leading-tight"
                      >
                        Baralho Compartilhado
                      </h3>
                      <p className="text-xs font-sans text-ink-muted">
                        Alguém te enviou {sharedDeckPreview.length}{' '}
                        {sharedDeckPreview.length === 1 ? 'pergunta personalizada' : 'perguntas personalizadas'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSharedDeckPreview(null)}
                    aria-label="Fechar"
                    className="p-1.5 rounded-btn border border-sepia bg-sand hover:bg-nest/30 text-ink transition-colors cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                  {sharedDeckPreview.slice(0, 6).map((q, idx) => (
                    <div
                      key={`shared-q-${idx}`}
                      className="px-2.5 py-1.5 rounded-btn bg-sand/70 border border-sepia/25 text-xs font-sans text-ink leading-snug"
                    >
                      {q}
                    </div>
                  ))}
                  {sharedDeckPreview.length > 6 && (
                    <p className="text-[11px] font-display font-bold text-ink-muted text-center pt-1">
                      + {sharedDeckPreview.length - 6} outras perguntas
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <TactileButton
                    variant="secondary"
                    size="sm"
                    fullWidth
                    onClick={() => setSharedDeckPreview(null)}
                  >
                    Agora não
                  </TactileButton>
                  <TactileButton
                    variant="primary"
                    size="sm"
                    fullWidth
                    onClick={handleConfirmImportSharedDeck}
                  >
                    <Check size={14} strokeWidth={3} />
                    Importar ({sharedDeckPreview.length})
                  </TactileButton>
                </div>
              </TactileCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
