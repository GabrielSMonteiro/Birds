import { isLateJoinAnswer, TIMEOUT_GROUP_ID } from './grouping';
import type { Answer, Player, Round } from '../types/game';

export interface PlayerStatusBadge {
  isLeader: boolean;
  isLastPlace: boolean;
  hasHotStreak: boolean;
  streak: number;
}

/**
 * Calcula quantas rodadas consecutivas mais recentes cada jogador terminou na maioria
 * (`birds_received === 0`), ignorando `__LATE_JOIN__`, `__TIMEOUT__` e rodadas ainda não pontuadas.
 */
export function computeCurrentMajorityStreaks(
  players: Player[],
  rounds: Round[],
  answers: Answer[]
): Record<string, number> {
  const streaks: Record<string, number> = {};
  players.forEach((p) => {
    streaks[p.id] = 0;
  });

  if (players.length === 0 || rounds.length === 0) {
    return streaks;
  }

  // Agrupa respostas por round_id para verificar se a rodada já foi pontuada
  const answersByRound = new Map<string, Answer[]>();
  const answerIndex = new Map<string, Answer>();
  for (const ans of answers) {
    answerIndex.set(`${ans.round_id}:${ans.player_id}`, ans);
    const list = answersByRound.get(ans.round_id);
    if (list) {
      list.push(ans);
    } else {
      answersByRound.set(ans.round_id, [ans]);
    }
  }

  // Ordena da rodada mais recente para a mais antiga e ignora rodadas ainda não pontuadas
  const scoredRoundsDesc = [...rounds]
    .sort((a, b) => b.round_number - a.round_number)
    .filter((round) => {
      if ((round.majority_group_ids?.length ?? 0) > 0) return true;
      const rAnswers = answersByRound.get(round.id) ?? [];
      return rAnswers.some((a) => a.birds_received !== 0);
    });

  for (const player of players) {
    let streak = 0;
    for (const round of scoredRoundsDesc) {
      const ans = answerIndex.get(`${round.id}:${player.id}`);
      if (isLateJoinAnswer(ans)) {
        // Jogador ainda não estava na sala nessa rodada
        continue;
      }
      const isTimeout =
        !ans ||
        ans.group_id === TIMEOUT_GROUP_ID ||
        ans.raw_text.trim().length === 0;

      // Na v2.2, maioria pode devolver pássaros (birds_received <= 0)
      if (!isTimeout && ans.birds_received <= 0) {
        streak += 1;
      } else {
        break;
      }
    }
    streaks[player.id] = streak;
  }

  return streaks;
}

/**
 * Determina os selos vivos de humor/status de cada jogador com base no placar atual e streak:
 * - isLeader: menor birds_count somente quando maxBirds > 0 e minBirds < maxBirds
 * - isLastPlace: maior birds_count somente quando maxBirds > 0 e maxBirds > minBirds
 * - hasHotStreak: streak >= 3 rodadas consecutivas na maioria
 */
export function getPlayerStatusBadges(
  players: Player[],
  streaks: Record<string, number> = {}
): Record<string, PlayerStatusBadge> {
  const result: Record<string, PlayerStatusBadge> = {};
  if (players.length === 0) return result;

  let minBirds = Infinity;
  let maxBirds = -Infinity;
  for (const p of players) {
    if (p.birds_count < minBirds) minBirds = p.birds_count;
    if (p.birds_count > maxBirds) maxBirds = p.birds_count;
  }

  const hasScoreSpread = maxBirds > 0 && minBirds < maxBirds;

  for (const p of players) {
    const streak = streaks[p.id] ?? 0;
    result[p.id] = {
      isLeader: hasScoreSpread && p.birds_count === minBirds,
      isLastPlace: hasScoreSpread && p.birds_count === maxBirds,
      hasHotStreak: streak >= 3,
      streak,
    };
  }

  return result;
}
