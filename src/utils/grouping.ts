import { Answer, AnswerGroup, Player } from '../types';

/**
 * Normaliza um texto para comparação:
 * 1. Converte para minúsculas
 * 2. Remove acentos e diacríticos via NFD
 * 3. Remove pontuação e caracteres especiais
 * 4. Remove artigos e preposições comuns no português (o, a, os, as, um, uma, de, do, da, em, no, na, com)
 * 5. Remove espaços extras
 */
export function normalizeAnswer(text: string): string {
  if (!text) return '';
  
  let normalized = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove acentos
    .replace(/[^\w\s]/gi, ' ') // remove pontuações
    .trim();

  // Lista de stop-words comuns que não mudam a resposta
  const stopWords = new Set([
    'o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas',
    'de', 'do', 'da', 'dos', 'das',
    'em', 'no', 'na', 'nos', 'nas',
    'com', 'por', 'para', 'pra', 'e'
  ]);

  const words = normalized
    .split(/\s+/)
    .filter(word => !stopWords.has(word) && word.length > 0);

  return words.join(' ');
}

/**
 * Calcula a distância de Levenshtein entre duas strings
 */
export function levenshteinDistance(a: string, b: string): number {
  const matrix: number[][] = [];

  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substituição
          matrix[i][j - 1] + 1,     // inserção
          matrix[i - 1][j] + 1      // deleção
        );
      }
    }
  }

  return matrix[b.length][a.length];
}

/**
 * Verifica se duas respostas devem ser pré-agrupadas automaticamente:
 * - Se normalizadas forem idênticas
 * - Ou se uma contém a outra (ex: "calabresa" vs "pizza de calabresa")
 * - Ou distância de Levenshtein <= 2 para palavras com mais de 5 letras
 */
export function areAnswersSimilar(rawA: string, rawB: string): boolean {
  const normA = normalizeAnswer(rawA);
  const normB = normalizeAnswer(rawB);

  if (!normA || !normB) return false;
  if (normA === normB) return true;

  // Se uma contém a outra inteiramente
  if (normA.includes(normB) || normB.includes(normA)) {
    return true;
  }

  // Tolerância a pequenos erros de digitação (ex: calabreza vs calabresa)
  const maxLen = Math.max(normA.length, normB.length);
  if (maxLen >= 5) {
    const dist = levenshteinDistance(normA, normB);
    if (dist <= 2) return true;
  }

  return false;
}

/**
 * Pré-agrupa respostas automaticamente em "Galhos"
 */
export function autoGroupAnswers(
  answers: Answer[],
  players: Player[]
): AnswerGroup[] {
  const playerMap = new Map(players.map(p => [p.id, p]));
  const groups: AnswerGroup[] = [];

  for (const ans of answers) {
    const player = playerMap.get(ans.player_id);
    const item = {
      answerId: ans.id,
      playerId: ans.player_id,
      playerName: player?.name || 'Jogador',
      playerAvatar: player?.avatar_bird || 'pombo',
      playerColor: player?.color || '#94A3B8',
      text: ans.raw_text,
    };

    // Tentar encaixar em um grupo existente
    let foundGroup = false;
    for (const group of groups) {
      // Checa se é similar a alguma resposta já no grupo
      const matchesAny = group.answers.some(a => areAnswersSimilar(a.text, ans.raw_text));
      if (matchesAny) {
        group.answers.push(item);
        foundGroup = true;
        break;
      }
    }

    if (!foundGroup) {
      // Cria novo grupo
      const groupId = `group-${groups.length + 1}-${Date.now().toString(36)}`;
      groups.push({
        id: groupId,
        displayTitle: ans.raw_text || 'Sem resposta',
        answers: [item],
      });
    }
  }

  // Ordena grupos por tamanho (maior grupo primeiro)
  return groups.sort((a, b) => b.answers.length - a.answers.length);
}

export interface ScoreResult {
  playerPenalties: Record<string, number>; // playerId -> birds received (0, 1 or 2)
  majorityGroupIds: string[];
  isTotalChaos: boolean;
}

/**
 * Calcula a pontuação e penalidades de acordo com as regras de Segue o Bando:
 * - Maioria (ou empates no topo): 0 pássaros (salvo)
 * - Fugiu do Bando (minoria com >= 2 jogadores): +1 pássaro
 * - Pássaro Solitário (única pessoa no grupo): +2 pássaros
 * - Caos Total (todos os jogadores deram respostas únicas): +1 pássaro para todos
 * - Não respondeu (texto vazio): +2 pássaros
 */
export function calculateRoundScores(
  groups: AnswerGroup[],
  allPlayers: Player[]
): ScoreResult {
  const playerPenalties: Record<string, number> = {};
  const activeAnsweredPlayerIds = new Set<string>();

  groups.forEach(g => {
    g.answers.forEach(a => {
      activeAnsweredPlayerIds.add(a.playerId);
    });
  });

  // Se todos os jogadores que responderam deram respostas únicas (cada grupo tem tamanho 1)
  const isTotalChaos = groups.length > 1 && groups.every(g => g.answers.length === 1);

  if (isTotalChaos) {
    groups.forEach(g => {
      g.answers.forEach(a => {
        playerPenalties[a.playerId] = 1; // Regra de alívio: +1 pássaro para todos
      });
    });

    // Quem nem respondeu toma penalidade máxima (+2)
    allPlayers.forEach(p => {
      if (!activeAnsweredPlayerIds.has(p.id)) {
        playerPenalties[p.id] = 2;
      }
    });

    return {
      playerPenalties,
      majorityGroupIds: [],
      isTotalChaos: true,
    };
  }

  // Descobre o tamanho máximo do grupo
  let maxSize = 0;
  for (const g of groups) {
    if (g.answers.length > maxSize) {
      maxSize = g.answers.length;
    }
  }

  const majorityGroupIds: string[] = [];

  for (const g of groups) {
    const isMajority = g.answers.length === maxSize && maxSize > 1;
    if (isMajority) {
      majorityGroupIds.push(g.id);
      g.isMajority = true;
      // Maioria: 0 pássaros
      g.answers.forEach(a => {
        playerPenalties[a.playerId] = 0;
      });
    } else if (g.answers.length >= 2) {
      // Minoria com pelo menos 1 parceiro: +1 pássaro
      g.answers.forEach(a => {
        playerPenalties[a.playerId] = 1;
      });
    } else {
      // Pássaro Solitário (resposta única): +2 pássaros
      g.answers.forEach(a => {
        playerPenalties[a.playerId] = 2;
      });
    }
  }

  // Jogadores que não responderam levam penalidade máxima
  allPlayers.forEach(p => {
    if (!activeAnsweredPlayerIds.has(p.id)) {
      playerPenalties[p.id] = 2;
    }
  });

  return {
    playerPenalties,
    majorityGroupIds,
    isTotalChaos: false,
  };
}
