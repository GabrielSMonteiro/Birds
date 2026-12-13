import type { Answer, Player, RoundModifier } from '../types/game';
import type { ImpostorOutcomeForScoring } from './chaosEngine';

export const TIMEOUT_GROUP_ID = '__TIMEOUT__';
export const LATE_JOIN_GROUP_ID = '__LATE_JOIN__';

export type ScoreCategory =
  | 'MAJORITY'
  | 'MINORITY'
  | 'SOLITARY'
  | 'CHAOS'
  | 'TIMEOUT'
  | 'LATE_JOIN';

export interface PlayerRoundScore {
  /** Delta efetivo já limitado para o jogador nunca ficar com birds_count < 0 */
  birdsReceived: number;
  /** Delta teórico da rodada antes do clamp (ex.: -2 ou -3) */
  rawDelta: number;
  /** Novo placar do jogador após aplicar a rodada */
  nextBirdsCount: number;
  category: ScoreCategory;
  isAllIn: boolean;
}

export interface RoundScoreSummary {
  scoresByPlayerId: Record<string, PlayerRoundScore>;
  majorityGroupIds: string[];
  totalBirdsAwarded: number;
  isChaos: boolean;
}

const LEADING_ARTICLES = new Set([
  'o',
  'a',
  'os',
  'as',
  'um',
  'uma',
  'uns',
  'umas',
]);

const PLURAL_EXCEPTIONS = new Set([
  'onibus',
  'lapis',
  'tenis',
  'virus',
  'pais',
  'cais',
  'oasis',
  'atlas',
  'deus',
  'caos',
  'mais',
  'pois',
  'dois',
  'tres',
  'seis',
  'apos',
  'menos',
  'antes',
  'depois',
  'apenas',
  'gratis',
  'campus',
  'status',
  'bonus',
  'ferias',
  'oculos',
  'cosmos',
  'pires',
]);

/**
 * Normaliza plurais simples comuns em português de forma conservadora
 * (apenas tokens com 4+ letras fora da lista de exceções).
 */
export function singularizePortugueseToken(token: string): string {
  if (token.length < 4 || PLURAL_EXCEPTIONS.has(token)) {
    return token;
  }

  // ões / ães / ãos (já sem acento após NFD) -> ao
  if (/(oes|aes|aos)$/.test(token)) {
    return `${token.slice(0, -3)}ao`;
  }

  // eis / ais / ois -> el / al / ol (ex.: animais -> animal, papeis -> papel, farois -> farol)
  if (token.length >= 5) {
    if (token.endsWith('eis')) return `${token.slice(0, -3)}el`;
    if (token.endsWith('ais')) return `${token.slice(0, -3)}al`;
    if (token.endsWith('ois')) return `${token.slice(0, -3)}ol`;
  }

  // ns -> m (ex.: nuvens -> nuvem, homens -> homem)
  if (token.endsWith('ns')) {
    return `${token.slice(0, -2)}m`;
  }

  // res / zes -> r / z (ex.: flores -> flor, luzes -> luz)
  if (token.length >= 5 && (token.endsWith('res') || token.endsWith('zes'))) {
    return token.slice(0, -2);
  }

  // s final simples (evita ss, us, is e palavras curtas terminadas em os)
  if (token.endsWith('s')) {
    if (
      token.endsWith('ss') ||
      token.endsWith('us') ||
      token.endsWith('is') ||
      (token.endsWith('os') && token.length <= 4)
    ) {
      return token;
    }
    return token.slice(0, -1);
  }

  return token;
}

/**
 * Normaliza uma resposta para chave de agrupamento justa (preservando raw_text na tela):
 * - minúsculas, trim e remoção de acentos (NFD)
 * - remove pontuação e colapsa espaços
 * - remove artigos iniciais quando houver mais de uma palavra
 * - normaliza plurais simples comuns em PT-BR de forma conservadora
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

  if (!cleaned) return '';

  const tokens = cleaned.split(' ');
  const withoutArticle =
    tokens.length > 1 && LEADING_ARTICLES.has(tokens[0])
      ? tokens.slice(1)
      : tokens;

  return withoutArticle.map(singularizePortugueseToken).join(' ').trim();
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
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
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

export function isLateJoinAnswer(answer: Answer | undefined | null): boolean {
  return Boolean(
    answer &&
    (answer.group_id === LATE_JOIN_GROUP_ID || answer.raw_text === LATE_JOIN_GROUP_ID)
  );
}

export function isValidAnswer(answer: Answer | undefined | null): answer is Answer {
  return Boolean(
    answer &&
    !isLateJoinAnswer(answer) &&
    answer.raw_text.trim().length > 0 &&
    answer.group_id !== TIMEOUT_GROUP_ID
  );
}

/**
 * Pré-agrupa respostas válidas por componentes conectados (se A ≈ B e B ≈ C, ficam no mesmo grupo).
 * Ignora respostas vazias, __TIMEOUT__ e __LATE_JOIN__.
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
 * Calcula a pontuação exata da rodada conforme as regras oficiais do Voe Junto,
 * aplicando modificadores de rodada especial (`golden_nest`, `double_flock`) e a ficha `is_all_in`.
 * Jogadores com registro `__LATE_JOIN__` são ignorados (sempre 0).
 */
