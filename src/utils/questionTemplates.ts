import type { Player } from '../types/game';

export const PLAYER_PLACEHOLDER = '@';
// Suporta `@` isolado (ex.: "Qual comida @ ama?") e mantém compatibilidade com `{JOGADOR}`
const PLACEHOLDER_REGEX = /\{jogador\}|(?<![\w@])@(?![\w@])/gi;
const LAST_PICKED_PREFIX = 'segue_o_bando_last_placeholder_';

export function hasPlayerPlaceholder(text: string): boolean {
  return /\{jogador\}|(?<![\w@])@(?![\w@])/i.test(text);
}

export function getLastPickedPlaceholderPlayerId(roomId: string): string | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    return sessionStorage.getItem(`${LAST_PICKED_PREFIX}${roomId}`);
  } catch {
    return null;
  }
}

export function saveLastPickedPlaceholderPlayerId(
  roomId: string,
  playerId: string | null
): void {
  if (!playerId) return;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(`${LAST_PICKED_PREFIX}${roomId}`, playerId);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Substitui ocorrências de `@` isolado (ou `{JOGADOR}`) pelo nome de um jogador
 * aleatório da sala, evitando repetir o último jogador sorteado quando há 2+ pessoas.
 */
export function resolveQuestionPlaceholders(
  rawText: string,
  players: Pick<Player, 'id' | 'name'>[],
  options?: {
    lastPickedId?: string | null;
    rng?: () => number;
  }
): { text: string; pickedPlayerId: string | null } {
  if (!hasPlayerPlaceholder(rawText)) {
    return { text: rawText, pickedPlayerId: null };
  }

  const validPlayers = players.filter((p) => p.name && p.name.trim().length > 0);
  if (validPlayers.length === 0) {
    return {
      text: rawText.replace(PLACEHOLDER_REGEX, 'alguém da mesa'),
      pickedPlayerId: null,
    };
  }

  const rng = options?.rng ?? Math.random;
  const usedInThisText = new Set<string>();
  let firstPickedId: string | null = null;

  const pickCandidate = (): Pick<Player, 'id' | 'name'> => {
    // 1) Tenta evitar quem já apareceu nesta mesma frase E o último da rodada anterior
    let pool = validPlayers.filter(
      (p) => !usedInThisText.has(p.id) && p.id !== options?.lastPickedId
    );
    // 2) Se zerou, evita ao menos repetir na mesma frase
    if (pool.length === 0) {
      pool = validPlayers.filter((p) => !usedInThisText.has(p.id));
    }
    // 3) Se ainda zerou (ex.: 1 jogador só), usa todos
    if (pool.length === 0) {
      pool = validPlayers;
    }

    const idx = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
    const chosen = pool[idx];
    usedInThisText.add(chosen.id);
    if (!firstPickedId) firstPickedId = chosen.id;
    return chosen;
  };

  const resolved = rawText.replace(PLACEHOLDER_REGEX, () => pickCandidate().name.trim());
  return {
    text: resolved,
    pickedPlayerId: firstPickedId,
  };
}
