import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Sparkles,
  RefreshCw,
  RotateCcw,
  Clock,
  Feather,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';
import { TactileCard } from '../ui/TactileCard';
import { BirdAvatar } from '../birds/BirdAvatar';
import { returnToLobby, startNextRound } from '../../services/gameActions';
import type { Answer, Player, Room, Round } from '../../types/game';

interface GroupingPlaceholderViewProps {
  room: Room;
  players: Player[];
  currentPlayer: Player;
  currentRound: Round | null;
  answers: Answer[];
  onRoomOptimisticUpdate: (patch: Partial<Room>) => void;
}

/**
 * Tela provisória da fase GROUPING para validação da Etapa 3.
 * Na Etapa 4, será substituída pelo agrupamento automático + Mesa de Julgamento.
 */
export const GroupingPlaceholderView: React.FC<GroupingPlaceholderViewProps> = ({
  room,
  players,
  currentPlayer,
  currentRound,
  answers,
  onRoomOptimisticUpdate,
}) => {
  const isHost = room.host_token === currentPlayer.player_token;
  const [isNextLoading, setIsNextLoading] = useState(false);
  const [isLobbyLoading, setIsLobbyLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const answerByPlayerId = useMemo(() => {
    const map = new Map<string, Answer>();
    answers.forEach((a) => map.set(a.player_id, a));
    return map;
  }, [answers]);

  const handleNextQuestion = async () => {
    if (!isHost || isNextLoading) return;
    setIsNextLoading(true);
    setErrorMsg(null);
    try {
      const { room: updatedRoom } = await startNextRound(room);
      onRoomOptimisticUpdate(updatedRoom);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao sortear próxima pergunta.';
      setErrorMsg(msg);
    } finally {
      setIsNextLoading(false);
    }
  };

  const handleBackToLobby = async () => {
    if (!isHost || isLobbyLoading) return;
    setIsLobbyLoading(true);
    setErrorMsg(null);
    try {
      await returnToLobby(room.id);
      onRoomOptimisticUpdate({ status: 'LOBBY', current_round: 0 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao voltar para o Lobby.';
      setErrorMsg(msg);
      setIsLobbyLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-paper px-3 sm:px-4 py-6">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Carta da pergunta revelada no topo */}
        <TactileCard className="p-5 sm:p-6 text-center space-y-2.5" rotate={-0.6} size="lg">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-sky text-white border border-ink rounded-full shadow-hard-xs text-xs font-display font-bold uppercase tracking-wide">
              <Feather size={12} />
              {currentRound?.question_category ?? 'Pergunta'}
            </span>
            <span className="px-2.5 py-1 bg-sand border border-ink rounded-full text-xs font-display font-bold text-ink">
              Rodada {currentRound?.round_number ?? room.current_round}
              {room.mode === 'ROUNDS' ? ` / ${room.total_rounds}` : ''}
            </span>
          </div>

          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-ink leading-snug tracking-tight">
            {currentRound?.question_text ?? 'Pergunta da rodada'}
          </h1>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-sand/80 border border-ink/30 rounded-full text-[11px] font-sans font-semibold text-ink-muted">
            <Sparkles size={12} className="text-nest shrink-0" />
            <span>Etapa 4: Agrupamento automático e Mesa de Julgamento virão aqui</span>
          </div>
        </TactileCard>

        {errorMsg && (
          <div className="flex items-center gap-2 p-3 bg-rebel-coral-soft border-2 border-rebel-coral rounded-btn text-xs font-sans font-semibold text-ink">
            <AlertCircle size={15} className="text-rebel-coral shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Grade de Respostas Reveladas */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {players.map((player, index) => {
            const ans = answerByPlayerId.get(player.id);
            const microRotate = index % 2 === 0 ? -0.8 : 0.6;
            const isMissing = !ans || !ans.raw_text.trim();

            return (
              <motion.div
                key={player.id}
                initial={{ opacity: 0, y: 12, rotate: microRotate * 2 }}
                animate={{ opacity: 1, y: 0, rotate: microRotate }}
                transition={{ delay: index * 0.05, type: 'spring', stiffness: 280, damping: 24 }}
              >
                <div
                  className={[
                    'h-full border-2 border-ink rounded-card shadow-hard p-4 flex flex-col justify-between gap-3',
                    isMissing ? 'bg-rebel-coral-soft' : 'bg-surface',
                  ].join(' ')}
                >
                  {/* Texto da resposta em Patrick Hand ou destaque Tempo Esgotado */}
                  <div className="min-h-[48px] flex items-center justify-center text-center">
                    {isMissing ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-rebel-coral text-white border border-ink rounded-full text-xs font-display font-bold shadow-hard-xs">
                        <Clock size={12} />
                        Tempo esgotado
                      </span>
                    ) : (
                      <p className="font-hand text-2xl sm:text-[26px] text-ink leading-tight break-words">
                        &ldquo;{ans.raw_text}&rdquo;
                      </p>
                    )}
                  </div>

                  {/* Autor da resposta */}
                  <div className="pt-2 border-t border-ink/15 flex items-center gap-2">
                    <BirdAvatar
                      birdId={player.avatar_bird}
                      size="xs"
                      isHost={player.player_token === room.host_token}
                    />
                    <span className="font-display font-bold text-xs text-ink truncate">
                      {player.name}
                    </span>
                    {player.id === currentPlayer.id && (
                      <span className="ml-auto text-[10px] font-sans font-bold text-sky">
                        você
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Controles do Host ou Aviso para Convidados */}
        <div className="pt-2 space-y-2.5 pb-6">
          {isHost ? (
            <div className="flex flex-col sm:flex-row gap-2.5">
              <TactileButton
                variant="success"
                size="lg"
                fullWidth
                onClick={handleNextQuestion}
                disabled={isNextLoading || isLobbyLoading}
              >
                {isNextLoading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Sorteando pergunta...
                  </>
                ) : (
                  <>
                    <RefreshCw size={18} />
                    Sortear Próxima Pergunta (Teste)
                  </>
                )}
              </TactileButton>

              <TactileButton
                variant="secondary"
                size="lg"
                onClick={handleBackToLobby}
                disabled={isNextLoading || isLobbyLoading}
                className="sm:w-52 shrink-0"
              >
                {isLobbyLoading ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <RotateCcw size={18} />
                )}
                Voltar ao Lobby
              </TactileButton>
            </div>
          ) : (
            <div className="w-full py-3.5 px-5 bg-surface border-2 border-ink rounded-card shadow-hard flex items-center justify-center gap-2 text-center">
              <span className="w-2.5 h-2.5 rounded-full bg-nest border border-ink animate-pulse" />
              <span className="font-display font-bold text-sm text-ink">
                Aguardando o líder iniciar a próxima rodada...
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
