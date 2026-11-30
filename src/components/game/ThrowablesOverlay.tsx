import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import type {
  ActiveBirdCall,
  ThrowableItem,
  ThrowItemPayload,
} from '../../hooks/useRoomReactions';
import {
  playFlowerChime,
  playPaperBonk,
  playTomatoSplat,
} from '../../utils/sound';

interface ThrowablesOverlayProps {
  throws: ThrowItemPayload[];
  activeBirdCalls: ActiveBirdCall[];
}

interface FlyingProjectile {
  id: string;
  toPlayerId: string;
  item: ThrowableItem;
  x1: number;
  y1: number;
  midX: number;
  midY: number;
  x2: number;
  y2: number;
  spinDeg: number;
}

interface TomatoSplatState {
  id: string;
  toPlayerId: string;
  offsetXRatio: number;
  offsetYRatio: number;
  rotation: number;
  x: number;
  y: number;
}

interface PaperBonkState {
  id: string;
  x: number;
  y: number;
  bounceDir: number;
}

interface FlowerBurstState {
  id: string;
  x: number;
  y: number;
}

interface BirdCallBubblePos {
  id: string;
  playerId: string;
  label: string;
  x: number;
  y: number;
}

const ITEM_SRC: Record<ThrowableItem, string> = {
  tomato: '/art/tomato.webp',
  paper: '/art/paper-ball.webp',
  flower: '/art/flower.webp',
};

const MAX_PROJECTILES = 12;
const MAX_SPLATS_PER_PLAYER = 3;
const SPLAT_DURATION_MS = 3600;
const FLIGHT_DURATION_SEC = 0.42;

