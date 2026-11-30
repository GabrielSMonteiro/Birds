import React, { useState, useEffect } from 'react';
import { useGame } from './context/GameContext';
import { Header } from './components/Header';
import { LobbyView } from './components/LobbyView';
import { AnsweringView } from './components/AnsweringView';
import { GroupingView } from './components/GroupingView';
import { FlyingView } from './components/FlyingView';
import { FinishedView } from './components/FinishedView';
import { SettingsModal } from './components/SettingsModal';

export const AppContent: React.FC = () => {
  const { room } = useGame();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Lê código da sala pela URL caso o amigo entre pelo link direto ?sala=ABCD
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('sala') || params.get('room');
    if (roomParam && !room) {
      // Salva no localStorage para auto-preencher ou entrar
      localStorage.setItem('flock_pending_room_code', roomParam.toUpperCase());
    }
  }, [room]);

  const renderCurrentView = () => {
    if (!room || room.status === 'LOBBY') {
      return <LobbyView />;
    }

    switch (room.status) {
      case 'ANSWERING':
        return <AnsweringView />;
      case 'GROUPING':
        return <GroupingView />;
      case 'BIRDS_FLYING':
        return <FlyingView />;
      case 'FINISHED':
        return <FinishedView />;
      default:
        return <LobbyView />;
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col font-sans">
      <Header onOpenSettings={() => setIsSettingsOpen(true)} />
      
      <main className="flex-1 pb-12">
        {renderCurrentView()}
      </main>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
};
