import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { GameScreen } from '../components/screens/GameScreen';

/**
 * Rota oculta `/dev` preservando o preview interativo da Etapa 1
 * (12 jogadores mockados + teste de revoada em arco).
 */
export const DevPreviewPage: React.FC = () => {
  return (
    <div className="relative min-h-[100dvh]">
      <GameScreen playerName="Gabriel" playerBirdId="tucano" roomCode="DEV1" />

      <div className="fixed bottom-4 left-4 z-[90]">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface text-ink border-2 border-ink rounded-full shadow-hard-xs font-display font-bold text-xs hover:bg-sand transition-colors"
        >
          <ArrowLeft size={13} />
          Voltar para Home
        </Link>
      </div>
    </div>
  );
};
