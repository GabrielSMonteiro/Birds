import type { BirdId } from '../components/birds/BirdAvatar';
import { isValidAnswer } from './grouping';
import type { Answer, Player, Round } from '../types/game';

const DIARY_STORAGE_KEY = 'segue_o_bando_flight_diary_v1';
const DIARY_EVENT_NAME = 'segue-o-bando-diary-change';
const MAX_RECORDED_KEYS = 60;
const MAX_RECENT_MATCHES = 8;

export interface RecentMatchEntry {
  roomCode: string;
  dateIso: string;
  rank: number;
  totalPlayers: number;
  birdsCount: number;
  birdId: BirdId;
  roundsCount: number;
  won: boolean;
}

export interface FlightDiaryStats {
  matchesPlayed: number;
  wins: number;
  podiums: number;
  bestMajorityStreak: number;
  totalMajorityRounds: number;
  allInWins: number;
  zeroBirdMatches: number;
  birdWins: Partial<Record<BirdId, number>>;
  birdPlays: Partial<Record<BirdId, number>>;
  recordedMatchKeys: string[];
  recentMatches: RecentMatchEntry[];
}

export interface DiaryMedal {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
}

function createEmptyStats(): FlightDiaryStats {
  return {
    matchesPlayed: 0,
    wins: 0,
    podiums: 0,
    bestMajorityStreak: 0,
    totalMajorityRounds: 0,
    allInWins: 0,
    zeroBirdMatches: 0,
    birdWins: {},
    birdPlays: {},
    recordedMatchKeys: [],
    recentMatches: [],
  };
}

export function getFlightDiaryStats(): FlightDiaryStats {
  try {
    if (typeof localStorage === 'undefined') return createEmptyStats();
    const raw = localStorage.getItem(DIARY_STORAGE_KEY);
    if (!raw) return createEmptyStats();
    const parsed = JSON.parse(raw) as Partial<FlightDiaryStats>;
    return {
      ...createEmptyStats(),
      ...parsed,
      birdWins: parsed.birdWins ?? {},
      birdPlays: parsed.birdPlays ?? {},
      recordedMatchKeys: Array.isArray(parsed.recordedMatchKeys)
        ? parsed.recordedMatchKeys
        : [],
      recentMatches: Array.isArray(parsed.recentMatches) ? parsed.recentMatches : [],
    };
  } catch {
    return createEmptyStats();
  }
}

function saveFlightDiaryStats(stats: FlightDiaryStats): FlightDiaryStats {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DIARY_STORAGE_KEY, JSON.stringify(stats));
    }
  } catch {
    // ignore quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DIARY_EVENT_NAME));
  }
  return stats;
}

export function clearFlightDiaryStats(): FlightDiaryStats {
  return saveFlightDiaryStats(createEmptyStats());
}

export function subscribeFlightDiary(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onChange = () => listener();
  window.addEventListener(DIARY_EVENT_NAME, onChange);
  return () => window.removeEventListener(DIARY_EVENT_NAME, onChange);
}

export interface RecordMatchParams {
  roomId: string;
  roomCode: string;
  currentPlayer: Player;
  rank: number;
  won: boolean;
  totalPlayers: number;
  historyRounds: Round[];
  historyAnswers: Answer[];
}

/**
 * Registra uma partida finalizada no Diário de Voo local de forma idempotente
 * (nunca duplica se o usuário atualizar a página no Pódio Final).
 */
