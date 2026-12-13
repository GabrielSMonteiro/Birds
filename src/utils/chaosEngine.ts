import type { BirdId } from '../components/birds/BirdAvatar';
import { isLateJoinAnswer, isValidAnswer } from './grouping';
import type { Answer, Player, RoundModifier } from '../types/game';

/** Acessórios cômicos da vergonha que duram 1 rodada no avatar */
export type ShameAccessory = 'sleep_cap' | 'clown_nose' | 'dizzy_stars';

/** Estado visual de meme aplicado sobre o avatar de um jogador */
export interface PlayerMemeVisual {
  tomatoSplattered?: boolean;
  flowerCleansed?: boolean;
  shameAccessory?: ShameAccessory | null;
}

/** Pérola da Partida (resposta que mais recebeu reações "Quê?!") */
export interface MatchPearl {
  answerText: string;
  playerId: string;
  playerName: string;
  playerBird: BirdId;
  questionText: string;
  whatCount: number;
  roundNumber: number;
}

/** Par de perguntas parecidas para o modo opcional "Ave Impostora" */
export interface ImpostorQuestionPair {
  id: number;
  category: string;
  majorityText: string;
  impostorText: string;
}

export const TOMATO_SPLAT_THRESHOLD = 4;
export const FLOWER_CLEANSE_REDUCTION = 2;
export const CHOIR_WINDOW_MS = 1800;
export const CHOIR_COOLDOWN_MS = 8000;
export const SEAGULL_DURATION_MS = 5200;
export const PRANK_FLIP_DURATION_MS = 4000;
export const PRANK_FINAL_STRETCH_MAX_POOL = 10;
export const PRANK_FINAL_STRETCH_MAX_ROUNDS_LEFT = 2;

const IMPOSTOR_PREF_KEY = 'segue_o_bando_impostor_pref';
const IMPOSTOR_ROOM_KEY_PREFIX = 'segue_o_bando_impostor_';
const IMPOSTOR_USED_PAIRS_KEY = 'segue_o_bando_impostor_used_pairs_v1';

/**
 * 28 pares brasileiros hilários para o modo "Ave Impostora".
 * A pergunta da maioria e a do impostor ficam perto o bastante para gerar
 * confusão genuína — mas longe o bastante para fazer a sala inteira gargalhar!
 */