export function calculateRoundScores(
  players: Player[],
  answers: Answer[],
  modifier: RoundModifier = 'normal',
  impostorOutcome?: ImpostorOutcomeForScoring | null
): RoundScoreSummary {
  const scoresByPlayerId: Record<string, PlayerRoundScore> = {};
  const playerById = new Map<string, Player>();
  players.forEach((p) => playerById.set(p.id, p));

  const answerByPlayerId = new Map<string, Answer>();
  answers.forEach((a) => answerByPlayerId.set(a.player_id, a));

  const applyModifiersAndClamp = (
    playerId: string,
    basePenalty: number,
    category: ScoreCategory
  ): PlayerRoundScore => {
    const player = playerById.get(playerId);
    const currentBirds = player?.birds_count ?? 0;
    const ans = answerByPlayerId.get(playerId);
    const isAllIn = Boolean(isValidAnswer(ans) && ans.is_all_in);

    if (category === 'LATE_JOIN') {
      return {
        birdsReceived: 0,
        rawDelta: 0,
        nextBirdsCount: currentBirds,
        category,
        isAllIn: false,
      };
    }

    const isImpostorWithVerdict = Boolean(
      impostorOutcome &&
        impostorOutcome.impostorPlayerId === playerId &&
        impostorOutcome.votesCast > 0
    );
    const impostorEscaped = isImpostorWithVerdict && !impostorOutcome!.caught;

    // Se a Ave Impostora escapou sem ser a mais votada, escapa da penalidade de isolado (+2 -> 0)
    let rawDelta = impostorEscaped && category === 'SOLITARY' ? 0 : basePenalty;

    // 1. Bando Dobrado: multiplica penalidades por 2 (+2 minoria/caos, +4 único/timeout)
    if (modifier === 'double_flock' && rawDelta > 0) {
      rawDelta *= 2;
    }

    // 2. Ninho Dourado: quem fica na maioria devolve 1 pássaro
    if (modifier === 'golden_nest' && category === 'MAJORITY') {
      rawDelta -= 1;
    }

    // 3. Ficha "Aposto Tudo!": acertou maioria (-2), errou maioria (+2 extras)
    if (isAllIn) {
      rawDelta += category === 'MAJORITY' ? -2 : 2;
    }

    // 4. Veredito da Ave Impostora: descoberta (+1 extra); escapou (-1 pássaro)
    if (isImpostorWithVerdict) {
      rawDelta += impostorOutcome!.caught ? 1 : -1;
    }

    // Clamp em 0 para ninguém ficar com pássaros negativos
    const nextBirdsCount = Math.max(0, currentBirds + rawDelta);
    const actualDelta = nextBirdsCount - currentBirds;

    return {
      birdsReceived: actualDelta,
      rawDelta,
      nextBirdsCount,
      category,
      isAllIn,
    };
  };

  const groups = new Map<string, string[]>();
  let validCount = 0;

  players.forEach((player) => {
    const ans = answerByPlayerId.get(player.id);

    if (isLateJoinAnswer(ans)) {
      scoresByPlayerId[player.id] = applyModifiersAndClamp(player.id, 0, 'LATE_JOIN');
      return;
    }

    if (!isValidAnswer(ans)) {
      scoresByPlayerId[player.id] = applyModifiersAndClamp(player.id, 2, 'TIMEOUT');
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

  if (validCount === 1) {
    const [[onlyGroupId, [onlyPlayerId]]] = Array.from(groups.entries());
    scoresByPlayerId[onlyPlayerId] = applyModifiersAndClamp(onlyPlayerId, 0, 'MAJORITY');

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

  if (maxGroupSize === 1) {
    groups.forEach((memberIds) => {
      memberIds.forEach((playerId) => {
        scoresByPlayerId[playerId] = applyModifiersAndClamp(playerId, 1, 'CHAOS');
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

  const majorityGroupIds: string[] = [];

  groups.forEach((memberIds, groupId) => {
    if (memberIds.length === maxGroupSize) {
      majorityGroupIds.push(groupId);
      memberIds.forEach((playerId) => {
        scoresByPlayerId[playerId] = applyModifiersAndClamp(playerId, 0, 'MAJORITY');
      });
    } else if (memberIds.length >= 2) {
      memberIds.forEach((playerId) => {
        scoresByPlayerId[playerId] = applyModifiersAndClamp(playerId, 1, 'MINORITY');
      });
    } else {
      memberIds.forEach((playerId) => {
        scoresByPlayerId[playerId] = applyModifiersAndClamp(playerId, 2, 'SOLITARY');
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

export const calculateRoundBirds = calculateRoundScores;
