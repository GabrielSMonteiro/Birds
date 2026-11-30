import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { LandingScreen } from './components/screens/LandingScreen';
import { GameScreen } from './components/screens/GameScreen';
import type { BirdId } from './components/birds/BirdAvatar';
import { Monitor, Smartphone } from 'lucide-react';

type Screen = 'landing' | 'game';

interface PlayerSession {
  name: string;
  birdId: BirdId;
  roomCode?: string;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('landing');
  const [session, setSession] = useState<PlayerSession>({ name: 'Gabriel', birdId: 'tucano', roomCode: 'XKYZ' });
  const [previewMode, setPreviewMode] = useState<Screen>('landing');

  const handleEnterGame = (name: string, birdId: BirdId, roomCode?: string) => {
    setSession({ name, birdId, roomCode: roomCode || 'XKYZ' });
    setScreen('game');
    setPreviewMode('game');
  };

  const switchPreview = (s: Screen) => {
    setPreviewMode(s);
    setScreen(s);
  };

  return (
    <div className="relative min-h-[100dvh] bg-paper font-sans">
      {/* Tela atual */}
      <AnimatePresence mode="wait">
        {screen === 'landing' && (
          <motion.div
            key="landing"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
          >
            <LandingScreen onEnterGame={handleEnterGame} />
          </motion.div>
        )}

        {screen === 'game' && (
          <motion.div
            key="game"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
            className="flex-1"
          >
            <GameScreen
              playerName={session.name}
              playerBirdId={session.birdId}
              roomCode={session.roomCode}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Barra de navegação de Preview Dev */}
      <div
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[100]
                   flex items-center gap-1 px-3 py-1.5
                   bg-ink rounded-full border-2 border-ink
                   shadow-hard"
      >
        <span className="text-sand/70 text-[9px] font-display font-bold uppercase tracking-widest mr-1">
          Preview Dev
        </span>
        <button
          onClick={() => switchPreview('landing')}
          className={[
            'flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-display font-bold transition-all',
            previewMode === 'landing'
              ? 'bg-nest text-ink'
              : 'text-white/70 hover:text-white',
          ].join(' ')}
        >
          <Smartphone size={11} />
          Entrada
        </button>
        <button
          onClick={() => switchPreview('game')}
          className={[
            'flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-display font-bold transition-all',
            previewMode === 'game'
              ? 'bg-nest text-ink'
              : 'text-white/70 hover:text-white',
          ].join(' ')}
        >
          <Monitor size={11} />
          Mesa de Jogo
        </button>
      </div>
    </div>
  );
}
