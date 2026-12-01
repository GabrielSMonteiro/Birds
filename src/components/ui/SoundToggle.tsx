import React, { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import {
  isSoundMuted,
  playPop,
  subscribeSoundMute,
  toggleSoundMuted,
} from '../../utils/sound';

interface SoundToggleProps {
  className?: string;
}

export const SoundToggle: React.FC<SoundToggleProps> = ({ className = '' }) => {
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());

  useEffect(() => {
    return subscribeSoundMute(setMuted);
  }, []);

  const handleToggle = () => {
    const nextMuted = toggleSoundMuted();
    setMuted(nextMuted);
    if (!nextMuted) {
      playPop();
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      title={muted ? 'Ativar sons do jogo' : 'Silenciar sons do jogo'}
      aria-label={muted ? 'Ativar sons do jogo' : 'Silenciar sons do jogo'}
      className={[
        'inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-btn',
        'bg-surface hover:bg-sand text-ink border-2 border-ink shadow-hard-xs',
        'active:translate-y-[2px] active:shadow-none transition-all cursor-pointer shrink-0 touch-manipulation',
        className,
      ].join(' ')}
    >
      {muted ? <VolumeX size={15} className="text-ink-muted" /> : <Volume2 size={15} />}
    </button>
  );
};
