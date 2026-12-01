import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Award, Check, Flame, Medal, Trash2, Trophy, X } from 'lucide-react';
import { TactileCard } from './TactileCard';
import { BIRD_LIST } from '../birds/BirdAvatar';
import {
  clearFlightDiaryStats,
  getDiaryMedals,
  getFlightDiaryStats,
  getLuckyBird,
  subscribeFlightDiary,
  type FlightDiaryStats,
} from '../../utils/playerStats';
import { playPop } from '../../utils/sound';

interface FlightDiaryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FlightDiaryModal: React.FC<FlightDiaryModalProps> = ({ isOpen, onClose }) => {
  const [stats, setStats] = useState<FlightDiaryStats>(() => getFlightDiaryStats());
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStats(getFlightDiaryStats());
    setConfirmClear(false);
    return subscribeFlightDiary(() => setStats(getFlightDiaryStats()));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const luckyBird = useMemo(() => getLuckyBird(stats), [stats]);
  const luckyBirdDef = useMemo(
    () => (luckyBird ? BIRD_LIST.find((b) => b.id === luckyBird.birdId) : null),
    [luckyBird]
  );
  const medals = useMemo(() => getDiaryMedals(stats), [stats]);
  const unlockedCount = medals.filter((m) => m.unlocked).length;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[80] bg-ink/55 flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="flight-diary-title"
        >
          <motion.div
            initial={{ scale: 0.93, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[88dvh] flex flex-col"
          >
            <TactileCard className="p-4 sm:p-5 flex flex-col gap-3.5 max-h-[88dvh] overflow-y-auto" size="lg">
              {/* Cabeçalho */}
              <div className="flex items-start justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-btn bg-sand border border-sepia/45 flex items-center justify-center shrink-0 p-1">
                    <img
                      src="/art/badge-crown.webp"
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div>
                    <h3
                      id="flight-diary-title"
                      className="font-display font-extrabold text-lg text-ink leading-tight"
                    >
                      Diário de Voo
                    </h3>
                    <p className="text-xs font-sans text-ink-muted">
                      Histórico e medalhas salvas neste dispositivo
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar Diário de Voo"
                  className="p-1.5 rounded-btn border border-sepia bg-sand hover:bg-nest/30 text-ink transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* 4 Métricas Principais */}
              <div className="grid grid-cols-4 gap-2">
                {[
                  { label: 'Partidas', value: stats.matchesPlayed },
                  { label: 'Vitórias', value: stats.wins },
                  { label: 'Pódios', value: stats.podiums },
                  { label: 'Sequência', value: `${stats.bestMajorityStreak}x` },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="p-2 rounded-btn bg-sand/65 border border-sepia/30 text-center"
                  >
                    <span className="block font-display font-extrabold text-lg sm:text-xl text-ink tabular-nums leading-tight">
                      {metric.value}
                    </span>
                    <span className="block text-[10px] font-display font-bold uppercase tracking-wide text-ink-muted">
                      {metric.label}
                    </span>
                  </div>
                ))}
              </div>

              {/* Pássaro Pé-Quente */}
              {luckyBird && luckyBirdDef ? (
                <div className="flex items-center gap-3 p-2.5 rounded-btn bg-sand/55 border border-sepia/35">
                  <div className="w-12 h-12 rounded-xl home-bird-halo flex items-center justify-center shrink-0">
                    <img
                      src={`/art/${luckyBirdDef.id}.webp`}
                      alt={luckyBirdDef.name}
                      draggable={false}
                      className="w-11 h-11 object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[10px] font-display font-bold uppercase tracking-wider text-ink-muted">
                      {luckyBird.wins > 0 ? 'Pássaro Pé-Quente' : 'Pássaro Favorito'}
                    </span>
                    <span className="font-display font-extrabold text-base text-ink leading-tight block">
                      {luckyBirdDef.name}
                    </span>
                    <span className="text-[11px] font-sans text-ink-muted">
                      {luckyBird.wins > 0
                        ? `${luckyBird.wins} ${luckyBird.wins === 1 ? 'vitória' : 'vitórias'} em ${luckyBird.plays} ${luckyBird.plays === 1 ? 'partida' : 'partidas'}`
                        : `Escolhido em ${luckyBird.plays} ${luckyBird.plays === 1 ? 'partida' : 'partidas'}`}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-btn border border-dashed border-sepia/35 bg-sand/45 text-center text-xs font-sans text-ink-muted">
                  Termine sua primeira partida para registrar vitórias, sequências e descobrir seu pássaro pé-quente!
                </div>
              )}

              {/* Álbum de Medalhas */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wide text-ink-muted">
                    <Medal size={13} />
                    Medalhas ({unlockedCount}/{medals.length})
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {medals.map((m) => (
                    <div
                      key={m.id}
                      className={[
                        'p-2.5 rounded-btn border-[1.5px] transition-all',
                        m.unlocked
                          ? 'lobby-pill-selected'
                          : 'bg-sand/45 border-sepia/25 opacity-65',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display font-extrabold text-xs leading-tight">
                          {m.title}
                        </span>
                        {m.unlocked ? (
                          <Check size={13} strokeWidth={3} className="shrink-0" />
                        ) : (
                          <Flame size={12} className="opacity-45 shrink-0" />
                        )}
                      </div>
                      <span
                        className={[
                          'block text-[10px] font-sans mt-0.5 leading-snug',
                          m.unlocked ? 'lobby-pill-sub' : 'text-ink-muted',
                        ].join(' ')}
                      >
                        {m.description}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Últimas Partidas */}
              {stats.recentMatches.length > 0 && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-display font-bold uppercase tracking-wide text-ink-muted">
                    Últimas Partidas
                  </span>
                  <div className="space-y-1.5">
                    {stats.recentMatches.slice(0, 5).map((match, idx) => (
                      <div
                        key={`${match.roomCode}-${match.dateIso}-${idx}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-btn bg-surface border border-sepia/30 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={`/art/${match.birdId}.webp`}
                            alt=""
                            aria-hidden="true"
                            draggable={false}
                            className="w-6 h-6 object-contain shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="font-display font-bold text-ink">
                              {match.rank}º lugar
                            </span>
                            <span className="text-ink-muted font-sans text-[11px] ml-1.5">
                              Sala {match.roomCode} · {match.totalPlayers} jog.
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {match.won && (
                            <Trophy size={13} className="text-amber-600 shrink-0" />
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-sand border border-sepia/30 font-display font-bold text-[10px] text-ink tabular-nums">
                            {match.birdsCount}{' '}
                            {match.birdsCount === 1 ? 'pássaro' : 'pássaros'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Rodapé */}
              {stats.matchesPlayed > 0 && (
                <div className="pt-2 border-t border-sepia/20 flex items-center justify-end gap-2 shrink-0">
                  {confirmClear ? (
                    <div className="flex items-center gap-1.5 text-xs font-display font-bold text-ink">
                      <span>Zerar histórico?</span>
                      <button
                        type="button"
                        onClick={() => {
                          playPop();
                          setStats(clearFlightDiaryStats());
                          setConfirmClear(false);
                        }}
                        className="px-2 py-1 rounded-md bg-rebel-coral text-white border border-ink cursor-pointer"
                      >
                        Sim
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="px-2 py-1 rounded-md bg-sand text-ink border border-ink cursor-pointer"
                      >
                        Não
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-display font-bold text-ink-muted hover:text-rebel-coral transition-colors cursor-pointer"
                    >
                      <Trash2 size={12} />
                      <span>Limpar histórico</span>
                    </button>
                  )}
                </div>
              )}
            </TactileCard>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

interface FlightDiaryButtonProps {
  className?: string;
}

export const FlightDiaryButton: React.FC<FlightDiaryButtonProps> = ({ className = '' }) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          playPop();
          setOpen(true);
        }}
        title="Diário de Voo (estatísticas e medalhas)"
        aria-label="Diário de Voo"
        className={[
          'inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-btn',
          'bg-surface hover:bg-sand text-ink border-2 border-ink shadow-hard-xs',
          'active:translate-y-[2px] active:shadow-none transition-all cursor-pointer shrink-0 touch-manipulation',
          className,
        ].join(' ')}
      >
        <Award size={16} strokeWidth={2.3} />
      </button>

      <FlightDiaryModal isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
};