export const IMPOSTOR_QUESTION_PAIRS: ImpostorQuestionPair[] = [
  {
    id: 1,
    category: 'Ave Impostora',
    majorityText: 'Algo indispensável para levar à praia.',
    impostorText: 'Algo indispensável para levar ao banheiro.',
  },
  {
    id: 2,
    category: 'Ave Impostora',
    majorityText: 'Uma desculpa clássica para faltar no trabalho.',
    impostorText: 'Uma desculpa clássica para terminar um namoro.',
  },
  {
    id: 3,
    category: 'Ave Impostora',
    majorityText: 'Algo que você grita quando vê uma barata voadora.',
    impostorText: 'Algo que você grita quando ganha na loteria.',
  },
  {
    id: 4,
    category: 'Ave Impostora',
    majorityText: 'Algo que todo mundo faz no elevador.',
    impostorText: 'Algo que todo mundo faz no chuveiro.',
  },
  {
    id: 5,
    category: 'Ave Impostora',
    majorityText: 'Um presente clássico de aniversário.',
    impostorText: 'Um objeto estranho de encontrar debaixo da cama.',
  },
  {
    id: 6,
    category: 'Ave Impostora',
    majorityText: 'Algo que não pode faltar num churrasco de domingo.',
    impostorText: 'Algo que não pode faltar num hospital.',
  },
  {
    id: 7,
    category: 'Ave Impostora',
    majorityText: 'Um lugar ótimo para o primeiro encontro.',
    impostorText: 'Um lugar péssimo para ficar preso por 5 horas.',
  },
  {
    id: 8,
    category: 'Ave Impostora',
    majorityText: 'Algo que você guarda na geladeira.',
    impostorText: 'Algo que você guarda no bolso da calça.',
  },
  {
    id: 9,
    category: 'Ave Impostora',
    majorityText: 'Um som que te acorda de manhã.',
    impostorText: 'Um som assustador às 3 da madrugada.',
  },
  {
    id: 10,
    category: 'Ave Impostora',
    majorityText: 'Uma comida que fica melhor gelada.',
    impostorText: 'Uma comida que você nunca comeria no café da manhã.',
  },
  {
    id: 11,
    category: 'Ave Impostora',
    majorityText: 'Algo que você leva na mala de viagem.',
    impostorText: 'Algo que você levaria para um apocalipse zumbi.',
  },
  {
    id: 12,
    category: 'Ave Impostora',
    majorityText: 'Um animal fofo de estimação.',
    impostorText: 'Um animal que você não gostaria de encontrar na sua cozinha.',
  },
  {
    id: 13,
    category: 'Ave Impostora',
    majorityText: 'Algo que toda mãe brasileira fala.',
    impostorText: 'Algo que um vilão de novela fala.',
  },
  {
    id: 14,
    category: 'Ave Impostora',
    majorityText: 'Algo que você faz quando está com tédio.',
    impostorText: 'Algo que você faz quando está atrasado.',
  },
  {
    id: 15,
    category: 'Ave Impostora',
    majorityText: 'Um cheiro delicioso que dá fome na hora.',
    impostorText: 'Um cheiro forte de produto de limpeza.',
  },
  {
    id: 16,
    category: 'Ave Impostora',
    majorityText: 'Um item que sempre some dentro de casa.',
    impostorText: 'Um item muito caro que todo mundo sonha ter.',
  },
  {
    id: 17,
    category: 'Ave Impostora',
    majorityText: 'Uma coisa que você faz antes de dormir.',
    impostorText: 'Uma coisa que você faz assim que entra no avião.',
  },
  {
    id: 18,
    category: 'Ave Impostora',
    majorityText: 'Um sabor clássico de sorvete.',
    impostorText: 'Um sabor terrível para pasta de dente.',
  },
  {
    id: 19,
    category: 'Ave Impostora',
    majorityText: 'Algo que deixa uma festa de aniversário inesquecível.',
    impostorText: 'Algo que arruína um casamento na hora.',
  },
  {
    id: 20,
    category: 'Ave Impostora',
    majorityText: 'Um superpoder incrível de ter na vida real.',
    impostorText: 'Um talento completamente inútil.',
  },
  {
    id: 21,
    category: 'Ave Impostora',
    majorityText: 'Algo que você encontra na mochila de um estudante.',
    impostorText: 'Algo que você encontra no porta-malas de um carro.',
  },
  {
    id: 22,
    category: 'Ave Impostora',
    majorityText: 'Uma profissão que exige muita coragem.',
    impostorText: 'Uma profissão que você inventaria quando criança.',
  },
  {
    id: 23,
    category: 'Ave Impostora',
    majorityText: 'Algo que você compra no mercado sem precisar.',
    impostorText: 'Algo que você pega emprestado e nunca devolve.',
  },
  {
    id: 24,
    category: 'Ave Impostora',
    majorityText: 'Um motivo bobo para rir numa hora séria.',
    impostorText: 'Um motivo para chorar de raiva no trânsito.',
  },
  {
    id: 25,
    category: 'Ave Impostora',
    majorityText: 'Algo que todo brasileiro ama reclamar.',
    impostorText: 'Algo que todo brasileiro ama comemorar.',
  },
  {
    id: 26,
    category: 'Ave Impostora',
    majorityText: 'Uma roupa confortável para ficar em casa.',
    impostorText: 'Uma roupa totalmente proibida numa entrevista de emprego.',
  },
  {
    id: 27,
    category: 'Ave Impostora',
    majorityText: 'Um ingrediente obrigatório de pizza.',
    impostorText: 'Um ingrediente que vira crime colocar na pizza.',
  },
  {
    id: 28,
    category: 'Ave Impostora',
    majorityText: 'Algo que você faz quando acaba a energia elétrica.',
    impostorText: 'Algo que você faz quando cai a internet no meio do jogo.',
  },
];

/**
 * Calcula quantos cliques a sala precisa para espantar a Gaivota Ladrã.
 */
