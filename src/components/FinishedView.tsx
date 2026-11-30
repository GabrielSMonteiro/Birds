import React, { useEffect } from 'react';
import { useGame } from '../context/GameContext';
import { BirdAvatar } from './BirdAvatar';
import { launchFlockConfetti } from '../utils/confetti';
import { sounds } from '../utils/audio';
import { Trophy, RotateCcw, Award, Zap, HeartHandshake, Compass, Crown } from 'lucide-react';

export const FinishedView: React.FC = () => {
  const { players, isHost, restartGame } = useGame();

  useEffect(() => {
    launchFlockConfetti();
    sounds.playFanfare();
  }, []);

  // Ordena por menos pássaros (1º lugar é quem tem MENOS)
  const sorted = [...players].sort((a, b) => a.birds_count - b.birds_count);
  const winner = sorted[0];
  const mostBirds = [...players].sort((a, b) => b.birds_count - a.birds_count)[0];

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-8">
      {/* Banner de Vitória */}
      <div className="bg-paper-card rounded-3xl border-3 border-ink shadow-brutal p-8 text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-flock-ochre rounded-full border-2 border-ink shadow-brutal-sm text-sm font-display font-black text-ink">
          <Trophy size={16} /> Fim de Partida!
        </div>
        <h2 className="font-display font-black text-3xl md:text-5xl text-ink tracking-tight">
          Pódio Invertido do Bando
        </h2>
        <p className="text-sm text-ink-light">
          Vence quem conseguiu pensar igual à maioria e acumulou menos pássaros!
        </p>
      </div>

      {/* Pódio (1º, 2º e 3º) */}
      <div className="grid grid-cols-3 gap-3 items-end pt-4">
        {/* 2º Lugar */}
        {sorted.length > 1 && (
          <div className="flex flex-col items-center space-y-2">
            <BirdAvatar type={sorted[1].avatar_bird} size="lg" showBadge birdsCount={sorted[1].birds_count} />
            <span className="font-display font-bold text-sm text-ink truncate max-w-full">
              {sorted[1].name}
            </span>
            <div className="w-full h-24 bg-paper-card rounded-t-2xl border-2 border-ink shadow-brutal-sm flex items-center justify-center font-display font-black text-xl text-ink-light">
              2º
            </div>
          </div>
        )}

        {/* 1º Lugar (Campeão) */}
        {winner && (
          <div className="flex flex-col items-center space-y-2">
            <div className="relative">
              <span className="absolute -top-7 left-1/2 -translate-x-1/2">
                <Crown size={28} className="text-flock-ochre fill-flock-ochre drop-shadow-sm" />
              </span>
              <BirdAvatar type={winner.avatar_bird} size="xl" showBadge birdsCount={winner.birds_count} />
            </div>
            <span className="font-display font-black text-lg text-ink truncate max-w-full">
              {winner.name}
            </span>
            <div className="w-full h-36 bg-flock-ochre rounded-t-2xl border-2 border-ink shadow-brutal flex flex-col items-center justify-center font-display font-black text-2xl text-ink">
              <span>1º</span>
              <span className="text-xs font-bold uppercase tracking-wider text-ink/80">Líder do Bando</span>
            </div>
          </div>
        )}

        {/* 3º Lugar */}
        {sorted.length > 2 && (
          <div className="flex flex-col items-center space-y-2">
            <BirdAvatar type={sorted[2].avatar_bird} size="lg" showBadge birdsCount={sorted[2].birds_count} />
            <span className="font-display font-bold text-sm text-ink truncate max-w-full">
              {sorted[2].name}
            </span>
            <div className="w-full h-16 bg-paper-card rounded-t-2xl border-2 border-ink shadow-brutal-sm flex items-center justify-center font-display font-black text-lg text-ink-light">
              3º
            </div>
          </div>
        )}
      </div>

      {/* Prêmios e Medalhas Divertidas */}
      <div className="bg-paper-card rounded-3xl border-3 border-ink shadow-brutal p-6 space-y-4">
        <h3 className="font-display font-black text-xl text-ink flex items-center gap-2">
          <Award size={22} className="text-flock-coral" />
          Medalhas de Honra do Bando
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Líder do Bando */}
          <div className="p-4 bg-paper rounded-2xl border-2 border-ink shadow-brutal-sm flex items-center gap-3">
            <div className="p-2.5 bg-flock-ochre rounded-xl border border-ink">
              <Trophy size={20} className="text-ink" />
            </div>
            <div>
              <span className="font-display font-bold text-xs uppercase text-ink-light block">
                Líder do Bando (1º Lugar)
              </span>
              <span className="font-display font-black text-base text-ink">
                {winner?.name} ({winner?.birds_count} pássaros)
              </span>
            </div>
          </div>

          {/* Ímã de Pombo */}
          <div className="p-4 bg-paper rounded-2xl border-2 border-ink shadow-brutal-sm flex items-center gap-3">
            <div className="p-2.5 bg-flock-coral text-paper rounded-xl border border-ink">
              <Zap size={20} />
            </div>
            <div>
              <span className="font-display font-bold text-xs uppercase text-ink-light block">
                Ímã de Pombo (Mais Pássaros)
              </span>
              <span className="font-display font-black text-base text-ink">
                {mostBirds?.name} ({mostBirds?.birds_count} pássaros)
              </span>
            </div>
          </div>

          {/* Espírito Livre */}
          <div className="p-4 bg-paper rounded-2xl border-2 border-ink shadow-brutal-sm flex items-center gap-3">
            <div className="p-2.5 bg-flock-sand rounded-xl border border-ink">
              <Compass size={20} className="text-ink" />
            </div>
            <div>
              <span className="font-display font-bold text-xs uppercase text-ink-light block">
                Espírito Livre
              </span>
              <span className="font-display font-black text-base text-ink">
                Pensa sempre fora da caixinha!
              </span>
            </div>
          </div>

          {/* Mente de Colmeia */}
          <div className="p-4 bg-paper rounded-2xl border-2 border-ink shadow-brutal-sm flex items-center gap-3">
            <div className="p-2.5 bg-flock-green text-paper rounded-xl border border-ink">
              <HeartHandshake size={20} />
            </div>
            <div>
              <span className="font-display font-bold text-xs uppercase text-ink-light block">
                Mente de Colmeia
              </span>
              <span className="font-display font-black text-base text-ink">
                Sincronia telepática com a mesa
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Botão de Jogar Novamente */}
      <div className="pt-2">
        {isHost ? (
          <button
            onClick={restartGame}
            className="w-full py-4 px-6 bg-flock-ochre hover:bg-yellow-400 text-ink font-display font-black text-xl rounded-2xl border-3 border-ink shadow-brutal flex items-center justify-center gap-3 active:translate-y-1 active:shadow-none transition-all"
          >
            <RotateCcw size={22} />
            Jogar Novamente com a Mesma Turma
          </button>
        ) : (
          <div className="p-4 bg-flock-sand/60 rounded-2xl border-2 border-ink text-center font-display font-bold text-ink">
            Aguardando o Host iniciar uma nova partida...
          </div>
        )}
      </div>
    </div>
  );
};
