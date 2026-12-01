import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Users,
  ArrowRight,
  Trophy,
  Feather,
  Wind,
  AlertCircle,
  Loader2,
  Tv,
} from 'lucide-react';
import { TactileButton } from '../components/ui/TactileButton';
import { TactileCard } from '../components/ui/TactileCard';
import { SoundToggle } from '../components/ui/SoundToggle';
import { HowToPlayButton } from '../components/ui/HowToPlayModal';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { CustomDeckModal } from '../components/ui/CustomDeckModal';
import { BIRD_LIST, type BirdId } from '../components/birds/BirdAvatar';
import { STANDARD_QUESTIONS } from '../data/questions';
import { supabase, isSupabaseConfigured, supabaseConfigError } from '../lib/supabase';
import {
  getCustomQuestions,
  getSavedPreferredDeckMode,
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

  // Baralho local pessoal
  const [customCount, setCustomCount] = useState<number>(() => getCustomQuestions().length);
  const [deckMode, setDeckMode] = useState<DeckMode>(() => getSavedPreferredDeckMode());
  const [isDeckModalOpen, setIsDeckModalOpen] = useState(false);

  useEffect(() => {
    return subscribeCustomQuestions(() => {
      setCustomCount(getCustomQuestions().length);
    });
  }, []);

  const handleSelectDeckMode = (mode: DeckMode) => {
    setDeckMode(mode);
    setSavedPreferredDeckMode(mode);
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
    <div className="relative min-h-[100dvh] [@media(min-width:768px)_and_(min-height:700px)]:h-[100dvh] flex flex-col justify-between px-3 py-2.5 sm:px-6 sm:py-4 overflow-x-hidden">
      {/* Barra superior de utilitários em linha própria (evita colisão com o título no mobile) */}
      <header className="w-full max-w-[900px] mx-auto flex justify-between items-center gap-2 shrink-0 relative z-20">
        <button
          type="button"
          onClick={() => setIsDeckModalOpen(true)}
          className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-btn bg-surface hover:bg-sand border-[1.5px] border-sepia shadow-hard-xs active:translate-y-[2px] active:shadow-none font-display font-bold text-xs text-ink transition-all cursor-pointer touch-manipulation"
        >
          <img
            src="/art/icon-deck.webp"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="w-4 h-4 object-contain shrink-0"
          />
          <span>Meus Cards ({customCount})</span>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          <HowToPlayButton />
          <SoundToggle />
        </div>
      </header>

      {/* Miolo centralizado: Cabeçalho + Card principal + Pílula de regras */}
      <main className="flex-1 flex flex-col items-center justify-center gap-2.5 sm:gap-4 w-full py-1 sm:py-2">
        {/* Logo ilustrada com Bem-te-vi em aquarela pousado no título */}
        <motion.div
          initial={{ y: -12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 220, damping: 22 }}
          className="flex flex-col items-center gap-1 pt-7 sm:pt-9 md:pt-10 shrink-0"
        >
          <div className="relative inline-block text-center">
            <img
              src="/art/bem-te-vi.webp"
              alt="Bem-te-vi pousado no título"
              draggable={false}
              className="absolute -top-7 -right-4 sm:-top-10 sm:-right-5 w-12 h-12 sm:w-16 sm:h-16 md:w-[68px] md:h-[68px] object-contain pointer-events-none z-10 rotate-6 drop-shadow-[0_4px_6px_rgba(90,74,66,0.2)]"
            />
            <h1 className="font-display font-extrabold text-[34px] sm:text-5xl md:text-[52px] text-ink tracking-tight leading-none">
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
          <div className="w-full max-w-[440px] md:max-w-[820px] lg:max-w-[900px] bg-rebel-coral-soft border-2 border-ink rounded-card shadow-hard p-3 flex items-start gap-2.5 text-xs text-ink">
            <AlertCircle size={18} className="text-rebel-coral shrink-0 mt-0.5" />
            <p className="font-sans leading-relaxed">{supabaseConfigError}</p>
          </div>
        )}

        {/* Card principal: compacto em 1 coluna no mobile e amplo em 2 colunas no desktop */}
        <TactileCard
          className="w-full max-w-[440px] md:max-w-[820px] lg:max-w-[900px] p-3.5 sm:p-5 md:p-6 lg:p-7"
          size="md"
        >
          <div className="flex flex-col gap-2.5 sm:gap-3.5 md:grid md:grid-cols-[320px_1fr] md:gap-7 md:items-center">
            {/* COLUNA ESQUERDA (Desktop): Retrato em destaque + Apelido + Ações
                No mobile, usa display:contents para intercalar Apelido -> Grade -> Ações sem duplicar código */}
            <div className="contents md:flex md:flex-col md:gap-3.5">
              {/* Retrato grande em destaque do pássaro selecionado (apenas Desktop) */}
              <div
                className="hidden md:flex items-center gap-4 px-4 py-3 rounded-2xl border border-sepia/25"
                style={{
                  backgroundImage: `radial-gradient(circle at 22% 50%, ${selectedBirdDef.bgColor}55 0%, var(--bg-surface) 74%)`,
                }}
              >
                <motion.div
                  key={selectedBirdDef.id}
                  initial={{ y: 8, scale: 0.9, rotate: -4 }}
                  animate={{ y: [8, -5, 0], scale: [0.9, 1.07, 1], rotate: [-4, 2, 0] }}
                  transition={{ type: 'spring', stiffness: 380, damping: 18 }}
                  className="w-28 h-28 shrink-0 flex items-center justify-center"
                >
                  <img
                    src={`/art/${selectedBirdDef.id}.webp`}
                    alt={selectedBirdDef.name}
                    draggable={false}
                    className="w-full h-full object-contain drop-shadow-[0_6px_10px_rgba(90,74,66,0.22)]"
                  />
                </motion.div>
                <div className="min-w-0">
                  <span className="block text-[11px] font-display font-bold uppercase tracking-wider text-ink-muted">
                    Seu Pássaro
                  </span>
                  <motion.div
                    key={`name-${selectedBirdDef.id}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16 }}
                    className="font-display font-extrabold text-2xl text-ink leading-tight"
                  >
                    {selectedBirdDef.name}
                  </motion.div>
                  <span className="block text-xs font-sans text-ink-muted mt-0.5">
                    Pronto para seguir o bando
                  </span>
                </div>
              </div>

              {/* Campo: Seu Apelido */}
              <div className="order-1 space-y-1">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="home-nickname"
                    className="block text-xs font-display font-bold text-ink uppercase tracking-wide"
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
                  className="w-full h-11 px-3.5 font-hand text-xl text-ink bg-sand border-2 border-ink rounded-btn outline-none placeholder:font-sans placeholder:text-sm placeholder:text-ink-muted focus:ring-2 focus:ring-nest focus:ring-offset-1 transition-all"
                />
              </div>

              {/* Mensagem de erro tátil */}
              {errorMsg && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="order-3 md:order-none flex items-start gap-2 p-2.5 bg-rebel-coral-soft border-2 border-rebel-coral rounded-btn text-xs font-sans font-semibold text-ink"
                >
                  <AlertCircle size={15} className="text-rebel-coral shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </motion.div>
              )}

              {/* Ações: Seletor de Baralho + Criar Nova Sala + Entrar com Código */}
              <div className="order-4 md:order-none space-y-2 md:space-y-2.5 pt-0.5">
                {/* Seletor compacto de baralho */}
                <div className="space-y-1">
                  <div className="grid grid-cols-3 gap-1 p-0.5 bg-sand rounded-btn border border-sepia/25">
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
                            'py-1 px-1 rounded-lg font-display font-bold text-[10px] sm:text-[11px] leading-tight transition-all cursor-pointer touch-manipulation whitespace-nowrap',
                            active
                              ? 'bg-surface text-ink border border-sepia shadow-hard-xs'
                              : 'text-ink-muted hover:text-ink',
                          ].join(' ')}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {deckMode === 'custom' && customCount < 5 && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-rebel-coral-soft/75 border border-rebel-coral/40 text-[11px] font-sans text-ink">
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

                {/* Divisor */}
                <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-display font-bold uppercase text-ink-muted">
                  <div className="h-[1.5px] flex-1 bg-ink/15" />
                  <span>ou entre em uma sala</span>
                  <div className="h-[1.5px] flex-1 bg-ink/15" />
                </div>

                {/* Entrar com Código + Botão compacto Telão (TV) */}
                <form onSubmit={handleJoinRoom} className="flex gap-1.5">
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
                    className="w-20 sm:w-24 h-11 px-2 font-display font-extrabold text-base tracking-widest text-ink text-center bg-sand border-2 border-ink rounded-btn outline-none uppercase placeholder:text-ink-muted/60 focus:ring-2 focus:ring-sky focus:ring-offset-1 shrink-0"
                  />
                  <TactileButton
                    type="submit"
                    variant="secondary"
                    size="md"
                    fullWidth
                    className="h-11 py-0 px-3"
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
                  <button
                    type="button"
                    onClick={handleOpenTvMode}
                    disabled={roomCodeInput.length < 4 || isJoining || isCreating || !isSupabaseConfigured}
                    title="Abrir sala em modo Telão / TV (espectador)"
                    className="inline-flex items-center justify-center gap-1 h-11 px-2.5 rounded-btn bg-surface hover:bg-sand text-ink border-[1.5px] border-sepia shadow-hard active:translate-y-[2px] active:shadow-none font-display font-bold text-xs transition-all cursor-pointer touch-manipulation shrink-0 disabled:opacity-45 disabled:pointer-events-none"
                  >
                    <Tv size={15} className="text-sky shrink-0" />
                    <span className="hidden sm:inline">Telão</span>
                  </button>
                </form>
              </div>
            </div>

            {/* COLUNA DIREITA (Desktop) / MEIO (Mobile): Vitrine 4x3 das 12 Aves */}
            <div className="order-2 md:order-none space-y-1.5 md:space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-display font-bold text-ink uppercase tracking-wide">
                  Escolha seu pássaro
                </label>

                {/* Selo compacto do pássaro escolhido (Mobile) */}
                <div className="flex md:hidden items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sand border border-sepia/25">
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
                </div>

                {/* Dica discreta no Desktop */}
                <span className="hidden md:inline text-xs font-sans text-ink-muted">
                  12 aves em aquarela
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5 md:gap-2.5">
                {BIRD_LIST.map((bird) => {
                  const isSelected = selectedBird === bird.id;
                  return (
                    <motion.button
                      type="button"
                      key={bird.id}
                      whileTap={{ scale: 0.94 }}
                      onClick={() => setSelectedBird(bird.id)}
                      title={bird.name}
                      aria-pressed={isSelected}
                      className={[
                        'group flex flex-col items-center justify-center gap-0.5 md:gap-1 p-1 md:p-1.5 rounded-xl md:rounded-2xl border-[1.5px] transition-all cursor-pointer touch-manipulation',
                        isSelected
                          ? 'border-sepia bg-nest/25 shadow-hard-xs'
                          : 'border-sepia/15 bg-sand/45 hover:border-sepia/45 hover:bg-surface',
                      ].join(' ')}
                    >
                      <div
                        className="w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 lg:w-[70px] lg:h-[70px] rounded-xl flex items-center justify-center transition-transform duration-150 group-hover:scale-105"
                        style={{
                          backgroundImage: isSelected
                            ? `radial-gradient(circle at 50% 55%, ${bird.bgColor}99 0%, transparent 74%)`
                            : undefined,
                        }}
                      >
                        <img
                          src={`/art/${bird.id}.webp`}
                          alt={bird.name}
                          draggable={false}
                          loading="eager"
                          className="w-full h-full object-contain scale-[1.06] drop-shadow-[0_2px_4px_rgba(90,74,66,0.16)]"
                        />
                      </div>
                      <span className="text-[11px] md:text-xs font-display font-semibold leading-tight text-ink whitespace-nowrap">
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
          transition={{ delay: 0.18 }}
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

      {/* Modal de Baralho Pessoal */}
      <CustomDeckModal
        isOpen={isDeckModalOpen}
        onClose={() => setIsDeckModalOpen(false)}
      />
    </div>
  );
};
