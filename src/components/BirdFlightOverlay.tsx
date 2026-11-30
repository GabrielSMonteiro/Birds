import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FlyingBird } from './FlyingBird';
import { sounds } from '../utils/audio';

export interface FlightTarget {
  playerId: string;
  count: number; // 1 ou 2 pássaros
  targetRect: DOMRect;
}

interface BirdFlightOverlayProps {
  nestRect: DOMRect | null;
  targets: FlightTarget[];
  onComplete?: () => void;
}

interface ActiveFlightBird {
  id: string;
  playerId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  midX: number;
  midY: number;
  flipX: number;
  delay: number;
}

export const BirdFlightOverlay: React.FC<BirdFlightOverlayProps> = ({
  nestRect,
  targets,
  onComplete,
}) => {
  const [flyingBirds, setFlyingBirds] = useState<ActiveFlightBird[]>([]);
  const [completedCount, setCompletedCount] = useState(0);

  useEffect(() => {
    if (!nestRect || targets.length === 0) return;

    const x1 = nestRect.left + nestRect.width / 2;
    const y1 = nestRect.top + nestRect.height / 2;

    const birdsToLaunch: ActiveFlightBird[] = [];

    targets.forEach((target, targetIdx) => {
      const x2 = target.targetRect.left + target.targetRect.width / 2;
      const y2 = target.targetRect.top + target.targetRect.height / 2;
      const flipX = x2 < x1 ? -1 : 1;
      const midX = (x1 + x2) / 2 + (targetIdx % 2 === 0 ? 30 : -30);
      const midY = Math.min(y1, y2) - 100;

      for (let i = 0; i < target.count; i++) {
        birdsToLaunch.push({
          id: `bird-${target.playerId}-${i}-${Date.now()}`,
          playerId: target.playerId,
          x1,
          y1,
          x2,
          y2,
          midX,
          midY: midY + (i === 1 ? -30 : 0),
          flipX,
          delay: (targetIdx * 0.2) + (i * 0.18),
        });
      }
    });

    setFlyingBirds(birdsToLaunch);
    setCompletedCount(0);
  }, [nestRect, targets]);

  const handleBirdDone = (bird: ActiveFlightBird) => {
    sounds.playChirp();
    
    // Dispara tremor no elemento alvo
    const el = document.getElementById(`player-card-${bird.playerId}`);
    if (el) {
      el.classList.add('animate-shake');
      setTimeout(() => el.classList.remove('animate-shake'), 400);
    }

    setCompletedCount(prev => {
      const next = prev + 1;
      if (next >= flyingBirds.length && onComplete) {
        setTimeout(onComplete, 500);
      }
      return next;
    });
  };

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      <AnimatePresence>
        {flyingBirds.map(bird => (
          <motion.div
            key={bird.id}
            initial={{
              x: bird.x1 - 24,
              y: bird.y1 - 24,
              scale: 0.5,
              opacity: 0,
            }}
            animate={{
              x: [bird.x1 - 24, bird.midX - 24, bird.x2 - 24],
              y: [bird.y1 - 24, bird.midY - 24, bird.y2 - 24],
              scale: [0.5, 1.25, 0.9],
              opacity: [0, 1, 1],
            }}
            transition={{
              duration: 0.85,
              delay: bird.delay,
              ease: [0.25, 0.1, 0.25, 1],
            }}
            onAnimationComplete={() => handleBirdDone(bird)}
            className="absolute top-0 left-0"
            style={{
              transformOrigin: 'center center',
            }}
          >
            <div style={{ transform: `scaleX(${bird.flipX})` }}>
              <FlyingBird size={48} />
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
