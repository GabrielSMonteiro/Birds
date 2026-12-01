import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { AnimatedBirdSprite } from '../ui/AnimatedBirdSprite';

export interface FlightSpec {
  id: string;
  fromRect: DOMRect;
  toRect: DOMRect;
  delay?: number;
  duration?: number;
  /** 'to_player' (Ninho -> Jogador) ou 'to_nest' (Jogador -> Ninho Central em devolução) */
  direction?: 'to_player' | 'to_nest';
}

interface BirdFlightOverlayProps {
  flights: FlightSpec[];
  onTakeoff?: (flightId: string) => void;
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
  durationSec: number;
}

interface ImpactBurst {
  id: string;
  x: number;
  y: number;
}

function rectsToFlight(spec: FlightSpec, idx: number): ActiveFlight {
  const x1 = spec.fromRect.left + spec.fromRect.width / 2;
  const y1 = spec.fromRect.top + spec.fromRect.height / 2;
  const x2 = spec.toRect.left + spec.toRect.width / 2;
  const y2 = spec.toRect.top + spec.toRect.height / 2;

  const lateralOffset = (idx % 2 === 0 ? 1 : -1) * 28;
  const midX = (x1 + x2) / 2 + lateralOffset;
  const midY = Math.max(24, Math.min(y1, y2) - 95 - (idx % 3) * 14);

  return {
    ...spec,
    x1,
    y1,
    x2,
    y2,
    midX,
    midY,
    flipX: x2 < x1,
    durationSec: spec.duration ?? 0.78,
  };
}

export const BirdFlightOverlay: React.FC<BirdFlightOverlayProps> = ({
  flights,
  onTakeoff,
  onLand,
  onAllLanded,
}) => {
  const [active, setActive] = useState<ActiveFlight[]>([]);
  const [bursts, setBursts] = useState<ImpactBurst[]>([]);
  const landedIdsRef = useRef<Set<string>>(new Set());
  const takeoffIdsRef = useRef<Set<string>>(new Set());
  const totalCountRef = useRef<number>(0);

  const onTakeoffRef = useRef(onTakeoff);
  const onLandRef = useRef(onLand);
  const onAllLandedRef = useRef(onAllLanded);
  onTakeoffRef.current = onTakeoff;
  onLandRef.current = onLand;
  onAllLandedRef.current = onAllLanded;

  useEffect(() => {
    landedIdsRef.current = new Set();
    takeoffIdsRef.current = new Set();
    setBursts([]);

    if (flights.length === 0) {
      totalCountRef.current = 0;
      setActive([]);
      return;
    }

    const mapped = flights.map((f, i) => rectsToFlight(f, i));
    totalCountRef.current = mapped.length;
    setActive(mapped);

    const timers: number[] = [];
    mapped.forEach((flight) => {
      const delayMs = Math.max(0, Math.round((flight.delay ?? 0) * 1000));
      const tid = window.setTimeout(() => {
        if (takeoffIdsRef.current.has(flight.id)) return;
        takeoffIdsRef.current.add(flight.id);
        onTakeoffRef.current?.(flight.id);
      }, delayMs);
      timers.push(tid);
    });

    return () => {
      timers.forEach((tid) => window.clearTimeout(tid));
    };
  }, [flights]);

  const handleLand = (flight: ActiveFlight) => {
    if (landedIdsRef.current.has(flight.id)) return;
    landedIdsRef.current.add(flight.id);

    const burstId = `burst-${flight.id}`;
    setBursts((prev) => [...prev, { id: burstId, x: flight.x2, y: flight.y2 }]);
    window.setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== burstId));
    }, 650);

    onLandRef.current(flight.id);

    if (totalCountRef.current > 0 && landedIdsRef.current.size >= totalCountRef.current) {
      onAllLandedRef.current?.();
    }
  };

  if (typeof document === 'undefined') return null;
  if (active.length === 0 && bursts.length === 0) return null;

  return createPortal(
    <div className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden">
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
              x: flight.x1 - 29,
              y: flight.y1 - 29,
              scale: 0.65,
              opacity: 0,
            }}
            animate={{
              x: [flight.x1 - 29, flight.midX - 29, flight.x2 - 29],
              y: [flight.y1 - 29, flight.midY - 29, flight.y2 - 29],
              scale: [0.65, 1.24, 0.9],
              opacity: [0, 1, 1],
            }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={{
              duration: flight.durationSec,
              delay: flight.delay ?? 0,
              ease: [0.25, 0.1, 0.25, 1],
              times: [0, 0.45, 1],
            }}
            onAnimationComplete={() => handleLand(flight)}
          >
            <AnimatedBirdSprite
              variant="gold"
              mode="flight"
              direction={flight.flipX ? 'left' : 'right'}
              size={58}
              flapDurationMs={340}
              className="drop-shadow-[0_4px_6px_rgba(90,74,66,0.22)]"
            />
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Partículas de peninhas SVG no ponto de impacto */}
      <AnimatePresence>
        {bursts.map((burst) => (
          <div
            key={burst.id}
            style={{ position: 'fixed', left: burst.x, top: burst.y }}
            className="pointer-events-none"
          >
            {[
              { dx: -26, dy: -20, rot: -35, fill: '#F3B7C9' },
              { dx: 24, dy: -24, rot: 40, fill: '#F5C86B' },
              { dx: -18, dy: 22, rot: -55, fill: '#A7D3F0' },
              { dx: 22, dy: 18, rot: 50, fill: '#FFFDF9' },
            ].map((p, idx) => (
              <motion.svg
                key={idx}
                width="12"
                height="20"
                viewBox="0 0 12 20"
                initial={{ x: 0, y: 0, opacity: 1, scale: 0.8, rotate: 0 }}
                animate={{ x: p.dx, y: p.dy, opacity: 0, scale: 1.05, rotate: p.rot }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
                className="absolute -left-1.5 -top-2.5"
              >
                <path
                  d="M 6 2 Q 10 8 8 15 Q 6 18 6 19 Q 6 18 4 15 Q 2 8 6 2 Z"
                  fill={p.fill}
                  stroke="#5A4A42"
                  strokeWidth="1"
                />
              </motion.svg>
            ))}
          </div>
        ))}
      </AnimatePresence>
    </div>,
    document.body
  );
};
