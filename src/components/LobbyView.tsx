import React, { useState } from 'react';
import { useGame } from '../context/GameContext';
import { BirdAvatar } from './BirdAvatar';
import { BIRD_LIST } from '../constants/birds';
import { BirdType, GameMode } from '../types';
import { Play, Copy, Check, Users, Sparkles, Clock, ShieldCheck, Share2, Crown, Feather } from 'lucide-react';
import { sounds } from '../utils/audio';

export const LobbyView: React.FC = () => {
  const {
    room,
    players,
    currentPlayer,
    isHost,
    createRoom,
    joinRoom,
    updateRoomSettings,
    startGame,
  } = useGame();

  const [name, setName] = useState('');
  const [selectedBird, setSelectedBird] = useState<BirdType>('tucano');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [isJoining, setIsJoining] = useState(false);

  // Se já estiver numa sala
  const inRoom = Boolean(room);

  // Pássaros já escolhidos por outros jogadores na sala
  const takenBirds = new Set(
    players
      .filter(p => p.player_token !== currentPlayer?.player_token)
      .map(p => p.avatar_bird)
  );

  const handleCreate = async () => {
    if (!name.trim()) return;
    await createRoom(name.trim(), selectedBird);
  };

  const handleJoin = async () => {
    if (!name.trim() || !joinCodeInput.trim()) return;
    setIsJoining(true);
    const success = await joinRoom(joinCodeInput.trim(), name.trim(), selectedBird);
    setIsJoining(false);
    if (!success) {
      alert('Sala não encontrada! Verifique o código e tente novamente.');
    }
  };

  const handleCopyInvite = () => {
    if (!room?.code) return;
    const url = `${window.location.origin}?sala=${room.code}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    sounds.playPop();
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // Se o usuário ainda não entrou nem criou sala
  if (!inRoom) {
    return (
      <div className="max-w-xl mx-auto px-4 py-8">
        <div className="bg-paper-card rounded-3xl border-3 border-ink shadow-brutal p-6 md:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-flock-ochre rounded-full border-2 border-ink shadow-brutal-sm text-xs font-display font-black text-ink">
              <Sparkles size={14} /> Jogo Online da Maioria
            </div>
            <h2 className="font-display font-black text-3xl md:text-4xl text-ink tracking-tight">
              Segue o Bando
            </h2>
            <p className="text-sm text-ink-light">
              Pense igual à maioria da mesa. Quem voa contra o vento junta passarinhos e se dá mal!
            </p>
          </div>

          {/* Nome do Jogador */}
          <div className="space-y-1.5">
            <label className="block text-xs font-display font-bold uppercase tracking-wider text-ink">
              Seu Apelido
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Gabriel, Bia, Rafa..."
              maxLength={16}
              className="w-full px-4 py-3 bg-paper rounded-xl border-2 border-ink shadow-brutal-sm font-display font-bold text-lg text-ink focus:outline-none focus:ring-2 focus:ring-flock-ochre transition-all"
            />
          </div>

          {/* Escolha do Pássaro */}
          <div className="space-y-2">
            <label className="block text-xs font-display font-bold uppercase tracking-wider text-ink">
              Escolha seu Pássaro Avatar
            </label>
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5 max-h-56 overflow-y-auto p-1">
              {BIRD_LIST.map((b) => {
                const isSelected = selectedBird === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setSelectedBird(b.id);
                      sounds.playPop();
                    }}
                    className={`flex flex-col items-center p-2 rounded-2xl border-2 transition-all ${
                      isSelected
                        ? 'border-ink bg-flock-sand shadow-brutal-sm scale-105'
                        : 'border-transparent hover:border-ink/40 bg-paper/60'
                    }`}
                  >
                    <BirdAvatar type={b.id} size="md" />
                    <span className="text-[11px] font-display font-bold text-ink mt-1 truncate max-w-full">
                      {b.name.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Botões de Ação: Criar ou Entrar */}
          <div className="pt-2 space-y-3">
            <button
              onClick={handleCreate}
              disabled={!name.trim()}
              className="w-full py-3.5 px-6 bg-flock-ochre hover:bg-yellow-400 active:translate-y-1 active:shadow-none text-ink font-display font-black text-lg rounded-2xl border-2 border-ink shadow-brutal flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none transition-all"
            >
              <Users size={20} />
              Criar Nova Sala (Host)
            </button>

            <div className="flex items-center gap-2 pt-2">
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="CÓDIGO (4 LETRAS)"
                maxLength={6}
                className="flex-1 px-4 py-3 bg-paper rounded-xl border-2 border-ink shadow-brutal-sm font-display font-black tracking-widest text-center text-ink uppercase focus:outline-none focus:ring-2 focus:ring-flock-ochre"
              />
              <button
                onClick={handleJoin}
                disabled={!name.trim() || !joinCodeInput.trim() || isJoining}
                className="py-3 px-6 bg-paper hover:bg-flock-sand active:translate-y-1 active:shadow-none font-display font-bold text-ink rounded-xl border-2 border-ink shadow-brutal disabled:opacity-50 disabled:pointer-events-none transition-all"
              >
                {isJoining ? 'Entrando...' : 'Entrar'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // SALA CRIADA / LOBBY DE ESPERA
  // ==========================================
  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      {/* Banner Superior da Sala */}
      <div className="bg-paper-card rounded-3xl border-3 border-ink shadow-brutal p-5 md:p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-flock-sand rounded-2xl border-2 border-ink shadow-brutal-sm">
            <Users size={28} className="text-ink" />
          </div>
          <div>
            <span className="text-xs font-display font-bold uppercase tracking-wider text-ink-light">
              Sala do Bando
            </span>
            <div className="flex items-center gap-2">
              <span className="font-display font-black text-3xl tracking-widest text-ink">
                {room?.code}
              </span>
              <button
                onClick={handleCopyInvite}
                className="p-1.5 bg-paper rounded-lg border-2 border-ink shadow-brutal-sm hover:bg-flock-sand active:translate-y-0.5 text-xs font-bold font-display flex items-center gap-1 transition-all"
              >
                {copiedLink ? <Check size={14} className="text-flock-green" /> : <Share2 size={14} />}
                <span className="hidden sm:inline">{copiedLink ? 'Copiado!' : 'Copiar Link'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-paper px-4 py-2 rounded-xl border-2 border-ink shadow-brutal-sm text-sm font-display font-bold">
          <span>{players.length} / {room?.max_players || 12} jogadores</span>
        </div>
      </div>

      {/* Grid de Jogadores na Sala */}
      <div className="bg-paper-card rounded-3xl border-3 border-ink shadow-brutal p-6 space-y-4">
        <h3 className="font-display font-black text-lg text-ink flex items-center justify-between">
          <span>Galho da Mesa (Jogadores Conectados)</span>
          <span className="text-xs text-ink-light font-sans font-normal">Mínimo 2 jogadores para iniciar</span>
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {players.map((p) => {
            const isMe = p.player_token === currentPlayer?.player_token;
            const isRoomHost = p.player_token === room?.host_token;

            return (
              <div
                key={p.id}
                id={`player-card-${p.id}`}
                className={`p-3 rounded-2xl border-2 border-ink shadow-brutal-sm flex items-center gap-2.5 transition-all ${
                  isMe ? 'bg-flock-sand/80 ring-2 ring-flock-ochre' : 'bg-paper'
                }`}
              >
                <BirdAvatar type={p.avatar_bird} size="md" />
                <div className="overflow-hidden">
                  <div className="flex items-center gap-1">
                    <span className="font-display font-bold text-sm text-ink truncate">
                      {p.name}
                    </span>
                    {isRoomHost && (
                      <span title="Host da sala">
                        <Crown size={14} className="text-flock-ochre fill-flock-ochre" />
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-ink-light block truncate">
                    {isMe ? 'Você' : 'No bando'}
                  </span>
                </div>
              </div>
            );
          })}

          {/* Vagas vazias até 12 */}
          {Array.from({ length: Math.max(0, Math.min(12, Math.max(4, players.length + 1)) - players.length) }).map((_, i) => (
            <div
              key={`empty-${i}`}
              className="p-3 rounded-2xl border-2 border-dashed border-ink/30 flex items-center justify-center text-ink-faint text-xs font-display font-semibold"
            >
              + Aguardando...
            </div>
          ))}
        </div>
      </div>

      {/* Opções da Sala (Apenas Host pode editar) */}
      {isHost && (
        <div className="bg-paper-card rounded-3xl border-3 border-ink shadow-brutal p-6 space-y-4">
          <h3 className="font-display font-black text-lg text-ink flex items-center gap-2">
            <ShieldCheck size={20} className="text-flock-green" />
            Configurações da Partida (Host)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Modo de Jogo */}
            <div className="space-y-1.5">
              <label className="text-xs font-display font-bold uppercase text-ink-light block">
                Modo de Término
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => updateRoomSettings({ mode: 'POOL' })}
                  className={`py-2 px-3 rounded-xl border-2 text-xs font-display font-bold transition-all ${
                    room?.mode === 'POOL'
                      ? 'bg-flock-ochre border-ink shadow-brutal-sm'
                      : 'bg-paper border-ink/40'
                  }`}
                >
                  Estoque de Pássaros
                </button>
                <button
                  type="button"
                  onClick={() => updateRoomSettings({ mode: 'ROUNDS' })}
                  className={`py-2 px-3 rounded-xl border-2 text-xs font-display font-bold transition-all ${
                    room?.mode === 'ROUNDS'
                      ? 'bg-flock-ochre border-ink shadow-brutal-sm'
                      : 'bg-paper border-ink/40'
                  }`}
                >
                  Rodadas Fixas (10)
                </button>
              </div>
            </div>

            {/* Tempo de Resposta */}
            <div className="space-y-1.5">
              <label className="text-xs font-display font-bold uppercase text-ink-light flex items-center gap-1">
                <Clock size={13} /> Tempo por Pergunta
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[30, 45, 60].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => updateRoomSettings({ timer_seconds: sec })}
                    className={`py-2 rounded-xl border-2 text-xs font-display font-bold transition-all ${
                      room?.timer_seconds === sec
                        ? 'bg-flock-ochre border-ink shadow-brutal-sm'
                        : 'bg-paper border-ink/40'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Botão de Começar Partida */}
      <div className="pt-2">
        {isHost ? (
          <button
            onClick={startGame}
            disabled={players.length < 2}
            className="w-full py-4 px-6 bg-flock-green hover:bg-emerald-600 text-paper font-display font-black text-xl rounded-2xl border-3 border-ink shadow-brutal flex items-center justify-center gap-3 active:translate-y-1 active:shadow-none disabled:opacity-50 disabled:pointer-events-none transition-all"
          >
            <Play size={24} />
            Soltar o Bando! (Iniciar Partida)
          </button>
        ) : (
          <div className="p-4 bg-flock-sand/60 rounded-2xl border-2 border-ink text-center font-display font-bold text-ink flex items-center justify-center gap-2">
            <Feather size={16} className="text-flock-coral" />
            <span>Aguardando o Host iniciar a partida...</span>
          </div>
        )}
      </div>
    </div>
  );
};