export function getSeagullClicksNeeded(playerCount: number): number {
  if (playerCount <= 1) return 2;
  return Math.max(2, Math.ceil(playerCount * 0.6));
}

export interface PrankFinalStretchContext {
  mode: 'POOL' | 'ROUNDS';
  birdsPool: number;
  currentRound: number;
  totalRounds: number;
}

/**
 * Verifica se o jogador atual é elegível para usar o Susto do Último Lugar
 * ("Virar a Carta do Líder" — 1x por partida, apenas na reta final:
 * faltando no máximo 10 pássaros no Ninho no modo POOL, ou últimas 2 rodadas no modo ROUNDS).
 */
export function canUseLastPlacePrank(
  players: Player[],
  currentPlayerId: string,
  alreadyUsed: boolean,
  finalStretch?: PrankFinalStretchContext
): { eligible: boolean; leader: Player | null } {
  if (alreadyUsed || players.length < 3) {
    return { eligible: false, leader: null };
  }
  if (finalStretch) {
    const isFinalStretch =
      finalStretch.mode === 'POOL'
        ? finalStretch.birdsPool <= PRANK_FINAL_STRETCH_MAX_POOL
        : finalStretch.totalRounds - finalStretch.currentRound <=
          PRANK_FINAL_STRETCH_MAX_ROUNDS_LEFT;
    if (!isFinalStretch) {
      return { eligible: false, leader: null };
    }
  }
  const me = players.find((p) => p.id === currentPlayerId);
  if (!me) return { eligible: false, leader: null };

  const minBirds = Math.min(...players.map((p) => p.birds_count));
  const maxBirds = Math.max(...players.map((p) => p.birds_count));
  const leaders = players.filter((p) => p.birds_count === minBirds);
  const lasts = players.filter((p) => p.birds_count === maxBirds);

  // Precisa estar em último com pelo menos +2 pássaros atrás do líder
  if (me.birds_count !== maxBirds || maxBirds - minBirds < 2) {
    return { eligible: false, leader: null };
  }
  // Se empatado em último com todos (impossível com diff >= 2) ou sem líder claro
  if (leaders.length === 0 || lasts.length === players.length) {
    return { eligible: false, leader: null };
  }

  // Escolhe o primeiro líder (por ordem de entrada) que não seja o próprio jogador
  const targetLeader = leaders.find((p) => p.id !== currentPlayerId) ?? null;
  return { eligible: Boolean(targetLeader), leader: targetLeader };
}

/**
 * Calcula os Acessórios da Vergonha para a próxima rodada com base nos
 * acontecimentos da rodada atual (timeout, Aposto Tudo falho ou tombo no poleiro).
 */
export function computeNextRoundShameAccessories(
  answers: Answer[],
  players: Player[],
  tumbledPlayerIds: string[] = []
): Record<string, ShameAccessory> {
  const result: Record<string, ShameAccessory> = {};
  const answeredMap = new Map(answers.map((a) => [a.player_id, a]));
  const tumbledSet = new Set(tumbledPlayerIds);
  const hasAnyAnswers = answers.length > 0;

  for (const player of players) {
    // Prioridade: 1) Caiu do poleiro -> dizzy_stars, 2) Errou Aposto Tudo -> clown_nose, 3) Timeout -> sleep_cap
    if (tumbledSet.has(player.id)) {
      result[player.id] = 'dizzy_stars';
      continue;
    }

    const ans = answeredMap.get(player.id);
    if (isLateJoinAnswer(ans)) {
      continue;
    }

    if (!isValidAnswer(ans)) {
      // Aplica touca de dormir para timeouts explícitos ou jogadores ausentes quando houve atividade na rodada
      if (ans !== undefined || hasAnyAnswers) {
        result[player.id] = 'sleep_cap';
      }
      continue;
    }

    if (ans.is_all_in && ans.birds_received > 0) {
      result[player.id] = 'clown_nose';
    }
  }

  return result;
}

/**
 * Decide se a rodada normal sorteada ativa a rodada especial "Bando Disfarçado"
 * (sem exigir alteração no CHECK constraint de rounds.modifier no Supabase).
 */
