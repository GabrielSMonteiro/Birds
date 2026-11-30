import type { Answer, Player } from '../types/game';

export const TIMEOUT_GROUP_ID = '__TIMEOUT__';

export type ScoreCategory = 'MAJORITY' | 'MINORITY' | 'SOLITARY' | 'CHAOS' | 'TIMEOUT';

export interface PlayerRoundScore {
  birdsReceived: number;
  category: ScoreCategory;
}

export interface RoundScoreSummary {
  scoresByPlayerId: Record<string, PlayerRoundScore>;
  majorityGroupIds: string[];
  totalBirdsAwarded: number;
  isChaos: boolean;
}

const LEADING_ARTICLE_REGEX = /^(o|a|os|as|um|uma|uns|umas)\s+/;

/**
 * Normaliza uma resposta para comparação justa:
 * - minúsculas e trim
 * - remove acentos (NFD)
 * - remove pontuação e símbolos especiais (mantém letras, números e espaços)
 * - colapsa espaços duplicados
 * - remove artigos iniciais comuns em PT-BR apenas no início da frase
 */
export function normalizeAnswerText(raw: string): string {
  if (!raw) return '';

  const cleaned = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned.replace(LEADING_ARTICLE_REGEX, '').trim();
}

/**
 * Distância de edição (Levenshtein) padrão entre duas strings.
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const rows = b.length + 1;
  const cols = a.length + 1;
  const dp: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

  for (let i = 0; i < rows; i++) dp[i][0] = i;
  for (let j = 0; j < cols; j++) dp[0][j] = j;

  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = b.charAt(i - 1) === a.charAt(j - 1) ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,       // deleção
        dp[i][j - 1] + 1,       // inserção
        dp[i - 1][j - 1] + cost // substituição
      );
    }
  }

  return dp[b.length][a.length];
}

/**
 * Verifica se duas respostas já normalizadas devem ser agrupadas automaticamente.
 */
export function areAnswersSimilar(normA: string, normB: string): boolean {
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  // Diferença simples de plural (ex: "gato" vs "gatos")
  if (
    (normA.length >= 4 && `${normA}s` === normB) ||
    (normB.length >= 4 && `${normB}s` === normA)
  ) {
    return true;
  }

  const minLen = Math.min(normA.length, normB.length);
  if (minLen < 5) return false;

  const dist = levenshteinDistance(normA, normB);
  if (minLen >= 5 && dist <= 1) return true;
  if (minLen >= 8 && dist <= 2) return true;

  return false;
}

export function isValidAnswer(answer: Answer | undefined | null): answer is Answer {
  return Boolean(
    answer &&
    answer.raw_text.trim().length > 0 &&
    answer.group_id !== TIMEOUT_GROUP_ID
  );
}

/**
 * Pré-agrupa respostas válidas por componentes conectados (se A ≈ B e B ≈ C, ficam no mesmo grupo).
 * Retorna um mapa `{ [answerId]: 'grp_1' | 'grp_2' | ... }`.
 */
export function autoGroupAnswers(answers: Answer[]): Record<string, string> {
  const validAnswers = answers.filter(isValidAnswer);
  const n = validAnswers.length;
  if (n === 0) return {};

  const normalized = validAnswers.map((a) => normalizeAnswerText(a.raw_text));
  const visited = new Array<boolean>(n).fill(false);
  const result: Record<string, string> = {};
  let groupCounter = 0;

  for (let i = 0; i < n; i++) {
    if (visited[i]) continue;

    groupCounter += 1;
    const groupId = `grp_${groupCounter}`;
    const queue: number[] = [i];
    visited[i] = true;

    while (queue.length > 0) {
      const curr = queue.shift()!;
      result[validAnswers[curr].id] = groupId;

      for (let j = 0; j < n; j++) {
        if (visited[j]) continue;
        if (areAnswersSimilar(normalized[curr], normalized[j])) {
          visited[j] = true;
          queue.push(j);
        }
      }
    }
  }

  return result;
}