function findVisiblePlayerElement(playerId: string): HTMLElement | null {
  if (typeof document === 'undefined' || !playerId) return null;
  const escaped =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(playerId)
      : playerId.replace(/"/g, '\\"');
  const nodes = document.querySelectorAll<HTMLElement>(
    `[data-player-seat-id="${escaped}"]`
  );
  for (const el of nodes) {
    if (!el.isConnected) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return null;
}

function triggerElementShake(playerId: string): void {
  const el = findVisiblePlayerElement(playerId);
  if (!el || typeof el.animate !== 'function') return;
  try {
    el.animate(
      [
        { transform: 'translate3d(0, 0, 0) rotate(0deg)' },
        { transform: 'translate3d(-6px, -1px, 0) rotate(-2.5deg)' },
        { transform: 'translate3d(6px, 1px, 0) rotate(2.5deg)' },
        { transform: 'translate3d(-4px, 0, 0) rotate(-1.5deg)' },
        { transform: 'translate3d(3px, 0, 0) rotate(1deg)' },
        { transform: 'translate3d(0, 0, 0) rotate(0deg)' },
      ],
      { duration: 360, easing: 'ease-out' }
    );
  } catch {
    // ignore Web Animations API fallback
  }
}

function triggerElementHop(playerId: string): void {
  const el = findVisiblePlayerElement(playerId);
  if (!el || typeof el.animate !== 'function') return;
  try {
    el.animate(
      [
        { transform: 'translate3d(0, 0, 0) scale(1) rotate(0deg)' },
        { transform: 'translate3d(0, -7px, 0) scale(1.07) rotate(-4deg)' },
        { transform: 'translate3d(0, -2px, 0) scale(0.98) rotate(3.5deg)' },
        { transform: 'translate3d(0, -4px, 0) scale(1.03) rotate(-1.5deg)' },
        { transform: 'translate3d(0, 0, 0) scale(1) rotate(0deg)' },
      ],
      { duration: 480, easing: 'ease-out' }
    );
  } catch {
    // ignore
  }
}

export const ThrowablesOverlay: React.FC<ThrowablesOverlayProps> = ({
  throws,
  activeBirdCalls,
}) => {
  const [projectiles, setProjectiles] = useState<FlyingProjectile[]>([]);
  const [splats, setSplats] = useState<TomatoSplatState[]>([]);
  const [bonks, setBonks] = useState<PaperBonkState[]>([]);
  const [flowerBursts, setFlowerBursts] = useState<FlowerBurstState[]>([]);
  const [callBubbles, setCallBubbles] = useState<BirdCallBubblePos[]>([]);

  const seenThrowIdsRef = useRef<Set<string>>(new Set());
  const seenCallIdsRef = useRef<Set<string>>(new Set());
  const landedIdsRef = useRef<Set<string>>(new Set());
  const timersRef = useRef<number[]>([]);

  // Limpa timers ao desmontar
  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  // Dispara projéteis novos vindos do Broadcast
  useEffect(() => {
    if (throws.length === 0) return;

    const newlyAdded: FlyingProjectile[] = [];

    for (const t of throws) {
      if (seenThrowIdsRef.current.has(t.id)) continue;
      seenThrowIdsRef.current.add(t.id);

      const targetEl = findVisiblePlayerElement(t.toPlayerId);
      if (!targetEl) continue;

      const toRect = targetEl.getBoundingClientRect();
      const fromEl = findVisiblePlayerElement(t.fromPlayerId);
      const fromRect = fromEl?.getBoundingClientRect() ?? null;

      const x1 = fromRect
        ? fromRect.left + fromRect.width / 2
        : window.innerWidth * 0.5 + (Math.random() - 0.5) * 140;
      const y1 = fromRect
        ? fromRect.top + fromRect.height / 2
        : window.innerHeight - 48;

      const x2 = toRect.left + toRect.width / 2 + (Math.random() - 0.5) * Math.min(26, toRect.width * 0.28);
      const y2 = toRect.top + toRect.height / 2 + (Math.random() - 0.5) * Math.min(20, toRect.height * 0.25);

      const midX = (x1 + x2) / 2 + (Math.random() - 0.5) * 32;
      const midY = Math.max(20, Math.min(y1, y2) - 85 - Math.random() * 35);

      newlyAdded.push({
        id: t.id,
        toPlayerId: t.toPlayerId,
        item: t.item,
        x1,
        y1,
        midX,
        midY,
        x2,
        y2,
        spinDeg: x2 >= x1 ? 420 : -420,
      });
    }

    if (newlyAdded.length > 0) {
      setProjectiles((prev) => [...prev, ...newlyAdded].slice(-MAX_PROJECTILES));
    }
  }, [throws]);

  // Posiciona balõezinhos de canto e dispara pulo no card do jogador que cantou
  useEffect(() => {
    const syncBubbles = () => {
      const next: BirdCallBubblePos[] = [];
      for (const call of activeBirdCalls) {
        const el = findVisiblePlayerElement(call.playerId);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        next.push({
          id: call.id,
          playerId: call.playerId,
          label: call.label,
          x: rect.left + rect.width / 2,
          y: Math.max(18, rect.top - 10),
        });
      }
      setCallBubbles(next);
    };

    for (const call of activeBirdCalls) {
      if (!seenCallIdsRef.current.has(call.id)) {
        seenCallIdsRef.current.add(call.id);
        triggerElementHop(call.playerId);
      }
    }

    syncBubbles();

    if (activeBirdCalls.length === 0) return;

    window.addEventListener('scroll', syncBubbles, { passive: true });
    window.addEventListener('resize', syncBubbles, { passive: true });
    return () => {
      window.removeEventListener('scroll', syncBubbles);
      window.removeEventListener('resize', syncBubbles);
    };
  }, [activeBirdCalls]);

  // Mantém manchas de tomate grudadas no card alvo mesmo se o usuário rolar a página
  useEffect(() => {
    if (splats.length === 0) return;

    const reposition = () => {
      setSplats((prev) =>
        prev.map((s) => {
          const el = findVisiblePlayerElement(s.toPlayerId);
          if (!el) return s;
          const r = el.getBoundingClientRect();
          return {
            ...s,
            x: r.left + r.width * s.offsetXRatio,
            y: r.top + r.height * s.offsetYRatio,
          };
        })
      );
    };

    window.addEventListener('scroll', reposition, { passive: true });
    window.addEventListener('resize', reposition, { passive: true });
    return () => {
      window.removeEventListener('scroll', reposition);
      window.removeEventListener('resize', reposition);
    };
  }, [splats.length]);

  const handleImpact = (proj: FlyingProjectile) => {
    if (landedIdsRef.current.has(proj.id)) return;
    landedIdsRef.current.add(proj.id);

    setProjectiles((prev) => prev.filter((p) => p.id !== proj.id));
    triggerElementShake(proj.toPlayerId);

    const targetEl = findVisiblePlayerElement(proj.toPlayerId);
    const rect = targetEl?.getBoundingClientRect() ?? null;
    const impactX = rect ? rect.left + rect.width / 2 : proj.x2;
    const impactY = rect ? rect.top + rect.height / 2 : proj.y2;

    if (proj.item === 'tomato') {
      playTomatoSplat();
      const offsetXRatio = 0.32 + Math.random() * 0.36;
      const offsetYRatio = 0.28 + Math.random() * 0.34;
      const splat: TomatoSplatState = {
        id: `splat-${proj.id}`,
        toPlayerId: proj.toPlayerId,
        offsetXRatio,
        offsetYRatio,
        rotation: (Math.random() - 0.5) * 44,
        x: rect ? rect.left + rect.width * offsetXRatio : impactX,
        y: rect ? rect.top + rect.height * offsetYRatio : impactY,
      };

      setSplats((prev) => {
        const samePlayer = prev.filter((s) => s.toPlayerId === proj.toPlayerId);
        const others = prev.filter((s) => s.toPlayerId !== proj.toPlayerId);
        const trimmed = [...samePlayer.slice(-(MAX_SPLATS_PER_PLAYER - 1)), splat];
        return [...others, ...trimmed];
      });

      const tid = window.setTimeout(() => {
        setSplats((prev) => prev.filter((s) => s.id !== splat.id));
      }, SPLAT_DURATION_MS);
      timersRef.current.push(tid);
      return;
    }

    if (proj.item === 'paper') {
      playPaperBonk();
      const bonk: PaperBonkState = {
        id: `bonk-${proj.id}`,
        x: impactX,
        y: impactY,
        bounceDir: proj.x2 >= proj.x1 ? 1 : -1,
      };
      setBonks((prev) => [...prev.slice(-8), bonk]);
      const tid = window.setTimeout(() => {
        setBonks((prev) => prev.filter((b) => b.id !== bonk.id));
      }, 650);
      timersRef.current.push(tid);
      return;
    }

    // Florzinha
    playFlowerChime();
    const burst: FlowerBurstState = {
      id: `flower-${proj.id}`,
      x: impactX,
      y: impactY,
    };
    setFlowerBursts((prev) => [...prev.slice(-8), burst]);
    const tid = window.setTimeout(() => {
      setFlowerBursts((prev) => prev.filter((f) => f.id !== burst.id));
    }, 900);
    timersRef.current.push(tid);
  };

  if (typeof document === 'undefined') return null;

  const hasContent =
    projectiles.length > 0 ||
    splats.length > 0 ||
    bonks.length > 0 ||
    flowerBursts.length > 0 ||
    callBubbles.length > 0;

  if (!hasContent) return null;

  return createPortal(
    <div className="fixed inset-0 pointer-events-none z-[9998] overflow-hidden select-none">
      {/* 1. Manchas de tomate escorrendo suavemente nos cards atingidos */}
      <AnimatePresence>
        {splats.map((s) => (
          <motion.img
            key={s.id}
            src="/art/tomato-splat.webp"
            alt=""
            draggable={false}
            initial={{ scale: 0.35, opacity: 0.95, y: 0 }}
            animate={{
              scale: [0.35, 1.12, 1, 1],
              opacity: [0.95, 1, 0.95, 0],
              y: [0, 0, 12, 22],
            }}
            exit={{ opacity: 0 }}
            transition={{
              duration: SPLAT_DURATION_MS / 1000,
              times: [0, 0.08, 0.72, 1],
              ease: 'easeOut',
            }}
            style={{
              position: 'fixed',
              left: s.x - 32,
              top: s.y - 32,
              width: 64,
              height: 64,
              rotate: s.rotation,
            }}
            className="object-contain drop-shadow-[0_3px_5px_rgba(90,74,66,0.22)]"
          />
        ))}
      </AnimatePresence>

      {/* 2. Projéteis voando em arco parabólico */}
      <AnimatePresence>
        {projectiles.map((proj) => (
          <motion.img
            key={proj.id}
            src={ITEM_SRC[proj.item]}
            alt=""
            draggable={false}
            style={{
              position: 'fixed',
              left: 0,
              top: 0,
              width: 44,
              height: 44,
            }}
            initial={{
              x: proj.x1 - 22,
              y: proj.y1 - 22,
              scale: 0.7,
              rotate: 0,
              opacity: 0.9,
            }}
            animate={{
              x: [proj.x1 - 22, proj.midX - 22, proj.x2 - 22],
              y: [proj.y1 - 22, proj.midY - 22, proj.y2 - 22],
              scale: [0.7, 1.2, 0.95],
              rotate: [0, proj.spinDeg * 0.55, proj.spinDeg],
              opacity: [0.9, 1, 1],
            }}
            exit={{ opacity: 0, scale: 0.4 }}
            transition={{
              duration: FLIGHT_DURATION_SEC,
              ease: [0.22, 0.12, 0.28, 1],
              times: [0, 0.48, 1],
            }}
            onAnimationComplete={() => handleImpact(proj)}
            className="object-contain drop-shadow-[0_5px_8px_rgba(90,74,66,0.28)]"
          />
        ))}
      </AnimatePresence>

      {/* 3. Quique da bolinha de papel + destaque POF! */}
      <AnimatePresence>
        {bonks.map((b) => (
          <div
            key={b.id}
            style={{ position: 'fixed', left: b.x, top: b.y }}
            className="pointer-events-none"
          >
            <motion.img
              src="/art/paper-ball.webp"
              alt=""
              draggable={false}
              initial={{ x: -18, y: -18, scale: 0.95, rotate: 0, opacity: 1 }}
              animate={{
                x: b.bounceDir * 44 - 18,
                y: [ -18, -42, 18 ],
                scale: [0.95, 0.85, 0.65],
                rotate: b.bounceDir * 240,
                opacity: [1, 1, 0],
              }}
              transition={{ duration: 0.58, ease: 'easeOut' }}
              style={{ width: 36, height: 36 }}
              className="object-contain"
            />
            <motion.span
              initial={{ opacity: 0, scale: 0.6, y: -6 }}
              animate={{ opacity: [0, 1, 1, 0], scale: [0.6, 1.15, 1, 0.9], y: -28 }}
              transition={{ duration: 0.58, times: [0, 0.2, 0.65, 1] }}
              className="absolute -left-5 -top-4 px-1.5 py-0.5 rounded-full bg-surface border border-sepia shadow-hard-xs font-display font-extrabold text-[11px] text-ink whitespace-nowrap"
            >
              POF!
            </motion.span>
          </div>
        ))}
      </AnimatePresence>

      {/* 4. Chuva de 4 pétalas pastel ao receber florzinha */}
      <AnimatePresence>
        {flowerBursts.map((f) => (
          <div
            key={f.id}
            style={{ position: 'fixed', left: f.x, top: f.y }}
            className="pointer-events-none"
          >
            <motion.img
              src="/art/flower.webp"
              alt=""
              draggable={false}
              initial={{ x: -20, y: -20, scale: 0.5, opacity: 1, rotate: -10 }}
              animate={{ x: -20, y: -34, scale: [0.5, 1.15, 0.95], opacity: [1, 1, 0], rotate: 12 }}
              transition={{ duration: 0.82, ease: 'easeOut' }}
              style={{ width: 40, height: 40 }}
              className="object-contain"
            />
            {[
              { dx: -30, dy: -22, rot: -40, fill: '#F7D060' },
              { dx: 30, dy: -24, rot: 45, fill: '#F3B7C9' },
              { dx: -24, dy: 20, rot: -65, fill: '#A7D3F0' },
              { dx: 26, dy: 18, rot: 55, fill: '#B8E4C9' },
            ].map((p, idx) => (
              <motion.svg
                key={idx}
                width="14"
                height="14"
                viewBox="0 0 14 14"
                initial={{ x: 0, y: 0, opacity: 1, scale: 0.7, rotate: 0 }}
                animate={{
                  x: p.dx,
                  y: p.dy,
                  opacity: [1, 1, 0],
                  scale: [0.7, 1.1, 0.8],
                  rotate: p.rot,
                }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
                className="absolute -left-2 -top-2"
              >
                <path
                  d="M7 1 C10 3, 12 7, 7 13 C2 7, 4 3, 7 1 Z"
                  fill={p.fill}
                  stroke="#5A4A42"
                  strokeWidth="1"
                />
              </motion.svg>
            ))}
          </div>
        ))}
      </AnimatePresence>

      {/* 5. Balõezinhos de fala estilo papelaria quando um pássaro canta */}
      <AnimatePresence>
        {callBubbles.map((bubble) => (
          <motion.div
            key={bubble.id}
            initial={{ opacity: 0, y: 8, scale: 0.72 }}
            animate={{ opacity: 1, y: -4, scale: 1 }}
            exit={{ opacity: 0, y: -14, scale: 0.85 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            style={{
              position: 'fixed',
              left: bubble.x,
              top: bubble.y,
              transform: 'translate(-50%, -100%)',
            }}
            className="pointer-events-none"
          >
            <div className="relative -translate-x-1/2 -translate-y-full px-2.5 py-1 rounded-full bg-surface border-[1.5px] border-sepia shadow-hard-xs font-display font-extrabold text-xs text-ink whitespace-nowrap">
              {bubble.label}
              <span
                className="absolute left-1/2 -bottom-[5px] -translate-x-1/2 w-2 h-2 bg-surface border-r-[1.5px] border-b-[1.5px] border-sepia rotate-45"
                aria-hidden="true"
              />
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body
  );
};