export function shouldTriggerDisguisedRound(
  specialRoundsEnabled: boolean,
  roundNumber: number,
  currentModifier: RoundModifier,
  rng: () => number = Math.random
): boolean {
  if (!specialRoundsEnabled) return false;
  if (currentModifier !== 'normal') return false;
  if (roundNumber < 2) return false;
  return rng() < 0.22;
}

/**
 * Gera apelidos anônimos determinísticos ("Ave Suspeita #1..#N") embaralhados
 * por rodada para a rodada especial "Bando Disfarçado".
 */
export function buildDisguisedAliasMap(
  players: Player[],
  roundNumber: number
): Record<string, string> {
  const sorted = [...players].sort((a, b) => {
    const ha = simpleSeedHash(`${a.id}:${roundNumber}`);
    const hb = simpleSeedHash(`${b.id}:${roundNumber}`);
    return ha - hb || a.id.localeCompare(b.id);
  });

  const map: Record<string, string> = {};
  sorted.forEach((p, idx) => {
    map[p.id] = `Ave Suspeita #${idx + 1}`;
  });
  return map;
}

function simpleSeedHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Sorteia um par de perguntas do modo "Ave Impostora" percorrendo todos os pares
 * antes de repetir (com ciclo salvo em localStorage).
 */
export function drawNextImpostorPair(
  rng: () => number = Math.random
): ImpostorQuestionPair {
  let usedIds: number[] = [];
  try {
    const raw = localStorage.getItem(IMPOSTOR_USED_PAIRS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        usedIds = parsed.filter((n): n is number => typeof n === 'number');
      }
    }
  } catch {
    usedIds = [];
  }

  let available = IMPOSTOR_QUESTION_PAIRS.filter((p) => !usedIds.includes(p.id));
  if (available.length === 0) {
    usedIds = [];
    available = [...IMPOSTOR_QUESTION_PAIRS];
  }

  const chosen = available[Math.floor(rng() * available.length)] ?? IMPOSTOR_QUESTION_PAIRS[0];
  try {
    localStorage.setItem(IMPOSTOR_USED_PAIRS_KEY, JSON.stringify([...usedIds, chosen.id]));
  } catch {
    // ignore storage errors
  }

  return chosen;
}

/**
 * Escolhe aleatoriamente qual jogador será a Ave Impostora na rodada
 * (evitando repetir o mesmo impostor da rodada anterior quando possível).
 */
export function pickImpostorPlayer(
  players: Player[],
  previousImpostorId: string | null = null,
  rng: () => number = Math.random
): Player | null {
  if (players.length < 3) return null;
  const candidates =
    previousImpostorId && players.length > 3
      ? players.filter((p) => p.id !== previousImpostorId)
      : players;
  const pool = candidates.length > 0 ? candidates : players;
  return pool[Math.floor(rng() * pool.length)] ?? pool[0] ?? null;
}

/**
 * Verifica se há cantos suficientes na janela para disparar o Coro do Bando.
 */
export function shouldTriggerChoir(
  singerIdsInWindow: string[],
  totalPlayers: number
): boolean {
  const uniqueCount = new Set(singerIdsInWindow).size;
  if (totalPlayers <= 2) {
    return singerIdsInWindow.length >= 3 && uniqueCount >= Math.min(2, totalPlayers);
  }
  return uniqueCount >= 3;
}

/** Preferência persistida do modo opcional "Ave Impostora" (default: false) */
export function getSavedPreferredImpostorMode(): boolean {
  try {
    return localStorage.getItem(IMPOSTOR_PREF_KEY) === 'true';
  } catch {
    return false;
  }
}

export function getRoomImpostorModeEnabled(roomCode: string): boolean {
  try {
    const raw = localStorage.getItem(`${IMPOSTOR_ROOM_KEY_PREFIX}${roomCode.toUpperCase()}`);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // ignore
  }
  return getSavedPreferredImpostorMode();
}

export function setRoomImpostorModeEnabled(roomCode: string, enabled: boolean): void {
  try {
    localStorage.setItem(`${IMPOSTOR_ROOM_KEY_PREFIX}${roomCode.toUpperCase()}`, String(enabled));
    localStorage.setItem(IMPOSTOR_PREF_KEY, String(enabled));
  } catch {
    // ignore
  }
}

