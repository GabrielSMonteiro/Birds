import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Users, ArrowRight, Trophy, Feather, Wind } from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';
import { TactileCard } from '../ui/TactileCard';
import { BirdAvatar, BIRD_LIST } from '../birds/BirdAvatar';
import type { BirdId } from '../birds/BirdAvatar';

interface LandingScreenProps {
  onEnterGame: (name: string, birdId: BirdId, roomCode?: string) => void;
}

export const LandingScreen: React.FC<LandingScreenProps> = ({ onEnterGame }) => {
  const [name, setName] = useState('');
  const [selectedBird, setSelectedBird] = useState<BirdId>('tucano');
  const [roomCode, setRoomCode] = useState('');
  const [nameError, setNameError] = useState('');

  const handleAction = (action: 'create' | 'join') => {
    if (!name.trim()) { setNameError('Digite seu apelido!'); return; }
    setNameError('');
    if (action === 'join' && roomCode.trim().length < 4) {
      setNameError('Digite o código de 4 letras da sala!');
      return;
    }
    onEnterGame(name.trim(), selectedBird, action === 'join' ? roomCode.toUpperCase() : undefined);
  };

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center px-4 py-8 pb-20 gap-6">

      {/* Logo + título */}
      <motion.div
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 20 }}
        className="flex flex-col items-center gap-3 pt-4"
      >
        {/* Logo ilustrada com passarinho pousado na letra */}
        <div className="relative inline-block text-center">
          <div className="absolute -top-9 right-1 sm:right-0 pointer-events-none z-10 rotate-6">
            <BirdAvatar birdId="tucano" size="sm" />
          </div>
          <h1 className="font-display font-extrabold text-5xl sm:text-6xl text-ink tracking-tight leading-none">
            Segue o{' '}
            <span className="relative inline-block text-nest drop-shadow-[0_2px_0_#262322]">
              Bando
            </span>
          </h1>
        </div>
        <p className="text-ink-muted font-sans text-sm max-w-xs text-center leading-snug">
          Pense igual à maioria — quem voa contra o bando
          junta <strong className="text-rebel-coral">pássaros de penalidade</strong>!
        </p>
      </motion.div>

      {/* Card de entrada */}
      <TactileCard className="w-full max-w-sm p-5 space-y-4" size="md">

        {/* Campo de apelido */}
        <div className="space-y-1">
          <label className="block text-xs font-display font-bold text-ink uppercase tracking-wide">
            Seu Apelido
          </label>
          <input
            type="text"
            value={name}
            maxLength={16}
            onChange={(e) => { setName(e.target.value); setNameError(''); }}
            placeholder="Ex.: Gabriel, Bia, Rafa..."
            className={[
              'w-full px-4 py-3 font-hand text-xl text-ink',
              'bg-sand border-2 rounded-btn outline-none',
              'placeholder:font-sans placeholder:text-base placeholder:text-ink-muted',
              'focus:ring-2 focus:ring-nest focus:ring-offset-1 transition-all',
              nameError ? 'border-rebel-coral' : 'border-ink',
            ].join(' ')}
          />
          {nameError && (
            <p className="text-rebel-coral text-xs font-sans font-semibold">{nameError}</p>
          )}
        </div>

        {/* Seletor de pássaro */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-display font-bold text-ink uppercase tracking-wide">
              Escolha seu Pássaro
            </label>
            <span className="text-xs font-display font-bold text-sky">
              {BIRD_LIST.find((b) => b.id === selectedBird)?.name}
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
                    'flex flex-col items-center gap-0.5 p-1 rounded-btn border-2 transition-all',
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

        {/* Botões de ação */}
        <div className="space-y-2 pt-1">
          <TactileButton
            variant="primary"
            size="md"
            fullWidth
            onClick={() => handleAction('create')}
          >
            <Users size={16} />
            Criar Nova Sala (Host)
          </TactileButton>

          <div className="flex gap-2">
            <input
              type="text"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))}
              placeholder="CÓDIGO"
              maxLength={4}
              className={[
                'w-28 px-3 py-2.5 font-display font-bold text-sm tracking-widest text-ink text-center',
                'bg-sand border-2 border-ink rounded-btn outline-none uppercase',
                'focus:ring-2 focus:ring-sky focus:ring-offset-1',
              ].join(' ')}
            />
            <TactileButton
              variant="secondary"
              size="md"
              fullWidth
              onClick={() => handleAction('join')}
              disabled={roomCode.length < 4}
            >
              <ArrowRight size={16} />
              Entrar
            </TactileButton>
          </div>
        </div>
      </TactileCard>

      {/* Regras rápidas — ícones Lucide (sem emojis de sistema) */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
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