export function recordFinishedMatch({
  roomId,
  roomCode,
  currentPlayer,
  rank,
  won,
  totalPlayers,
  historyRounds,
  historyAnswers,
}: RecordMatchParams): FlightDiaryStats {
  const stats = getFlightDiaryStats();
  const firstRoundId = historyRounds[0]?.id ?? 'r0';
  const matchKey = `${roomId}:${historyRounds.length}:${firstRoundId}`;

  if (stats.recordedMatchKeys.includes(matchKey)) {
    return stats;
  }

  // Calcula sequência máxima na maioria e vitórias em "Aposto Tudo!" nesta partida
  const orderedRounds = [...historyRounds].sort((a, b) => a.round_number - b.round_number);
  const myAnswerByRound = new Map<string, Answer>();
  historyAnswers.forEach((a) => {
    if (a.player_id === currentPlayer.id) {
      myAnswerByRound.set(a.round_id, a);
    }
  });

  let currentStreak = 0;
  let bestMatchStreak = 0;
  let majorityRounds = 0;
  let allInWins = 0;

  for (const round of orderedRounds) {
    const ans = myAnswerByRound.get(round.id);
    if (!ans || !isValidAnswer(ans)) {
      currentStreak = 0;
      continue;
    }
    const inMajority = ans.birds_received <= 0;
    if (inMajority) {
      currentStreak += 1;
      majorityRounds += 1;
      if (currentStreak > bestMatchStreak) bestMatchStreak = currentStreak;
      if (ans.is_all_in) allInWins += 1;
    } else {
      currentStreak = 0;
    }
  }

  const birdId = currentPlayer.avatar_bird;
  const nextBirdPlays: Partial<Record<BirdId, number>> = {
    ...stats.birdPlays,
    [birdId]: (stats.birdPlays[birdId] ?? 0) + 1,
  };
  const nextBirdWins: Partial<Record<BirdId, number>> = {
    ...stats.birdWins,
    ...(won ? { [birdId]: (stats.birdWins[birdId] ?? 0) + 1 } : {}),
  };

  const entry: RecentMatchEntry = {
    roomCode,
    dateIso: new Date().toISOString(),
    rank,
    totalPlayers,
    birdsCount: currentPlayer.birds_count,
    birdId,
    roundsCount: orderedRounds.length,
    won,
  };

  const next: FlightDiaryStats = {
    matchesPlayed: stats.matchesPlayed + 1,
    wins: stats.wins + (won ? 1 : 0),
    podiums: stats.podiums + (rank <= 3 ? 1 : 0),
    bestMajorityStreak: Math.max(stats.bestMajorityStreak, bestMatchStreak),
    totalMajorityRounds: stats.totalMajorityRounds + majorityRounds,
    allInWins: stats.allInWins + allInWins,
    zeroBirdMatches:
      stats.zeroBirdMatches + (orderedRounds.length >= 3 && currentPlayer.birds_count === 0 ? 1 : 0),
    birdWins: nextBirdWins,
    birdPlays: nextBirdPlays,
    recordedMatchKeys: [matchKey, ...stats.recordedMatchKeys].slice(0, MAX_RECORDED_KEYS),
    recentMatches: [entry, ...stats.recentMatches].slice(0, MAX_RECENT_MATCHES),
  };

  return saveFlightDiaryStats(next);
}

/** Retorna o pássaro com mais vitórias (ou mais jogado, se ainda não houver vitórias) */
export function getLuckyBird(
  stats: FlightDiaryStats
): { birdId: BirdId; wins: number; plays: number } | null {
  const winEntries = Object.entries(stats.birdWins) as [BirdId, number][];
  const topWin = winEntries
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])[0];

  if (topWin) {
    return {
      birdId: topWin[0],
      wins: topWin[1],
      plays: stats.birdPlays[topWin[0]] ?? topWin[1],
    };
  }

  const playEntries = Object.entries(stats.birdPlays) as [BirdId, number][];
  const topPlay = playEntries
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])[0];

  if (topPlay) {
    return {
      birdId: topPlay[0],
      wins: 0,
      plays: topPlay[1],
    };
  }

  return null;
}

export function getDiaryMedals(stats: FlightDiaryStats): DiaryMedal[] {
  return [
    {
      id: 'first_flight',
      title: 'Primeiro Voo',
      description: 'Complete sua primeira partida',
      unlocked: stats.matchesPlayed >= 1,
    },
    {
      id: 'flock_leader',
      title: 'Líder do Bando',
      description: 'Termine uma partida em 1º lugar',
      unlocked: stats.wins >= 1,
    },
    {
      id: 'hive_mind',
      title: 'Mente Coletiva',
      description: 'Fique 3+ rodadas seguidas na maioria',
      unlocked: stats.bestMajorityStreak >= 3,
    },
    {
      id: 'bold_bet',
      title: 'Coragem Pura',
      description: 'Acerte uma aposta Aposto Tudo!',
      unlocked: stats.allInWins >= 1,
    },
    {
      id: 'untouchable',
      title: 'Asas Limpas',
      description: 'Termine um jogo (3+ rodadas) com 0 pássaros',
      unlocked: stats.zeroBirdMatches >= 1,
    },
    {
      id: 'veteran',
      title: 'Veterano do Ninho',
      description: 'Jogue 5 ou mais partidas',
      unlocked: stats.matchesPlayed >= 5,
    },
  ];
}
