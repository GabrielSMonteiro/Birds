import { isLateJoinAnswer, isValidAnswer, TIMEOUT_GROUP_ID } from './grouping';
import type { Answer, Player, Round } from '../types/game';

export type AwardIconName = 'Crown' | 'Feather' | 'Compass' | 'Flame';

export interface MatchAward {
  id: 'leader' | 'pigeon_magnet' | 'free_spirit' | 'hive_mind';
  title: string;
  subtitle: string;
  winners: Player[];
  statLabel: string;
  accentColor: string;
  iconName: AwardIconName;
}

export interface PairAward {
  id: 'soulmates' | 'opposites';
  title: string;
  subtitle: string;
  players: [Player, Player];
  matches: number;
  sharedRounds: number;
  matchRate: number;
  statLabel: string;
  accentColor: string;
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
  pairAwards: {
    soulmates: PairAward | null;
    opposites: PairAward | null;
  };
}

interface PairStat {
  key: string;
  players: [Player, Player];
  matches: number;
  sharedRounds: number;
  matchRate: number;
  divergences: number;
}

function calculatePairAwards(
  players: Player[],
  orderedRounds: Round[],
  answerIndex: Map<string, Answer>
): { soulmates: PairAward | null; opposites: PairAward | null } {
  if (players.length < 2 || orderedRounds.length === 0) {
    return { soulmates: null, opposites: null };
  }

  const pairStats: PairStat[] = [];

  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const pA = players[i];
      const pB = players[j];
      let sharedRounds = 0;
      let matches = 0;

      for (const round of orderedRounds) {
        const ansA = answerIndex.get(`${round.id}:${pA.id}`);
        const ansB = answerIndex.get(`${round.id}:${pB.id}`);

        // Considera apenas rodadas em que AMBOS deram respostas válidas (ignora __TIMEOUT__ e __LATE_JOIN__)
        if (!isValidAnswer(ansA) || !isValidAnswer(ansB)) {
          continue;
        }

        sharedRounds += 1;
        if (ansA.group_id && ansA.group_id === ansB.group_id) {
          matches += 1;
        }
      }

      if (sharedRounds > 0) {
        pairStats.push({
          key: `${pA.id}::${pB.id}`,
          players: [pA, pB],
          matches,
          sharedRounds,
          matchRate: matches / sharedRounds,
          divergences: sharedRounds - matches,
        });
      }
    }
  }

  if (pairStats.length === 0) {
    return { soulmates: null, opposites: null };
  }

  // Almas Gêmeas: maior nº de concordâncias (desempate por maior taxa %), mínimo 1 concordância
  const soulmateCandidates = pairStats
    .filter((s) => s.matches >= 1)
    .sort((a, b) => {
      if (b.matches !== a.matches) return b.matches - a.matches;
      if (b.matchRate !== a.matchRate) return b.matchRate - a.matchRate;
      return b.sharedRounds - a.sharedRounds;
    });

  const bestSoulmate = soulmateCandidates[0] ?? null;
  const soulmates: PairAward | null = bestSoulmate
    ? {
        id: 'soulmates',
        title: 'Almas Gêmeas',
        subtitle: 'Sintonia telepática no mesmo galho',
        players: bestSoulmate.players,
        matches: bestSoulmate.matches,
        sharedRounds: bestSoulmate.sharedRounds,
        matchRate: Math.round(bestSoulmate.matchRate * 100),
        statLabel: `Pensaram igual em ${bestSoulmate.matches} de ${bestSoulmate.sharedRounds} ${
          bestSoulmate.sharedRounds === 1 ? 'rodada' : 'rodadas'
        } (${Math.round(bestSoulmate.matchRate * 100)}%)`,
        accentColor: '#2E8B57',
      }
    : null;

  // Polos Opostos: jogaram pelo menos 2 rodadas válidas juntas, menor taxa de concordância
  // (desempate por maior nº de rodadas divergindo); nunca duplica a mesma dupla de Almas Gêmeas
  const oppositeCandidates = pairStats
    .filter((s) => {
      if (s.sharedRounds < 2) return false;
      if (bestSoulmate && s.key === bestSoulmate.key) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.matchRate !== b.matchRate) return a.matchRate - b.matchRate;
      if (b.divergences !== a.divergences) return b.divergences - a.divergences;
      return b.sharedRounds - a.sharedRounds;
    });

  const bestOpposite = oppositeCandidates[0] ?? null;
  const opposites: PairAward | null = bestOpposite
    ? {
        id: 'opposites',
        title: 'Polos Opostos',
        subtitle: 'Cada um voando para um lado diferente',
        players: bestOpposite.players,
        matches: bestOpposite.matches,
        sharedRounds: bestOpposite.sharedRounds,
        matchRate: Math.round(bestOpposite.matchRate * 100),
        statLabel: `Concordaram só ${bestOpposite.matches} de ${bestOpposite.sharedRounds} rodadas`,
        accentColor: '#E05A47',
      }
    : null;

  return { soulmates, opposites };
}

/**
 * Calcula a classificação final, os 4 prêmios individuais e os prêmios de dupla do Pódio Final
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

        // Na v2.2, maioria pode resultar em birds_received <= 0 (0, -1, -2 ou -3)
        if (!isTimeout && ans.birds_received <= 0) {
          majorityRounds += 1;
          currentStreak += 1;
          if (currentStreak > maxMajorityStreak) {
            maxMajorityStreak = currentStreak;
          }
        } else {
          currentStreak = 0;
        }

        if (!isTimeout && ans.birds_received >= 2) {
          // Conta como resposta única apenas quando o grupo daquela rodada tinha tamanho 1 e não foi Caos Total
          const sameGroupCount = players.reduce((acc, other) => {
            const oAns = answerIndex.get(`${round.id}:${other.id}`);
            if (isValidAnswer(oAns) && oAns.group_id === ans.group_id) return acc + 1;
            return acc;
          }, 0);
          const hasMajority = (round.majority_group_ids?.length ?? 0) > 0;
          if (sameGroupCount === 1 && (hasMajority || ans.birds_received === 2)) {
            uniqueAnswers += 1;
          }
        }
      });
    } else {
      answers
        .filter((a) => a.player_id === player.id)
        .forEach((ans) => {
          if (isLateJoinAnswer(ans)) return;
          const isTimeout = ans.group_id === TIMEOUT_GROUP_ID || ans.raw_text.trim() === '';
          if (!isTimeout && ans.birds_received <= 0) {
            majorityRounds += 1;
          }
          if (!isTimeout && ans.birds_received >= 2) {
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
    const firstSameScoreIdx = sortedPlayers.findIndex(
      (p) => p.birds_count === player.birds_count
    );
    return {
      player,
      rank: firstSameScoreIdx >= 0 ? firstSameScoreIdx + 1 : index + 1,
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
      pairAwards: { soulmates: null, opposites: null },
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
      iconName: 'Flame',
    },
  ];

  const pairAwards = calculatePairAwards(sortedPlayers, orderedRounds, answerIndex);

  return {
    ranking,
    firstPlaceWinners,
    hasFirstPlaceTie: firstPlaceWinners.length >= 2,
    awards,
    pairAwards,
  };
}
