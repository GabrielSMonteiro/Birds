import { BIRD_LIST, type BirdId } from '../components/birds/BirdAvatar';

const PLAYER_TOKEN_KEY = 'segue_o_bando_token';
const LAST_NICKNAME_KEY = 'segue_o_bando_nickname';
const LAST_BIRD_KEY = 'segue_o_bando_bird';

// Sem caracteres ambíguos: sem 0, O, 1, I
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Lê o player_token salvo no localStorage sem criar um novo (útil em modos read-only como Telão).
 */
export function getSavedPlayerToken(): string | null {
  try {
    const existing = localStorage.getItem(PLAYER_TOKEN_KEY);
    return existing && existing.trim().length > 0 ? existing : null;
  } catch {
    return null;
  }
}

/**
 * Gera (ou recupera) um UUID persistente no localStorage para reconexão após F5.
 */
export function getOrCreatePlayerToken(): string {
  try {
    const existing = localStorage.getItem(PLAYER_TOKEN_KEY);
    if (existing && existing.trim().length > 0) {
      return existing;
    }

    const token =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;

    localStorage.setItem(PLAYER_TOKEN_KEY, token);
    return token;
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;
  }
}

/**
 * Gera um código de 4 caracteres em maiúsculo sem letras/números ambíguos (0, O, 1, I).
 */
export function generateRoomCode(length = 4): string {
  let code = '';
  const alphabetLen = ROOM_CODE_ALPHABET.length;

  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i++) {
      code += ROOM_CODE_ALPHABET[bytes[i] % alphabetLen];
    }
    return code;
  }

  for (let i = 0; i < length; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * alphabetLen)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
}

export function getSavedNickname(): string {
  try {
    return localStorage.getItem(LAST_NICKNAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePlayerNickname(nickname: string): void {
  try {
    localStorage.setItem(LAST_NICKNAME_KEY, nickname.trim());
  } catch {
    // ignore storage errors
  }
}

const validBirdIds = new Set<string>(BIRD_LIST.map((b) => b.id));

export function getSavedBird(): BirdId {
  try {
    const saved = localStorage.getItem(LAST_BIRD_KEY);
    if (saved && validBirdIds.has(saved)) {
      return saved as BirdId;
    }
  } catch {
    // ignore storage errors
  }
  return 'tucano';
}

export function savePlayerBird(birdId: BirdId): void {
  try {
    localStorage.setItem(LAST_BIRD_KEY, birdId);
  } catch {
    // ignore storage errors
  }
}
