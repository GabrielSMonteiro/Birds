import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { GameProvider } from './context/GameContext';
import { AppContent } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameProvider>
      <AppContent />
    </GameProvider>
  </StrictMode>,
);
