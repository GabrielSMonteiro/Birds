import React, { useState, useEffect } from 'react';
import { useGame } from '../context/GameContext';
import { BirdAvatar } from './BirdAvatar';
import { Clock, Send, CheckCircle2, Feather, PenTool } from 'lucide-react';
import { sounds } from '../utils/audio';

export const AnsweringView: React.FC = () => {
  const {
    room,
    players,
    currentRound,
    answers,
    currentPlayer,
    submitAnswer,
    isHost,
  } = useGame();

  const [inputText, setInputText] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(room?.timer_seconds || 45);

  const myAnswer = answers.find(a => a.player_id === currentPlayer?.id);
  const answeredPlayerIds = new Set(answers.map(a => a.player_id));

  // Cronômetro sincronizado com ends_at
  useEffect(() => {
    if (!currentRound?.ends_at) return;

    const interval = setInterval(() => {
      const remainingMs = new Date(currentRound.ends_at!).getTime() - Date.now();
      const secs = Math.max(0, Math.ceil(remainingMs / 1000));
      setSecondsLeft(secs);

      if (secs <= 5 && secs > 0) {
        sounds.playTick();
      }

      if (secs === 0) {
        clearInterval(interval);
        // Se ainda não respondeu, submete em branco automaticamente
        if (!hasSubmitted && !myAnswer) {
          handleAutoSubmitTimeout();
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [currentRound?.ends_at, hasSubmitted, myAnswer]);

  const handleAutoSubmitTimeout = () => {
    setHasSubmitted(true);
    submitAnswer(inputText.trim());
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || hasSubmitted || myAnswer) return;
    setHasSubmitted(true);
    submitAnswer(inputText.trim());
  };

  const isUrgent = secondsLeft <= 10;

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      {/* Barra do Cronômetro Sincronizado */}
      <div className="bg-paper-card p-3 rounded-2xl border-2 border-ink shadow-brutal-sm flex items-center justify-between">
        <div className="flex items-center gap-2 font-display font-black text-sm">
          <Clock size={18} className={isUrgent ? 'text-flock-coral animate-pulse' : 'text-ink'} />
          <span>Tempo restante:</span>
        </div>
        <div className={`font-display font-black text-2xl tracking-tight px-3 py-0.5 rounded-lg border-2 border-ink shadow-brutal-sm ${
          isUrgent ? 'bg-flock-coral text-paper animate-bounce' : 'bg-flock-sand text-ink'
        }`}>
          {secondsLeft}s
        </div>
      </div>

      {/* Carta da Pergunta (Leve rotação física de carta de mesa) */}
      <div className="relative bg-paper-card rounded-3xl border-3 border-ink shadow-brutal p-6 md:p-8 transform -rotate-1 transition-transform hover:rotate-0">
        <div className="flex items-center justify-between border-b-2 border-ink/20 pb-3 mb-4">
          <span className="px-3 py-1 bg-flock-sand rounded-full border-2 border-ink shadow-brutal-sm text-xs font-display font-black tracking-wider uppercase text-ink flex items-center gap-1.5">
            <Feather size={13} />
            {currentRound?.question_category || 'Geral'}
          </span>
          <span className="text-xs font-display font-bold text-ink-light">
            Rodada {currentRound?.round_number}
          </span>
        </div>

        <h2 className="font-display font-black text-2xl md:text-3xl text-ink leading-snug">
          {currentRound?.question_text}
        </h2>

        <p className="mt-4 text-xs font-semibold text-ink-light italic">
          💡 Dica: Não escreva o que você prefere, escreva o que a MAIORIA da mesa vai colocar!
        </p>
      </div>

      {/* Lousinha de Resposta */}
      <div className="bg-paper-card rounded-3xl border-3 border-ink shadow-brutal p-6 space-y-4">
        {hasSubmitted || myAnswer ? (
          <div className="text-center py-6 space-y-2 bg-paper rounded-2xl border-2 border-ink shadow-brutal-sm">
            <CheckCircle2 size={40} className="mx-auto text-flock-green" />
            <h3 className="font-display font-black text-xl text-ink">
              Resposta Travada na Lousa!
            </h3>
            <div className="font-handwriting text-3xl text-ink font-bold pt-1">
              &ldquo;{myAnswer?.raw_text || inputText}&rdquo;
            </div>
            <p className="text-xs text-ink-light pt-2">
              Aguardando os outros pássaros terminarem de escrever...
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-display font-bold uppercase tracking-wider text-ink">
                Sua Resposta na Lousa
              </label>
              <input
                type="text"
                autoFocus
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Escreva aqui sua resposta..."
                maxLength={40}
                className="w-full px-5 py-4 bg-paper rounded-2xl border-2 border-ink shadow-brutal-sm font-handwriting text-2xl md:text-3xl text-ink focus:outline-none focus:ring-2 focus:ring-flock-ochre placeholder:font-sans placeholder:text-base placeholder:text-ink-faint"
              />
            </div>

            <button
              type="submit"
              disabled={!inputText.trim()}
              className="w-full py-4 px-6 bg-flock-ochre hover:bg-yellow-400 active:translate-y-1 active:shadow-none text-ink font-display font-black text-lg rounded-2xl border-2 border-ink shadow-brutal flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none transition-all"
            >
              <Send size={18} />
              Travar Resposta na Mesa
            </button>
          </form>
        )}
      </div>

      {/* Roster de Jogadores: Escrevendo vs Pronto */}
      <div className="bg-paper-card rounded-3xl border-3 border-ink shadow-brutal p-5">
        <h4 className="text-xs font-display font-black uppercase tracking-wider text-ink-light mb-3">
          Status do Bando ({answers.length}/{players.length} prontos)
        </h4>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {players.map((p) => {
            const isReady = answeredPlayerIds.has(p.id);
            return (
              <div
                key={p.id}
                className={`p-2 rounded-xl border-2 border-ink flex items-center gap-2 transition-all ${
                  isReady ? 'bg-flock-green/15 border-flock-green' : 'bg-paper border-ink/40 opacity-70'
                }`}
              >
                <BirdAvatar type={p.avatar_bird} size="sm" />
                <div className="overflow-hidden">
                  <span className="font-display font-bold text-xs block truncate text-ink">
                    {p.name}
                  </span>
                  <span className={`text-[10px] font-bold flex items-center gap-1 ${isReady ? 'text-flock-green' : 'text-ink-faint'}`}>
                    {isReady ? (
                      '✓ Pronto'
                    ) : (
                      <>
                        <PenTool size={10} /> Escrevendo...
                      </>
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
