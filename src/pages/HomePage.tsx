import React, { useState } from 'react';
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
} from 'lucide-react';
import { TactileButton } from '../components/ui/TactileButton';
import { TactileCard } from '../components/ui/TactileCard';
import { SoundToggle } from '../components/ui/SoundToggle';
import { HowToPlayButton } from '../components/ui/HowToPlayModal';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { BirdAvatar, BIRD_LIST, type BirdId } from '../components/birds/BirdAvatar';
import { supabase, isSupabaseConfigured, supabaseConfigError } from '../lib/supabase';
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

  return (
    <div className="relative min-h-[100dvh] flex flex-col items-center justify-center px-4 py-12 gap-6 overflow-x-hidden">
      {/* Barra discreta no canto superior direito: Tema + Como Jogar + Som */}
      <div className="fixed top-3 right-3 z-30 flex items-center gap-1.5">
        <ThemeToggle />
        <HowToPlayButton />
        <SoundToggle />
      </div>

      {/* Logo ilustrada com Bem-te-vi em aquarela pousado no título */}
      <motion.div
        initial={{ y: -16, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 22 }}
        className="flex flex-col items-center gap-3 pt-6"
      >
        <div className="relative inline-block text-center">
          <img
            src="/art/bem-te-vi.webp"
            alt="Bem-te-vi pousado no título"
            draggable={false}
            className="absolute -top-12 -right-2 sm:-right-4 w-16 h-16 sm:w-[72px] sm:h-[72px] object-contain pointer-events-none z-10 rotate-6 drop-shadow-[0_4px_6px_rgba(90,74,66,0.2)]"
          />
          <h1 className="font-display font-extrabold text-5xl sm:text-6xl text-ink tracking-tight leading-none">
            Segue o{' '}
            <span className="relative inline-block text-nest drop-shadow-[0_2px_0_#5A4A42]">
              Bando
            </span>
          </h1>
        </div>
        <p className="text-ink-muted font-sans text-sm max-w-xs text-center leading-snug">
          Pense igual à maioria. Quem foge do bando leva{' '}
          <strong className="text-rebel-coral">pássaros pra casa</strong>.
        </p>
      </motion.div>

      {/* Aviso amigável se Supabase não estiver configurado */}
      {!isSupabaseConfigured && (
        <div className="w-full max-w-sm bg-rebel-coral-soft border-2 border-ink rounded-card shadow-hard p-3.5 flex items-start gap-2.5 text-xs text-ink">
          <AlertCircle size={18} className="text-rebel-coral shrink-0 mt-0.5" />
          <p className="font-sans leading-relaxed">{supabaseConfigError}</p>
        </div>
      )}

      {/* Card principal de entrada */}
      <TactileCard className="w-full max-w-sm p-5 space-y-4" size="md">
        {/* Apelido */}
        <div className="space-y-1">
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
            className="w-full px-4 py-3 font-hand text-xl text-ink bg-sand border-2 border-ink rounded-btn outline-none placeholder:font-sans placeholder:text-base placeholder:text-ink-muted focus:ring-2 focus:ring-nest focus:ring-offset-1 transition-all"
          />
        </div>

        {/* Seletor visual dos 12 pássaros */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-display font-bold text-ink uppercase tracking-wide">
              Escolha seu Pássaro
            </label>
            <span className="text-xs font-display font-bold text-sky">
              {selectedBirdDef.name}
            </span>
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {BIRD_LIST.map((bird) => {
              const isSelected = selectedBird === bird.id;
              return (
                <motion.button
                  type="button"
                  key={bird.id}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => setSelectedBird(bird.id)}
                  title={bird.name}
                  className={[
                    'flex flex-col items-center gap-0.5 p-1 rounded-btn border-2 transition-all cursor-pointer touch-manipulation',
                    isSelected
                      ? 'border-ink bg-nest/25 shadow-hard-xs'
                      : 'border-transparent hover:border-ink/40 bg-sand/50',
                  ].join(' ')}
                >
                  <BirdAvatar birdId={bird.id} size="xs" />
                  <span className="text-[8px] font-display font-bold text-ink truncate max-w-full">
                    {bird.name.split('-')[0]}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Mensagem de erro tátil */}
        {errorMsg && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-start gap-2 p-3 bg-rebel-coral-soft border-2 border-rebel-coral rounded-btn text-xs font-sans font-semibold text-ink"
          >
            <AlertCircle size={15} className="text-rebel-coral shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </motion.div>
        )}

        {/* Criar Nova Sala */}
        <div className="space-y-3 pt-1">
          <TactileButton
            variant="primary"
            size="md"
            fullWidth
            onClick={handleCreateRoom}
            disabled={isCreating || isJoining || !isSupabaseConfigured}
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
          <div className="flex items-center gap-2 text-[11px] font-display font-bold uppercase text-ink-muted">
            <div className="h-[1.5px] flex-1 bg-ink/15" />
            <span>ou entre em uma sala</span>
            <div className="h-[1.5px] flex-1 bg-ink/15" />
          </div>

          {/* Entrar com Código */}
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
              className="w-28 px-3 py-2.5 font-display font-extrabold text-base tracking-widest text-ink text-center bg-sand border-2 border-ink rounded-btn outline-none uppercase placeholder:text-ink-muted/60 focus:ring-2 focus:ring-sky focus:ring-offset-1"
            />
            <TactileButton
              type="submit"
              variant="secondary"
              size="md"
              fullWidth
              disabled={roomCodeInput.length < 4 || isJoining || isCreating || !isSupabaseConfigured}
            >
              {isJoining ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Entrando...
                </>
              ) : (
                <>
                  <ArrowRight size={16} />
                  Entrar
                </>
              )}
            </TactileButton>
          </form>
        </div>
      </TactileCard>

      {/* Resumo visual das regras (3 a 12 jogadores) */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.25 }}
        className="max-w-sm w-full grid grid-cols-3 gap-2"
      >
        <div className="bg-surface border-2 border-ink rounded-btn p-2.5 text-center shadow-hard-xs flex flex-col items-center gap-0.5">
          <Trophy size={18} className="text-flow-green mb-0.5" />
          <div className="font-display font-bold text-xs text-ink">Maioria</div>
          <div className="font-display font-extrabold text-xs text-flow-green">0 pássaros</div>
        </div>

        <div className="bg-surface border-2 border-ink rounded-btn p-2.5 text-center shadow-hard-xs flex flex-col items-center gap-0.5">
          <Feather size={18} className="text-nest mb-0.5" />
          <div className="font-display font-bold text-xs text-ink">Minoria</div>
          <div className="font-display font-extrabold text-xs text-rebel-coral">+1 pássaro</div>
        </div>

        <div className="bg-surface border-2 border-ink rounded-btn p-2.5 text-center shadow-hard-xs flex flex-col items-center gap-0.5">
          <Wind size={18} className="text-rebel-coral mb-0.5" />
          <div className="font-display font-bold text-xs text-ink">Único!</div>
          <div className="font-display font-extrabold text-xs text-rebel-coral">+2 pássaros</div>
        </div>
      </motion.div>
    </div>
  );
};
