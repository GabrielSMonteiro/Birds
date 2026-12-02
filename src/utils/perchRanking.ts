import type { BirdId } from '../components/birds/BirdAvatar';
import type { Player } from '../types/game';

export type PerchKind = 'branch' | 'ice' | 'lilypad' | 'fence' | 'flower' | 'ledge';

export interface PerchStyleMeta {
  kind: PerchKind;
  label: string;
  fallPhrase: string;
}

export const PERCH_COOLDOWN_ROUNDS = 3;
export const PERCH_SHAKE_WINDOW_MS = 3200;
export const PERCH_REQUIRED_RATIO = 0.8;

const ROOM_PERCH_PREFIX = 'segue_o_bando_perch_shake_';
const LAST_PERCH_PREF_KEY = 'segue_o_bando_last_perch_shake';

const BIRD_PERCH_MAP: Record<BirdId, PerchStyleMeta> = {
  tucano: { kind: 'branch', label: 'Galho', fallPhrase: 'caiu do galho' },
  arara: { kind: 'branch', label: 'Galho', fallPhrase: 'caiu do galho' },
  'bem-te-vi': { kind: 'branch', label: 'Galho', fallPhrase: 'caiu do galho' },
  papagaio: { kind: 'branch', label: 'Galho', fallPhrase: 'caiu do galho' },
  'pica-pau': { kind: 'branch', label: 'Tronco', fallPhrase: 'escorregou do tronco' },
  pardal: { kind: 'branch', label: 'Galho', fallPhrase: 'caiu do galho' },
  calopsita: { kind: 'branch', label: 'Poleiro', fallPhrase: 'caiu do poleiro' },
  coruja: { kind: 'branch', label: 'Galho', fallPhrase: 'despencou do galho' },
  pinguim: { kind: 'ice', label: 'Cubo de gelo', fallPhrase: 'escorregou do gelo' },
  patinho: { kind: 'lilypad', label: 'Vitória-régia', fallPhrase: 'tombou na lagoa' },
  flamingo: { kind: 'lilypad', label: 'Vitória-régia', fallPhrase: 'perdeu o equilíbrio' },
  galo: { kind: 'fence', label: 'Cerca', fallPhrase: 'caiu da cerca' },
  'beija-flor': { kind: 'flower', label: 'Flor', fallPhrase: 'capotou da flor' },
  pavao: { kind: 'flower', label: 'Ramo florido', fallPhrase: 'escorregou das flores' },
  pombo: { kind: 'ledge', label: 'Beiral', fallPhrase: 'caiu do beiral' },
  corvo: { kind: 'ledge', label: 'Pedra', fallPhrase: 'caiu da pedra' },
};

export function getPerchStyleForBird(birdId: BirdId): PerchStyleMeta {
  return BIRD_PERCH_MAP[birdId] ?? { kind: 'branch', label: 'Galho', fallPhrase: 'caiu do galho' };
}

/**
 * Ordena os jogadores do 1º (menos pássaros) ao último (mais pássaros).
 */
export function sortPlayersForPerchRanking(players: Player[]): Player[] {
  return [...players].sort((a, b) => {
    if (a.birds_count !== b.birds_count) {
      return a.birds_count - b.birds_count;
    }
    return new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime();
  });
}

/**
 * Retorna o jogador imediatamente abaixo no ranking (ou null se o alvo já for o último).
 */
export function getPerchTargetBelow(rankedPlayers: Player[], targetId: string): Player | null {
  const idx = rankedPlayers.findIndex((p) => p.id === targetId);
  if (idx < 0 || idx >= rankedPlayers.length - 1) return null;
  return rankedPlayers[idx + 1];
}

/**
 * Quantidade mínima de OUTROS jogadores (excluindo o alvo) necessária para atingir 80%.
 * Requer pelo menos 3 jogadores na sala para evitar que 1 pessoa derrube sozinha.
 */
export function computeRequiredShakers(totalPlayers: number): number | null {
  if (totalPlayers < 3) return null;
  const others = totalPlayers - 1;
  return Math.max(2, Math.ceil(others * PERCH_REQUIRED_RATIO));
}

/**
 * Quantidade de rodadas restantes de cooldown após a última queda (0 = liberado).
 */
export function getPerchCooldownRemaining(
  currentRoundNumber: number,
  lastTumbleRound: number | null
): number {
  if (lastTumbleRound === null) return 0;
  const elapsed = currentRoundNumber - lastTumbleRound;
  if (elapsed >= PERCH_COOLDOWN_ROUNDS) return 0;
  return Math.max(0, PERCH_COOLDOWN_ROUNDS - Math.max(0, elapsed));
}

/**
 * Verifica se um poleiro específico pode gerar queda nesta rodada.
 */
export function canTriggerPerchTumble(params: {
  enabled: boolean;
  totalPlayers: number;
  currentRoundNumber: number;
  lastTumbleRound: number | null;
  targetIndex: number;
}): boolean {
  const { enabled, totalPlayers, currentRoundNumber, lastTumbleRound, targetIndex } = params;
  if (!enabled) return false;
  if (computeRequiredShakers(totalPlayers) === null) return false;
  if (targetIndex < 0 || targetIndex >= totalPlayers - 1) return false;
  if (getPerchCooldownRemaining(currentRoundNumber, lastTumbleRound) > 0) return false;
  return true;
}

/**
 * Energia mínima de sacudidas recentes para testar a queda ("sacudir bastante").
 */
export function getRequiredShakeEnergy(requiredShakers: number): number {
  return Math.max(4, requiredShakers * 2);
}

/**
 * Calcula a chance de queda (0..1) quando >= 80% dos outros sacudiram o suficiente.
 * Cliques do próprio alvo ("Segurar!") reduzem a chance de cair.
 */
export function computeFallChance(params: {
  shakeEnergy: number;
  requiredShakers: number;
  braceCount: number;
}): number {
  const minEnergy = getRequiredShakeEnergy(params.requiredShakers);
  if (params.shakeEnergy < minEnergy) return 0;

  const extraEnergy = Math.max(0, params.shakeEnergy - minEnergy);
  const baseChance = Math.min(0.78, 0.56 + extraEnergy * 0.045);
  const braceReduction = Math.max(0, params.braceCount) * 0.14;
  return Math.max(0.16, Math.min(0.82, Number((baseChance - braceReduction).toFixed(3))));
}

function getStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function getSavedPreferredPerchShake(): boolean {
  const storage = getStorage();
  if (!storage) return true;
  try {
    const raw = storage.getItem(LAST_PERCH_PREF_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function getRoomPerchShakeEnabled(roomCode: string): boolean {
  const storage = getStorage();
  if (!storage || !roomCode) return getSavedPreferredPerchShake();
  try {
    const raw = storage.getItem(`${ROOM_PERCH_PREFIX}${roomCode.trim().toUpperCase()}`);
    if (raw === null) return getSavedPreferredPerchShake();
    return raw !== '0' && raw !== 'false';
  } catch {
    return true;
  }
}

export function setRoomPerchShakeEnabled(roomCode: string, enabled: boolean): void {
  const storage = getStorage();
  if (!storage || !roomCode) return;
  try {
    const val = enabled ? '1' : '0';
    storage.setItem(`${ROOM_PERCH_PREFIX}${roomCode.trim().toUpperCase()}`, val);
    storage.setItem(LAST_PERCH_PREF_KEY, val);
  } catch {
    // ignore
  }
}
