import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Trophy,
  Feather,
  ArrowRight,
  RotateCcw,
  Sparkles,
  AlertCircle,
  Loader2,
  Check,
  Clock,
} from 'lucide-react';
import { TactileButton } from '../ui/TactileButton';
import { TactileCard } from '../ui/TactileCard';
import { BirdAvatar } from '../birds/BirdAvatar';
import { isValidAnswer, TIMEOUT_GROUP_ID } from '../../utils/grouping';
import { returnToLobby, startNextRound } from '../../services/gameActions';
import type { Answer, Player, Room, Round } from '../../types/game';

interface BirdsFlyingPlaceholderViewProps {
  room: Room;
  players: Player[];
  currentPlayer: Player;
  currentRound: Round | null;
  answers: Answer[];
  onRoomOptimisticUpdate: (patch: Partial<Room>) => void;
}

/**
 * Tela provisória da fase BIRDS_FLYING para verificação da Etapa 4.
 * Na Etapa 5 receberá o voo em arco dos pássaros, efeitos sonoros e pódio final.
 */
export const BirdsFlyingPlaceholderView: React.FC<BirdsFlyingPlaceholderViewProps> = ({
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

  // Grupos vencedores da rodada (salvos em rounds.majority_group_ids)
  const majorityGroups = useMemo(() => {
    const majSet = new Set(currentRound?.majority_group_ids ?? []);
    if (majSet.size === 0) return [];

    const byGroup = new Map<string, string[]>();
    answers.filter(isValidAnswer).forEach((ans) => {
      if (!majSet.has(ans.group_id)) return;
      const list = byGroup.get(ans.group_id) ?? [];
      list.push(ans.raw_text);
      byGroup.set(ans.group_id, list);
    });

    return Array.from(byGroup.entries()).map(([groupId, texts]) => ({
      groupId,
      label: texts[0],
      count: texts.length,
    }));
  }, [answers, currentRound?.majority_group_ids]);

  // Placar ordenado: menos pássaros no topo (1º lugar)
  const leaderboard = useMemo(() => {
    return [...players].sort((a, b) => {
      if (a.birds_count !== b.birds_count) {
        return a.birds_count - b.birds_count;
      }
      return new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime();
    });
  }, [players]);

  const isGameOver =
    (room.mode === 'POOL' && room.birds_pool <= 0) ||
    (room.mode === 'ROUNDS' && room.current_round >= room.total_rounds);

  const handleNextRound = async () => {
    if (!isHost || isGameOver || isNextLoading || isLobbyLoading) return;
    setIsNextLoading(true);
    setErrorMsg(null);
    try {
      const { room: updatedRoom } = await startNextRound(room);
      onRoomOptimisticUpdate(updatedRoom);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao iniciar próxima rodada.';
      setErrorMsg(msg);
      setIsNextLoading(false);
    }
  };

  const handleReturnToLobby = async () => {
    if (!isHost || isLobbyLoading || isNextLoading) return;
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
    <div className="min-h-[100dvh] bg-paper px-3 sm:px-4 py-5">
      <div className="max-w-3xl mx-auto space-y-4 pb-8">
        {/* Topo: Pergunta + Estoque restante */}
        <TactileCard className="p-5 space-y-3" size="lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-sky text-white border border-ink rounded-full shadow-hard-xs text-xs font-display font-bold uppercase tracking-wide">
              <Feather size={12} />
              {currentRound?.question_category ?? 'Resultado da Rodada'}
            </span>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-nest text-ink border-2 border-ink rounded-full shadow-hard-xs text-xs font-display font-extrabold tabular-nums">
              {room.mode === 'POOL' ? (
                <span>Ninho restante: {room.birds_pool} pássaros</span>
              ) : (
                <span>
                  Rodada {room.current_round} / {room.total_rounds}
                </span>
              )}
            </span>
          </div>

          <h1 className="font-display font-extrabold text-xl sm:text-2xl text-ink leading-snug">
            {currentRound?.question_text ?? 'Resultado da Rodada'}
          </h1>

          {/* Maioria vencedora */}
          {majorityGroups.length > 0 ? (
            <div className="p-3 bg-flow-green-soft border-2 border-flow-green rounded-btn flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-flow-green text-white rounded-full text-[11px] font-display font-bold">
                <Check size={12} strokeWidth={3} />
                Maioria do Bando
              </span>
              {majorityGroups.map((g) => (
                <span
                  key={g.groupId}
                  className="font-hand text-xl text-ink font-bold bg-surface px-2.5 py-0.5 rounded-btn border border-ink"
                >
                  &ldquo;{g.label}&rdquo; ({g.count})
                </span>
              ))}
            </div>
          ) : (
            <div className="p-3 bg-[#FEF5C3] border-2 border-ink rounded-btn text-xs font-display font-bold text-ink">
              Sem maioria nesta rodada (Caos Total ou todos deram tempo esgotado).
            </div>
          )}
        </TactileCard>

        {/* Aviso de fim de partida atingido */}
        {isGameOver && (
          <div className="p-4 bg-nest/30 border-2 border-ink rounded-card shadow-hard flex items-center justify-center gap-2 text-center">
            <Sparkles size={18} className="text-ink shrink-0" />
            <span className="font-display font-extrabold text-sm sm:text-base text-ink">
              Fim de partida atingido! (Pódio final na Etapa 5)
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-center gap-2 p-3 bg-rebel-coral-soft border-2 border-rebel-coral rounded-btn text-xs font-sans font-semibold text-ink">
            <AlertCircle size={15} className="text-rebel-coral shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Placar Atualizado */}
        <TactileCard className="p-4 sm:p-5 space-y-3" size="md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy size={18} className="text-nest" />
              <h2 className="font-display font-extrabold text-lg text-ink">
                Placar Atualizado
              </h2>
            </div>
            <span className="text-[11px] font-sans font-semibold text-ink-muted">
              Menos pássaros = melhor
            </span>
          </div>

          <div className="space-y-2">
            {leaderboard.map((player, index) => {
              const ans = answerByPlayerId.get(player.id);
              const received = ans?.birds_received ?? 0;
              const isTimeout = !ans || ans.group_id === TIMEOUT_GROUP_ID || !ans.raw_text.trim();
              const isLeader = index === 0;

              return (
                <motion.div
                  key={player.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.04 }}
                  className={[
                    'flex items-center gap-3 px-3 py-2.5 rounded-btn border-2 border-ink shadow-hard-xs',
                    isLeader ? 'bg-[#FEF5C3]' : 'bg-surface',
                  ].join(' ')}
                >
                  <span className="w-6 text-center font-display font-extrabold text-sm text-ink shrink-0">
                    {index + 1}º
                  </span>

                  <BirdAvatar
                    birdId={player.avatar_bird}
                    size="sm"
                    isHost={player.player_token === room.host_token}
                  />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-display font-bold text-sm text-ink truncate">
                        {player.name}
                      </span>
                      {player.id === currentPlayer.id && (
                        <span className="text-[10px] font-sans font-bold text-sky">
                          (você)
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-ink-muted truncate">
                      {isTimeout ? (
                        <span className="inline-flex items-center gap-1 text-rebel-coral font-semibold">
                          <Clock size={11} />
                          Tempo esgotado
                        </span>
                      ) : (
                        <span className="font-hand text-base text-ink/85">
                          &ldquo;{ans.raw_text}&rdquo;
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Delta recebido nesta rodada */}
                  <span
                    className={[
                      'px-2 py-0.5 rounded-full border border-ink font-display font-bold text-[11px] shrink-0',
                      received === 0
                        ? 'bg-flow-green-soft text-flow-green border-flow-green'
                        : received === 1
                        ? 'bg-[#FEF5C3] text-ink'
                        : 'bg-rebel-coral text-white',
                    ].join(' ')}
                  >
                    {received === 0 ? 'Salvo' : `+${received}`}
                  </span>

                  {/* Total acumulado */}
                  <div className="text-right shrink-0 min-w-[54px]">
                    <span className="font-display font-extrabold text-base text-ink tabular-nums block leading-none">
                      {player.birds_count}
                    </span>
                    <span className="text-[9px] font-sans font-semibold text-ink-muted">
                      {player.birds_count === 1 ? 'pássaro' : 'pássaros'}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </TactileCard>

        {/* Controles do Host ou espera */}
        <div className="pt-1">
          {isHost ? (
            <div className="flex flex-col sm:flex-row gap-2.5">
              <TactileButton
                variant="success"
                size="lg"
                fullWidth
                onClick={handleNextRound}
                disabled={isGameOver || isNextLoading || isLobbyLoading}
              >
                {isNextLoading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Sorteando próxima rodada...
                  </>
                ) : (
                  <>
                    <span>Próxima Rodada</span>
                    <ArrowRight size={18} />
                  </>
                )}
              </TactileButton>

              <TactileButton
                variant="secondary"
                size="lg"
                onClick={handleReturnToLobby}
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
                {isGameOver
                  ? 'Fim de partida! Aguardando o líder retornar ao Lobby...'
                  : 'Aguardando o líder iniciar a próxima rodada...'}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