/**
 * Calcula a pontuação exata da rodada conforme as regras oficiais do Segue o Bando:
 * - Tempo esgotado (sem resposta válida): +2 pássaros (TIMEOUT)
 * - Apenas 1 resposta válida na sala inteira: 0 pássaros (MAJORITY)
 * - Caos Total (maxGroupSize === 1 e 2+ respostas válidas): +1 pássaro p/ quem respondeu (CHAOS)
 * - Maioria ou empate no topo (group.size === maxGroupSize >= 2): 0 pássaros (MAJORITY)
 * - Minoria (2 <= group.size < maxGroupSize): +1 pássaro (MINORITY)
 * - Pássaro Solitário (group.size === 1 com maxGroupSize >= 2): +2 pássaros (SOLITARY)
 */
export function calculateRoundScores(
  players: Player[],
  answers: Answer[]
): RoundScoreSummary {
  const scoresByPlayerId: Record<string, PlayerRoundScore> = {};
  const answerByPlayerId = new Map<string, Answer>();
  answers.forEach((a) => answerByPlayerId.set(a.player_id, a));

  const groups = new Map<string, string[]>(); // groupId -> playerIds[]
  let validCount = 0;

  players.forEach((player) => {
    const ans = answerByPlayerId.get(player.id);
    if (!isValidAnswer(ans)) {
      scoresByPlayerId[player.id] = { birdsReceived: 2, category: 'TIMEOUT' };
      return;
    }

    validCount += 1;
    const groupId = ans.group_id || `grp_single_${ans.id}`;
    const list = groups.get(groupId) ?? [];
    list.push(player.id);
    groups.set(groupId, list);
  });

  if (validCount === 0) {
    const totalBirdsAwarded = Object.values(scoresByPlayerId).reduce(
      (sum, s) => sum + s.birdsReceived,
      0
    );
    return {
      scoresByPlayerId,
      majorityGroupIds: [],
      totalBirdsAwarded,
      isChaos: false,
    };
  }

  // Apenas 1 jogador respondeu na sala inteira (demais deram timeout)
  if (validCount === 1) {
    const [[onlyGroupId, [onlyPlayerId]]] = Array.from(groups.entries());
    scoresByPlayerId[onlyPlayerId] = { birdsReceived: 0, category: 'MAJORITY' };

    const totalBirdsAwarded = Object.values(scoresByPlayerId).reduce(
      (sum, s) => sum + s.birdsReceived,
      0
    );
    return {
      scoresByPlayerId,
      majorityGroupIds: [onlyGroupId],
      totalBirdsAwarded,
      isChaos: false,
    };
  }

  let maxGroupSize = 0;
  groups.forEach((memberIds) => {
    if (memberIds.length > maxGroupSize) {
      maxGroupSize = memberIds.length;
    }
  });

  // Caos Total: todas as respostas válidas são únicas (2+ respostas válidas)
  if (maxGroupSize === 1) {
    groups.forEach((memberIds) => {
      memberIds.forEach((playerId) => {
        scoresByPlayerId[playerId] = { birdsReceived: 1, category: 'CHAOS' };
      });
    });

    const totalBirdsAwarded = Object.values(scoresByPlayerId).reduce(
      (sum, s) => sum + s.birdsReceived,
      0
    );
    return {
      scoresByPlayerId,
      majorityGroupIds: [],
      totalBirdsAwarded,
      isChaos: true,
    };
  }

  // Caso padrão (maxGroupSize >= 2)
  const majorityGroupIds: string[] = [];

  groups.forEach((memberIds, groupId) => {
    if (memberIds.length === maxGroupSize) {
      majorityGroupIds.push(groupId);
      memberIds.forEach((playerId) => {
        scoresByPlayerId[playerId] = { birdsReceived: 0, category: 'MAJORITY' };
      });
    } else if (memberIds.length >= 2) {
      memberIds.forEach((playerId) => {
        scoresByPlayerId[playerId] = { birdsReceived: 1, category: 'MINORITY' };
      });
    } else {
      memberIds.forEach((playerId) => {
        scoresByPlayerId[playerId] = { birdsReceived: 2, category: 'SOLITARY' };
      });
    }
  });

  const totalBirdsAwarded = Object.values(scoresByPlayerId).reduce(
    (sum, s) => sum + s.birdsReceived,
    0
  );

  return {
    scoresByPlayerId,
    majorityGroupIds,
    totalBirdsAwarded,
    isChaos: false,
  };
}
