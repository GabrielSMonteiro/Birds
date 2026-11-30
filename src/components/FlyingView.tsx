import React, { useRef, useState, useEffect } from 'react';
import { useGame } from '../context/GameContext';
import { BirdAvatar } from './BirdAvatar';
import { CentralNest } from './CentralNest';
import { BirdFlightOverlay, FlightTarget } from './BirdFlightOverlay';
import { ArrowRight, Trophy, Flame, Crown, Feather } from 'lucide-react';

export const FlyingView: React.FC = () => {
  const {
    room,
    players,
    currentRound,
    answers,
    isHost,
    nextRound,
  } = useGame();

  const nestRef = useRef<HTMLDivElement>(null);
  const [nestRect, setNestRect] = useState<DOMRect | null>(null);
  const [targets, setTargets] = useState<FlightTarget[]>([]);
  const [animationFinished, setAnimationFinished] = useState(false);

  useEffect(() => {
    // Aguarda o próximo frame para garantir elementos montados
    const timer = setTimeout(() => {
      if (nestRef.current) {
        const nRect = nestRef.current.getBoundingClientRect();
        setNestRect(nRect);

        const calculatedTargets: FlightTarget[] = [];
        players.forEach(p => {
          const el = document.getElementById(`flying-player-card-${p.id}`);
          if (el) {
            const pRect = el.getBoundingClientRect();
            // Calcula pássaros recebidos comparando histórico ou penalidade
            // Jogador que tem pássaros > 0 recebe pássaros voando
            calculatedTargets.push({
              playerId: p.id,
              count: Math.min(2, Math.max(1, p.birds_count % 3 || 1)),
              targetRect: pRect,
            });
          }
        });

        setTargets(calculatedTargets);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [players]);

  // Jogadores ordenados por quem tem MENOS pássaros (vencendo)
  const sortedPlayers = [...players].sort((a, b) => a.birds_count - b.birds_count);

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      {/* Camada de Voo de Pássaros */}
      <BirdFlightOverlay
        nestRect={nestRect}
        targets={targets}
        onComplete={() => setAnimationFinished(true)}
      />

      {/* Ninho Central */}
      <div className="flex justify-center">
        <CentralNest
          ref={nestRef}
          birdsPool={room?.birds_pool || 0}
          totalPlayers={players.length}
        />
      </div>

      {/* Status da Revoada */}
      <div className="text-center space-y-1">
        <h2 className="font-display font-black text-2xl md:text-3xl text-ink flex items-center justify-center gap-2">
          <span>Revoada dos Pássaros!</span>
          <Feather size={24} className="text-flock-coral" />
        </h2>
        <p className="text-sm text-ink-light font-semibold">
          Os pássaros decolaram do ninho e pousaram nos jogadores que voaram contra o bando!
        </p>
      </div>

      {/* Grid de Jogadores com Pássaros e Penalidades */}
      <div className="bg-paper-card rounded-3xl border-3 border-ink shadow-brutal p-6 space-y-4">
        <h3 className="font-display font-black text-lg text-ink flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Trophy size={20} className="text-flock-ochre" />
            Placar Parcial (Menos Pássaros = Melhor)
          </span>
          <span className="text-xs text-ink-light">Rodada {room?.current_round}</span>
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {sortedPlayers.map((p, idx) => {
            const isLeader = idx === 0;

            return (
              <div
                key={p.id}
                id={`flying-player-card-${p.id}`}
                className={`p-3.5 rounded-2xl border-2 border-ink shadow-brutal-sm flex items-center gap-3 transition-all ${
                  isLeader ? 'bg-flock-ochre/25 border-flock-ochre ring-2 ring-flock-ochre' : 'bg-paper'
                }`}
              >
                <div className="relative">
                  <BirdAvatar type={p.avatar_bird} size="md" showBadge birdsCount={p.birds_count} />
                  {isLeader && (
                    <span className="absolute -top-2 -left-1" title="Líder do Bando">
                      <Crown size={15} className="text-flock-ochre fill-flock-ochre" />
                    </span>
                  )}
                </div>

                <div className="overflow-hidden">
                  <span className="font-display font-bold text-sm block truncate text-ink">
                    {p.name}
                  </span>
                  <span className="text-xs font-semibold text-ink-light flex items-center gap-1">
                    <Flame size={12} className="text-flock-coral" />
                    {p.birds_count} {p.birds_count === 1 ? 'pássaro' : 'pássaros'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Botão de Avançar Rodada */}
      <div className="pt-2">
        {isHost ? (
          <button
            onClick={nextRound}
            className="w-full py-4 px-6 bg-flock-green hover:bg-emerald-600 text-paper font-display font-black text-xl rounded-2xl border-3 border-ink shadow-brutal flex items-center justify-center gap-3 active:translate-y-1 active:shadow-none transition-all"
          >
            <span>Próxima Rodada</span>
            <ArrowRight size={22} />
          </button>
        ) : (
          <div className="p-4 bg-flock-sand/60 rounded-2xl border-2 border-ink text-center font-display font-bold text-ink">
            Aguardando o Host iniciar a próxima rodada...
          </div>
        )}
      </div>
    </div>
  );
};
