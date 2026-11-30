import React, { useState } from 'react';
import { Volume2, VolumeX, Settings, Copy, Check, LogOut, Feather, Sparkles } from 'lucide-react';
import { useGame } from '../context/GameContext';
import { sounds } from '../utils/audio';

interface HeaderProps {
  onOpenSettings: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenSettings }) => {
  const { room, leaveRoom, networkMode } = useGame();
  const [copied, setCopied] = useState(false);
  const [isMuted, setIsMuted] = useState(sounds.isMuted());

  const handleCopyCode = () => {
    if (!room?.code) return;
    navigator.clipboard.writeText(room.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    sounds.playPop();
  };

  const handleToggleSound = () => {
    const muted = sounds.toggleMute();
    setIsMuted(muted);
    if (!muted) sounds.playPop();
  };

  return (
    <header className="w-full bg-paper-card border-b-2 border-ink px-4 py-3 flex items-center justify-between shadow-brutal-sm sticky top-0 z-40">
      {/* Brand & Title */}
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 bg-flock-ochre rounded-lg border-2 border-ink shadow-brutal-sm flex items-center justify-center text-ink">
          <Feather size={20} className="text-ink stroke-[2.5]" />
        </div>
        <div>
          <h1 className="font-display font-black text-lg md:text-xl tracking-tight leading-none text-ink">
            Segue o Bando
          </h1>
          <span className="text-[10px] md:text-xs font-semibold uppercase tracking-wider text-ink-light flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full border border-ink ${networkMode === 'supabase' ? 'bg-flock-green' : 'bg-flock-ochre'}`} />
            {networkMode === 'supabase' ? (
              <span className="text-flock-green font-bold">Supabase Online</span>
            ) : (
              <span className="text-ink-light font-bold">Rede Local (Abas)</span>
            )}
          </span>
        </div>
      </div>

      {/* Middle info (Room code & Pool / Round) */}
      {room && (
        <div className="flex items-center gap-2">
          {/* Room Code Pill */}
          <button
            onClick={handleCopyCode}
            title="Clique para copiar o código da sala"
            className="flex items-center gap-1.5 px-3 py-1 bg-paper rounded-lg border-2 border-ink shadow-brutal-sm text-xs md:text-sm font-display font-bold hover:bg-flock-sand active:translate-y-0.5 transition-all"
          >
            <span className="text-ink-light uppercase text-[10px] hidden sm:inline">Sala:</span>
            <span className="tracking-widest text-ink">{room.code}</span>
            {copied ? <Check size={14} className="text-flock-green" /> : <Copy size={13} className="text-ink-light" />}
          </button>

          {/* Central Pool Pill */}
          {room.status !== 'LOBBY' && (
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 bg-flock-sand rounded-lg border-2 border-ink shadow-brutal-sm text-xs font-bold font-display">
              <Feather size={14} className="text-flock-coral" />
              <span>Ninho: {room.birds_pool}</span>
            </div>
          )}

          {/* Round Pill */}
          {room.status !== 'LOBBY' && (
            <div className="hidden sm:flex items-center px-2.5 py-1 bg-paper rounded-lg border-2 border-ink shadow-brutal-sm text-xs font-bold font-display">
              <span>R{room.current_round}</span>
            </div>
          )}
        </div>
      )}

      {/* Utility Actions */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={handleToggleSound}
          title={isMuted ? 'Ativar som' : 'Desativar som'}
          className="p-2 bg-paper rounded-lg border-2 border-ink shadow-brutal-sm hover:bg-flock-sand active:translate-y-0.5 text-ink transition-all"
        >
          {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>

        <button
          onClick={onOpenSettings}
          title="Configurações e Supabase"
          className="p-2 bg-paper rounded-lg border-2 border-ink shadow-brutal-sm hover:bg-flock-sand active:translate-y-0.5 text-ink transition-all"
        >
          <Settings size={18} />
        </button>

        {room && (
          <button
            onClick={leaveRoom}
            title="Sair da sala"
            className="p-2 bg-paper rounded-lg border-2 border-ink shadow-brutal-sm hover:bg-flock-coral hover:text-paper active:translate-y-0.5 text-flock-coral transition-all"
          >
            <LogOut size={18} />
          </button>
        )}
      </div>
    </header>
  );
};