export const MAX_IMPOSTOR_ACCUSATION_LENGTH = 70;

export interface ImpostorVoteEntry {
  roundNumber: number;
  voterId: string;
  voterName: string;
  suspectId: string;
  accusation?: string;
}

export interface ImpostorOutcomeForScoring {
  impostorPlayerId: string;
  caught: boolean;
  votesCast: number;
}

export interface ImpostorAccusationItem {
  voterName: string;
  suspectName: string;
  text: string;
}

export interface ImpostorVerdictSummary {
  roundNumber: number;
  impostorPlayerId: string;
  impostorName: string;
  impostorQuestionText: string;
  majorityQuestionText: string;
  caught: boolean;
  escaped: boolean;
  totalVotes: number;
  votesBySuspectId: Record<string, number>;
  topSuspectIds: string[];
  topSuspectNames: string[];
  accusations: ImpostorAccusationItem[];
}

/**
 * Resolve o veredito da votação da Ave Impostora:
 * - Ignora votos inválidos (auto-voto, rodada diferente ou jogadores fora da sala).
 * - A Impostora só é pega (`caught = true`) se for a ÚNICA mais votada da sala.
 * - Se houver empate no topo ou outro jogador for mais votado (com >= 1 voto), ela escapa (`escaped = true`).
 * - Se ninguém votou (`totalVotes = 0`), não aplica bônus nem penalidade extra.
 */
export function resolveImpostorVerdict(
  impostorRound: {
    roundNumber: number;
    impostorPlayerId: string;
    impostorName: string;
    impostorQuestionText: string;
    majorityQuestionText: string;
  },
  votesByVoterId: Record<string, ImpostorVoteEntry>,
  players: Pick<Player, 'id' | 'name'>[]
): ImpostorVerdictSummary {
  const playerMap = new Map<string, Pick<Player, 'id' | 'name'>>();
  players.forEach((p) => playerMap.set(p.id, p));

  const votesBySuspectId: Record<string, number> = {};
  const accusations: ImpostorAccusationItem[] = [];
  let totalVotes = 0;

  Object.values(votesByVoterId).forEach((vote) => {
    if (!vote || vote.roundNumber !== impostorRound.roundNumber) return;
    if (vote.voterId === vote.suspectId) return;
    if (!playerMap.has(vote.voterId) || !playerMap.has(vote.suspectId)) return;

    totalVotes += 1;
    votesBySuspectId[vote.suspectId] = (votesBySuspectId[vote.suspectId] ?? 0) + 1;

    const cleanAccusation = vote.accusation?.trim();
    if (cleanAccusation) {
      const voterName = playerMap.get(vote.voterId)?.name ?? vote.voterName;
      const suspectName = playerMap.get(vote.suspectId)?.name ?? 'Suspeito';
      accusations.push({
        voterName,
        suspectName,
        text: cleanAccusation.slice(0, MAX_IMPOSTOR_ACCUSATION_LENGTH),
      });
    }
  });

  let maxVotes = 0;
  Object.values(votesBySuspectId).forEach((count) => {
    if (count > maxVotes) maxVotes = count;
  });

  const topSuspectIds =
    maxVotes > 0
      ? Object.entries(votesBySuspectId)
          .filter(([, count]) => count === maxVotes)
          .map(([id]) => id)
      : [];

  const topSuspectNames = topSuspectIds.map(
    (id) => playerMap.get(id)?.name ?? 'Jogador'
  );

  const caught =
    totalVotes > 0 &&
    topSuspectIds.length === 1 &&
    topSuspectIds[0] === impostorRound.impostorPlayerId;
  const escaped = totalVotes > 0 && !caught;

  return {
    roundNumber: impostorRound.roundNumber,
    impostorPlayerId: impostorRound.impostorPlayerId,
    impostorName:
      playerMap.get(impostorRound.impostorPlayerId)?.name ?? impostorRound.impostorName,
    impostorQuestionText: impostorRound.impostorQuestionText,
    majorityQuestionText: impostorRound.majorityQuestionText,
    caught,
    escaped,
    totalVotes,
    votesBySuspectId,
    topSuspectIds,
    topSuspectNames,
    accusations: accusations.slice(0, 6),
  };
}
