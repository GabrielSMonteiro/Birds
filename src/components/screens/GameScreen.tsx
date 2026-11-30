import React, { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RefreshCw, Feather, Copy, Check } from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';
import { CentralNest } from '../game/CentralNest';
import { QuestionCard } from '../game/QuestionCard';
import { AnswerSlate } from '../game/AnswerSlate';
import { PlayerSeat } from '../game/PlayerSeat';
import { BirdFlightOverlay } from '../game/BirdFlightOverlay';
import type { PlayerSeatData } from '../game/PlayerSeat';
import type { FlightSpec } from '../game/BirdFlightOverlay';
import type { BirdId } from '../birds/BirdAvatar';
import allQuestions from '../../data/perguntas.json';

interface Question { id: number; categoria: string; texto: string; }

const MOCK_BIRDS: BirdId[] = [
  'tucano', 'arara', 'bem-te-vi', 'pombo', 'coruja', 'flamingo',
  'pinguim', 'beija-flor', 'calopsita', 'galo', 'patinho', 'pardal',
];
const MOCK_NAMES = [
  'Gabriel', 'Bia', 'Rafa', 'Carol', 'Duda', 'Lucas',
  'Ana', 'João', 'Pedro', 'Lara', 'Thiago', 'Sofia',
];

function makeMockPlayers(): PlayerSeatData[] {
  return MOCK_BIRDS.map((birdId, i) => ({
    id: `player-${i}`,
    name: MOCK_NAMES[i],
    birdId,
    birdCount: 0,
    isHost: i === 0,
    isReady: undefined,
    isConnected: true,
  }));
}

