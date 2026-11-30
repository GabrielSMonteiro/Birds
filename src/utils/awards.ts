import { isLateJoinAnswer, TIMEOUT_GROUP_ID } from './grouping';
import type { Answer, Player, Round } from '../types/game';

export type AwardIconName = 'Crown' | 'Feather' | 'Compass' | 'Sparkles';

export interface MatchAward {
  id: 'leader' | 'pigeon_magnet' | 'free_spirit' | 'hive_mind';
  title: string;
  subtitle: string;
  winners: Player[];
  statLabel: string;
  accentColor: string;
  iconName: AwardIconName;
}

export interface RankedPlayer {
  player: Player;
  rank: number;
  majorityRounds: number;
  uniqueAnswers: number;
  maxMajorityStreak: number;
}

export interface MatchAwardsResult {
  ranking: RankedPlayer[];
  firstPlaceWinners: Player[];
  hasFirstPlaceTie: boolean;
  awards: MatchAward[];
}

/**
 * Calcula a classificação final e os 4 prêmios divertidos do Pódio Final
 * com base em todo o histórico de rodadas e respostas da partida atual.
 */
export function calculateMatchAwards(
  players: Player[],
  rounds: Round[],
  answers: Answer[]
): MatchAwardsResult {
  const orderedRounds = [...rounds].sort((a, b) => a.round_number - b.round_number);

  // Mapa rápido: `${roundId}:${playerId}` -> Answer
  const answerIndex = new Map<string, Answer>();
  answers.forEach((ans) => {
    answerIndex.set(`${ans.round_id}:${ans.player_id}`, ans);
  });

  const statsMap = new Map<
    string,
    { majorityRounds: number; uniqueAnswers: number; maxMajorityStreak: number }
  >();

  players.forEach((player) => {
    let majorityRounds = 0;
    let uniqueAnswers = 0;
    let currentStreak = 0;
    let maxMajorityStreak = 0;

    if (orderedRounds.length > 0) {
      orderedRounds.forEach((round) => {
        const ans = answerIndex.get(`${round.id}:${player.id}`);
        if (isLateJoinAnswer(ans)) {
          // Jogador entrou depois dessa rodada; ignora nos prêmios e no streak
          return;
        }
        const isTimeout =
          !ans || ans.group_id === TIMEOUT_GROUP_ID || ans.raw_text.trim() === '';

        if (!isTimeout && ans.birds_received === 0) {
          majorityRounds += 1;
          currentStreak += 1;
          if (currentStreak > maxMajorityStreak) {
            maxMajorityStreak = currentStreak;
          }
        } else {
          currentStreak = 0;
        }

        if (!isTimeout && ans.birds_received === 2) {
          uniqueAnswers += 1;
        }
      });
    } else {
      answers
        .filter((a) => a.player_id === player.id)
        .forEach((ans) => {
          if (isLateJoinAnswer(ans)) return;
          const isTimeout = ans.group_id === TIMEOUT_GROUP_ID || ans.raw_text.trim() === '';
          if (!isTimeout && ans.birds_received === 0) {
            majorityRounds += 1;
          }
          if (!isTimeout && ans.birds_received === 2) {
            uniqueAnswers += 1;
          }
        });
      maxMajorityStreak = majorityRounds;
    }

    statsMap.set(player.id, {
      majorityRounds,
      uniqueAnswers,
      maxMajorityStreak,
    });
  });

  // Ranking ordenado pelo menor birds_count (desempate visual: mais rodadas na maioria)
  const sortedPlayers = [...players].sort((a, b) => {
    if (a.birds_count !== b.birds_count) {
      return a.birds_count - b.birds_count;
    }
    const statA = statsMap.get(a.id)?.majorityRounds ?? 0;
    const statB = statsMap.get(b.id)?.majorityRounds ?? 0;
    if (statB !== statA) {
      return statB - statA;
    }
    return new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime();
  });

  const ranking: RankedPlayer[] = sortedPlayers.map((player, index) => {
    const stat = statsMap.get(player.id) ?? {
      majorityRounds: 0,
      uniqueAnswers: 0,
      maxMajorityStreak: 0,
    };
    return {
      player,
      rank: index + 1,
      majorityRounds: stat.majorityRounds,
      uniqueAnswers: stat.uniqueAnswers,
      maxMajorityStreak: stat.maxMajorityStreak,
    };
  });

  if (players.length === 0) {
    return {
      ranking: [],
      firstPlaceWinners: [],
      hasFirstPlaceTie: false,
      awards: [],
    };
  }

  // 1. Líder do Bando (menor birds_count)
  const minBirds = Math.min(...players.map((p) => p.birds_count));
  const firstPlaceWinners = sortedPlayers.filter((p) => p.birds_count === minBirds);

  // 2. Imã de Pombo (maior birds_count)
  const maxBirds = Math.max(...players.map((p) => p.birds_count));
  const pigeonWinners = sortedPlayers.filter((p) => p.birds_count === maxBirds);

  // 3. Espírito Livre (mais respostas únicas +2 excluindo __TIMEOUT__)
  const maxUnique = Math.max(
    ...players.map((p) => statsMap.get(p.id)?.uniqueAnswers ?? 0)
  );
  const freeSpiritWinners =
    maxUnique > 0
      ? sortedPlayers.filter((p) => (statsMap.get(p.id)?.uniqueAnswers ?? 0) === maxUnique)
      : [];

  // 4. Mente de Colmeia (maior streak consecutivo na maioria)
  const maxStreak = Math.max(
    ...players.map((p) => statsMap.get(p.id)?.maxMajorityStreak ?? 0)
  );
  const hiveMindWinners =
    maxStreak > 0
      ? sortedPlayers.filter((p) => (statsMap.get(p.id)?.maxMajorityStreak ?? 0) === maxStreak)
      : [];

  const awards: MatchAward[] = [
    {
      id: 'leader',
      title: 'Líder do Bando',
      subtitle: 'Pensou igual à mesa do início ao fim',
      winners: firstPlaceWinners,
      statLabel: `${minBirds} ${minBirds === 1 ? 'pássaro' : 'pássaros'} no total`,
      accentColor: '#EAB308',
      iconName: 'Crown',
    },
    {
      id: 'pigeon_magnet',
      title: 'Imã de Pombo',
      subtitle: 'Atraiu metade da praça pro próprio galho',
      winners: pigeonWinners,
      statLabel: `${maxBirds} ${maxBirds === 1 ? 'pássaro acumulado' : 'pássaros acumulados'}`,
      accentColor: '#E05A47',
      iconName: 'Feather',
    },
    {
      id: 'free_spirit',
      title: 'Espírito Livre',
      subtitle: 'Voou solo em respostas que ninguém mais pensou',
      winners: freeSpiritWinners,
      statLabel:
        maxUnique > 0
          ? `${maxUnique} ${maxUnique === 1 ? 'resposta única' : 'respostas únicas'}`
          : 'Nenhuma resposta única',
      accentColor: '#4A8FE7',
      iconName: 'Compass',
    },
    {
      id: 'hive_mind',
      title: 'Mente de Colmeia',
      subtitle: 'Maior sequência seguida na maioria',
      winners: hiveMindWinners,
      statLabel:
        maxStreak > 0
          ? `${maxStreak} ${maxStreak === 1 ? 'rodada seguida' : 'rodadas seguidas'} no fluxo`
          : 'Sem sequência no fluxo',
      accentColor: '#2E8B57',
      iconName: 'Sparkles',
    },
  ];

  return {
    ranking,
    firstPlaceWinners,
    hasFirstPlaceTie: firstPlaceWinners.length >= 2,
    awards,
  };
}
