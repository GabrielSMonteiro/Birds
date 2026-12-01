import React from 'react';
import { motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import { Users, Clock, Feather } from 'lucide-react';
import { TactileCard } from '../ui/TactileCard';
import { BirdAvatar } from '../birds/BirdAvatar';
import type { SecretPoolState } from '../../hooks/useRoomReactions';
import type { Player, Room } from '../../types/game';

interface TvLobbyViewProps {
  room: Room;
  players: Player[];
  onlineTokens: Set<string>;
  secretPool: SecretPoolState;
}

export const TvLobbyView: React.FC<TvLobbyViewProps> = ({
  room,
  players,
  onlineTokens,
  secretPool,
}) => {
  const maxPlayers = room.max_players || 12;
  const emptySlotsCount = Math.max(0, maxPlayers - players.length);
  const joinUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/sala/${room.code}`
      : `https://followbirds.vercel.app/sala/${room.code}`;
  const spacedCode = room.code.toUpperCase().split('').join(' ');
  const specialEnabled = room.special_rounds_enabled !== false;

  return (
    <div className="min-h-[100dvh] flex flex-col justify-center px-6 lg:px-10 py-14">
      <div className="w-full max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 lg:gap-8 items-center">
        {/* COLUNA ESQUERDA: QR Code + Código Gigante + Regras */}
        <TactileCard className="p-6 flex flex-col items-center text-center gap-4" size="lg">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2">
              <Feather size={22} className="text-nest" strokeWidth={2.6} />
              <h1 className="font-display font-extrabold text-3xl text-ink tracking-tight leading-none">
                Segue o{' '}
                <span className="text-nest drop-shadow-[0_2px_0_#5A4A42]">Bando</span>
              </h1>
            </div>
            <p className="text-xs font-sans font-semibold text-ink-muted">
              Aponte a câmera do celular para entrar na sala
            </p>
          </div>

          {/* Moldura sempre clara (#FFFDF9) para leitura perfeita do QR Code no escuro */}
          <div className="p-4 rounded-2xl bg-[#FFFDF9] border-2 border-sepia shadow-hard-xs">
            <QRCodeSVG
              value={joinUrl}
              size={220}
              bgColor="#FFFDF9"
              fgColor="#262322"
              level="M"
            />
          </div>

          {/* Código gigante espaçado */}
          <div className="w-full py-2.5 px-4 rounded-card bg-sand border-2 border-ink shadow-hard-xs">
            <span className="block text-[11px] font-display font-bold uppercase tracking-widest text-ink-muted">
              Código da Sala
            </span>
            <span className="block font-display font-extrabold text-4xl lg:text-5xl tracking-[0.2em] text-ink leading-tight mt-0.5">
              {spacedCode}
            </span>
          </div>

          <span className="font-display font-bold text-sm text-sky">
            followbirds.vercel.app
          </span>

          {/* Selos de configuração e Cartola Secreta */}
          <div className="w-full pt-2 border-t border-ink/15 flex flex-wrap items-center justify-center gap-2 text-xs font-display font-bold text-ink">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sand border border-sepia/40">
              <Users size={13} className="text-flow-green" />
              <span>
                {players.length}/{maxPlayers} no bando
              </span>
            </span>

            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sand border border-sepia/40">
              <Clock size={13} className="text-sky" />
              <span>{room.timer_seconds}s</span>
            </span>

            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sand border border-sepia/40">
              <Feather size={13} className="text-nest" />
              <span>
                {room.mode === 'POOL'
                  ? `${room.birds_pool} pássaros`
                  : `${room.total_rounds} rodadas`}
              </span>
            </span>

            {specialEnabled && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-nest-soft border border-sepia/40">
                <img
                  src="/art/icon-special.webp"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="w-4 h-4 object-contain shrink-0"
                />
                <span>Rodadas Especiais</span>
              </span>
            )}
          </div>

          {secretPool.count > 0 && (
            <div className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-btn bg-nest-soft border border-sepia/40 text-xs font-display font-extrabold text-ink">
              <img
                src="/art/icon-hat.webp"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="w-5 h-5 object-contain shrink-0"
              />
              <span>
                {secretPool.count}{' '}
                {secretPool.count === 1
                  ? 'pergunta secreta na cartola'
                  : 'perguntas secretas na cartola'}
              </span>
            </div>
          )}
        </TactileCard>

        {/* COLUNA DIREITA: Grade ampla dos pássaros na sala */}
        <TactileCard className="p-6 lg:p-7 space-y-5" size="lg">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Users size={24} className="text-ink" />
              <h2 className="font-display font-extrabold text-2xl lg:text-3xl text-ink leading-none">
                Assentos do Bando
              </h2>
            </div>

            <motion.div
              animate={{ scale: [1, 1.02, 1] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-sand border-2 border-ink shadow-hard-xs text-sm font-display font-bold text-ink"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-nest border border-ink animate-pulse" />
              <span>Aguardando o líder começar a partida...</span>
            </motion.div>
          </div>

          <div className="grid grid-cols-3 xl:grid-cols-4 gap-3.5 lg:gap-4">
            {players.map((p) => {
              const isPlayerHost = p.player_token === room.host_token;
              const isOnline = onlineTokens.has(p.player_token) || p.is_connected;

              return (
                <motion.div
                  key={p.id}
                  data-player-seat-id={p.id}
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                  className="relative flex flex-col items-center justify-center gap-2 p-4 rounded-card bg-surface border-2 border-ink shadow-hard"
                >
                  <span
                    className={[
                      'absolute top-2.5 left-2.5 w-3 h-3 rounded-full border border-ink',
                      isOnline ? 'bg-flow-green' : 'bg-ink-muted/40',
                    ].join(' ')}
                  />
                  <BirdAvatar
                    birdId={p.avatar_bird}
                    size="lg"
                    isHost={isPlayerHost}
                  />
                  <div className="text-center w-full">
                    <span className="font-display font-extrabold text-base lg:text-lg text-ink block truncate">
                      {p.name}
                    </span>
                    {isPlayerHost && (
                      <span className="inline-block text-[11px] font-display font-bold text-amber-600">
                        Líder da Sala
                      </span>
                    )}
                  </div>
                </motion.div>
              );
            })}

            {Array.from({ length: emptySlotsCount }).map((_, idx) => (
              <div
                key={`tv-empty-${idx}`}
                className="min-h-[146px] rounded-card border-2 border-dashed border-ink/25 bg-sand/45 flex flex-col items-center justify-center gap-1.5 select-none"
              >
                <div className="w-10 h-10 rounded-full border-2 border-dashed border-ink/25 flex items-center justify-center font-display font-bold text-sm text-ink-muted/60">
                  {players.length + idx + 1}
                </div>
                <span className="text-xs font-sans font-semibold text-ink-muted/70">
                  Galho livre
                </span>
              </div>
            ))}
          </div>
        </TactileCard>
      </div>
    </div>
  );
};
