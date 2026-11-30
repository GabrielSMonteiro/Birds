import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FlyingBird } from '../birds/FlyingBird';

export interface FlightSpec {
  id: string;
  fromRect: DOMRect;
  toRect: DOMRect;
  delay?: number;
}

interface BirdFlightOverlayProps {
  flights: FlightSpec[];
  onLand: (flightId: string) => void;
  onAllLanded?: () => void;
}

interface ActiveFlight extends FlightSpec {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  midX: number;
  midY: number;
  flipX: boolean;
}

function rectsToFlight(spec: FlightSpec, idx: number): ActiveFlight {
  const x1 = spec.fromRect.left + spec.fromRect.width / 2;
  const y1 = spec.fromRect.top + spec.fromRect.height / 2;
  const x2 = spec.toRect.left + spec.toRect.width / 2;
  const y2 = spec.toRect.top + spec.toRect.height / 2;

  // Arco parabólico: ponto médio elevado acima do menor Y
  const lateralOffset = (idx % 2 === 0 ? 1 : -1) * 28;
  const midX = (x1 + x2) / 2 + lateralOffset;
  const midY = Math.max(24, Math.min(y1, y2) - 95 - (idx % 3) * 14);

  return {
    ...spec,
    x1, y1, x2, y2, midX, midY,
    flipX: x2 < x1,
  };
}

export const BirdFlightOverlay: React.FC<BirdFlightOverlayProps> = ({
  flights,
  onLand,
  onAllLanded,
}) => {
  const [active, setActive] = useState<ActiveFlight[]>([]);
  const landedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    landedIdsRef.current = new Set();
    if (flights.length === 0) {
      setActive([]);
      return;
    }
    setActive(flights.map((f, i) => rectsToFlight(f, i)));
  }, [flights]);

  const handleLand = (flightId: string) => {
    if (landedIdsRef.current.has(flightId)) return;
    landedIdsRef.current.add(flightId);
    onLand(flightId);
    if (landedIdsRef.current.size >= active.length && onAllLanded) {
      onAllLanded();
    }
  };

  if (active.length === 0) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      <AnimatePresence>
        {active.map((flight) => (
          <motion.div
            key={flight.id}
            style={{
              position: 'fixed',
              left: 0,
              top: 0,
              pointerEvents: 'none',
            }}
            initial={{
              x: flight.x1 - 24,
              y: flight.y1 - 20,
              scale: 0.6,
              opacity: 0,
            }}
            animate={{
              x: [
                flight.x1 - 24,
                flight.midX - 24,
                flight.x2 - 24,
              ],
              y: [
                flight.y1 - 20,
                flight.midY - 20,
                flight.y2 - 20,
              ],
              scale: [0.6, 1.2, 0.88],
              opacity: [0, 1, 1],
            }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={{
              duration: 0.85,
              delay: flight.delay ?? 0,
              ease: [0.25, 0.1, 0.25, 1],
              times: [0, 0.45, 1],
            }}
            onAnimationComplete={() => handleLand(flight.id)}
          >
            <FlyingBird flipX={flight.flipX} size={48} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