function pickRandom<T>(arr: T[], n: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

interface GameScreenProps {
  playerName: string;
  playerBirdId: BirdId;
  roomCode?: string;
}

const ROUND_SECONDS = 45;

export const GameScreen: React.FC<GameScreenProps> = ({
  playerName,
  playerBirdId,
  roomCode = 'BANDO',
}) => {
  const isDesktop = useIsDesktop();

  const [players, setPlayers] = useState<PlayerSeatData[]>(() => {
    const list = makeMockPlayers();
    list[0] = { ...list[0], name: playerName, birdId: playerBirdId, isHost: true };
    return list;
  });

  const [birdPool, setBirdPool] = useState(72);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [endsAt, setEndsAt] = useState(() => new Date(Date.now() + ROUND_SECONDS * 1000).toISOString());
  const [lockedAnswer, setLockedAnswer] = useState<string | null>(null);
  const [shakingIds, setShakingIds] = useState<Set<string>>(new Set());
  const [flights, setFlights] = useState<FlightSpec[]>([]);
  const [isSimulating, setIsSimulating] = useState(false);
  const [scorePops, setScorePops] = useState<{ id: string; rect: DOMRect; key: string }[]>([]);
  const [readySet, setReadySet] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

  const nestRef = useRef<HTMLDivElement>(null);
  const seatRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const flightPlayerMapRef = useRef<Map<string, string>>(new Map());

  const question = (allQuestions as Question[])[questionIdx % allQuestions.length];

  const handleCopyRoom = () => {
    navigator.clipboard?.writeText(roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const nextQuestion = () => {
    setQuestionIdx((i) => i + 1);
    setEndsAt(new Date(Date.now() + ROUND_SECONDS * 1000).toISOString());
    setLockedAnswer(null);
    setReadySet(new Set());
    setPlayers((prev) => prev.map((p) => ({ ...p, isReady: undefined })));
  };

  const handleSubmit = (text: string) => {
    setLockedAnswer(text);
    setReadySet((prev) => new Set([...prev, players[0].id]));
    setPlayers((prev) =>
      prev.map((p) => (p.id === players[0].id ? { ...p, isReady: true } : p))
    );

    // Simula outros jogadores respondendo gradualmente
    let delay = 500;
    players.slice(1).forEach((p) => {
      const d = delay;
      setTimeout(() => {
        setReadySet((prev) => new Set([...prev, p.id]));
        setPlayers((prev) =>
          prev.map((pl) => (pl.id === p.id ? { ...pl, isReady: true } : pl))
        );
      }, d);
      delay += Math.random() * 900 + 250;
    });
  };

  const simulateFlight = useCallback(() => {
    if (!nestRef.current || isSimulating) return;
    const fromRect = nestRef.current.getBoundingClientRect();
    if (fromRect.width === 0) return;

    setIsSimulating(true);

    // Escolhe 3 jogadores aleatórios para receber +1 ou +2 pássaros
    const losers = pickRandom(players, 3);
    const penalties = losers.map((p, i) => ({
      id: p.id,
      penalty: i === 0 ? 2 : 1,
    }));

    const newFlights: FlightSpec[] = [];
    const newFlightMap = new Map<string, string>();
    let totalBirds = 0;

    penalties.forEach(({ id, penalty }, idx) => {
      const seatEl = seatRefs.current.get(id);
      if (!seatEl) return;
      const toRect = seatEl.getBoundingClientRect();
      if (toRect.width === 0) return;

      totalBirds += penalty;

      for (let i = 0; i < penalty; i++) {
        const flightId = `${id}__bird-${i}__${Date.now()}`;
        newFlightMap.set(flightId, id);
        newFlights.push({
          id: flightId,
          fromRect,
          toRect,
          delay: idx * 0.16 + i * 0.2,
        });
      }
    });

    if (newFlights.length === 0) {
      setIsSimulating(false);
      return;
    }

    flightPlayerMapRef.current = newFlightMap;
    setBirdPool((prev) => Math.max(0, prev - totalBirds));
    setFlights(newFlights);
  }, [players, isSimulating]);

  const handleBirdLand = useCallback((flightId: string) => {
    const playerId = flightPlayerMapRef.current.get(flightId);
    if (!playerId) return;

    // Incrementa 1 pássaro no jogador que recebeu
    setPlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, birdCount: p.birdCount + 1 } : p))
    );

    // Dispara tremor no card do jogador
    setShakingIds((prev) => new Set(prev).add(playerId));
    setTimeout(() => {
      setShakingIds((prev) => {
        const next = new Set(prev);
        next.delete(playerId);
        return next;
      });
    }, 450);

    // Pop visual "+1" acima do card
    const seatEl = seatRefs.current.get(playerId);
    if (seatEl) {
      const rect = seatEl.getBoundingClientRect();
      const popKey = `${flightId}-pop`;
      setScorePops((prev) => [...prev, { id: playerId, rect, key: popKey }]);
      setTimeout(() => {
        setScorePops((prev) => prev.filter((item) => item.key !== popKey));
      }, 850);
    }
  }, []);

  const handleAllLanded = useCallback(() => {
    setFlights([]);
    setTimeout(() => setIsSimulating(false), 250);
  }, []);

  const setSeatRef = useCallback((id: string) => (el: HTMLDivElement | null) => {
    if (el) {
      seatRefs.current.set(id, el);
    } else {
      seatRefs.current.delete(id);
    }
  }, []);

  const left6 = players.slice(0, 6);
  const right6 = players.slice(6, 12);
  const topRow = players.slice(0, 4);
  const midRow = players.slice(4, 8);
  const botRow = players.slice(8, 12);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-paper pb-20">

      {/* Header da mesa */}
      <header className="border-b-2 border-ink bg-surface px-4 py-2 flex items-center justify-between shadow-hard-xs">
        <div className="flex items-center gap-2">
          <Feather size={16} className="text-nest" />
          <span className="font-display font-extrabold text-sm text-ink">Voe Junto</span>
          <button
            type="button"
            onClick={handleCopyRoom}
            title="Copiar código da sala"
            className="inline-flex items-center gap-1 px-2 py-0.5 bg-sand border border-ink rounded-full text-xs font-display font-bold tracking-widest text-ink hover:bg-nest/30 transition-colors"
          >
            <span>{roomCode.slice(0, 4)}</span>
            {copied ? <Check size={11} className="text-flow-green" /> : <Copy size={11} className="text-ink-muted" />}
          </button>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline text-xs font-sans text-ink-muted font-semibold">
            {players.length} jogadores
          </span>
          <TactileButton variant="secondary" size="sm" onClick={nextQuestion}>
            <RefreshCw size={13} />
            Próxima Pergunta
          </TactileButton>
        </div>
      </header>

      {isDesktop ? (
        /* ================================================================
           LAYOUT DESKTOP (>= 768px): colunas laterais + centro
           ================================================================ */
        <div className="flex flex-1 gap-4 p-4 max-w-6xl w-full mx-auto">

          {/* Coluna esquerda — 6 jogadores */}
          <div className="flex flex-col gap-2 w-36 shrink-0 justify-center">
            {left6.map((p) => (
              <PlayerSeat
                key={p.id}
                player={{ ...p, isReady: readySet.has(p.id) ? true : p.isReady }}
                isShaking={shakingIds.has(p.id)}
                isCurrentPlayer={p.id === players[0].id}
                ref={setSeatRef(p.id)}
              />
            ))}
          </div>

          {/* Centro */}
          <div className="flex-1 flex flex-col items-center justify-center gap-4">
            <CentralNest
              ref={nestRef}
              birdCount={birdPool}
              totalPlayers={players.length}
            />

            <QuestionCard
              question={question.texto}
              category={question.categoria}
              durationSeconds={ROUND_SECONDS}
              endsAt={endsAt}
              round={questionIdx + 1}
            />

            <AnswerSlate
              onSubmit={handleSubmit}
              lockedAnswer={lockedAnswer}
              onUnlock={() => setLockedAnswer(null)}
            />

            <TactileButton
              variant="danger"
              size="md"
              onClick={simulateFlight}
              disabled={isSimulating}
            >
              <Feather size={16} />
              Simular Revoada (+1 / +2 pássaros)
            </TactileButton>
          </div>

          {/* Coluna direita — 6 jogadores */}
          <div className="flex flex-col gap-2 w-36 shrink-0 justify-center">
            {right6.map((p) => (
              <PlayerSeat
                key={p.id}
                player={{ ...p, isReady: readySet.has(p.id) ? true : p.isReady }}
                isShaking={shakingIds.has(p.id)}
                isCurrentPlayer={p.id === players[0].id}
                ref={setSeatRef(p.id)}
              />
            ))}
          </div>
        </div>
      ) : (
        /* ================================================================
           LAYOUT MOBILE (< 768px): grade compacta 4 colunas + centro
           ================================================================ */
        <div className="flex flex-col flex-1">

          {/* Topo — 4 jogadores */}
          <div className="grid grid-cols-4 gap-1.5 p-2 border-b border-ink/15">
            {topRow.map((p) => (
              <PlayerSeat
                key={p.id}
                player={{ ...p, isReady: readySet.has(p.id) ? true : p.isReady }}
                isShaking={shakingIds.has(p.id)}
                compact
                isCurrentPlayer={p.id === players[0].id}
                ref={setSeatRef(p.id)}
              />
            ))}
          </div>

          {/* Centro mobile */}
          <div className="flex flex-col items-center gap-3 px-3 py-3">
            <CentralNest
              ref={nestRef}
              birdCount={birdPool}
              totalPlayers={players.length}
            />

            <QuestionCard
              question={question.texto}
              category={question.categoria}
              durationSeconds={ROUND_SECONDS}
              endsAt={endsAt}
              round={questionIdx + 1}
            />

            <AnswerSlate
              onSubmit={handleSubmit}
              lockedAnswer={lockedAnswer}
              onUnlock={() => setLockedAnswer(null)}
            />

            <TactileButton
              variant="danger"
              size="sm"
              fullWidth
              onClick={simulateFlight}
              disabled={isSimulating}
            >
              <Feather size={14} />
              Simular Revoada (+1 / +2 pássaros)
            </TactileButton>
          </div>

          {/* Meio — 4 jogadores */}
          <div className="grid grid-cols-4 gap-1.5 p-2 border-t border-ink/15">
            {midRow.map((p) => (
              <PlayerSeat
                key={p.id}
                player={{ ...p, isReady: readySet.has(p.id) ? true : p.isReady }}
                isShaking={shakingIds.has(p.id)}
                compact
                isCurrentPlayer={p.id === players[0].id}
                ref={setSeatRef(p.id)}
              />
            ))}
          </div>

          {/* Rodapé — 4 jogadores */}
          <div className="grid grid-cols-4 gap-1.5 p-2 border-t border-ink/15">
            {botRow.map((p) => (
              <PlayerSeat
                key={p.id}
                player={{ ...p, isReady: readySet.has(p.id) ? true : p.isReady }}
                isShaking={shakingIds.has(p.id)}
                compact
                isCurrentPlayer={p.id === players[0].id}
                ref={setSeatRef(p.id)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Score pops (+1 em coral ao pousar cada pássaro) */}
      <AnimatePresence>
        {scorePops.map(({ rect, key }) => (
          <motion.div
            key={key}
            initial={{ opacity: 1, y: 0, scale: 0.8 }}
            animate={{ opacity: 0, y: -28, scale: 1.25 }}
            transition={{ duration: 0.75, ease: 'easeOut' }}
            className="fixed pointer-events-none z-50 font-display font-extrabold text-rebel-coral text-lg drop-shadow-[0_1px_0_#262322]"
            style={{
              left: rect.left + rect.width / 2 - 12,
              top: rect.top - 6,
            }}
          >
            +1
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Overlay de voo de pássaros */}
      <BirdFlightOverlay
        flights={flights}
        onLand={handleBirdLand}
        onAllLanded={handleAllLanded}
      />
    </div>
  );
};
