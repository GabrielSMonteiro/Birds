import { isValidAnswer } from './grouping';
import type { Answer, Player, Round } from '../types/game';

export interface LiveTelepathyPair {
  playerA: Player;
  playerB: Player;
  streak: number;
}

/**
 * Calcula pares de jogadores que caíram no MESMO galho válido em 3+ rodadas
 * consecutivas mais recentes (para celebrar "Telepatia!" ao vivo no resumo da rodada).
 */
export function computeLiveTelepathyPairs(
  players: Player[],
  rounds: Round[],
  answers: Answer[],
  minStreak = 3
): LiveTelepathyPair[] {
  if (players.length < 2 || rounds.length < minStreak) return [];

  const orderedDesc = [...rounds].sort((a, b) => b.round_number - a.round_number);
  const groupByRoundAndPlayer = new Map<string, Map<string, string>>();

  for (const ans of answers) {
    if (!isValidAnswer(ans)) continue;
    let map = groupByRoundAndPlayer.get(ans.round_id);
    if (!map) {
      map = new Map<string, string>();
      groupByRoundAndPlayer.set(ans.round_id, map);
    }
    map.set(ans.player_id, ans.group_id);
  }

  const pairs: LiveTelepathyPair[] = [];

  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      let streak = 0;

      for (const round of orderedDesc) {
        const roundMap = groupByRoundAndPlayer.get(round.id);
        if (!roundMap) break;
        const gA = roundMap.get(a.id);
        const gB = roundMap.get(b.id);
        if (gA && gB && gA === gB) {
          streak += 1;
        } else {
          break;
        }
      }

      if (streak >= minStreak) {
        pairs.push({ playerA: a, playerB: b, streak });
      }
    }
  }

  return pairs
    .sort((x, y) => y.streak - x.streak)
    .slice(0, 2);
}
