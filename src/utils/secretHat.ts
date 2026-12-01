export interface SecretHatQuestion {
  id: string;
  text: string;
  authorId: string;
  authorName: string;
}

export const MAX_SECRET_QUESTIONS_PER_PLAYER = 2;
export const MAX_SECRET_QUESTION_LENGTH = 120;

const SECRET_HAT_PREFIX = 'segue_o_bando_secret_hat_';

function getSession(): Storage | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    return sessionStorage;
  } catch {
    return null;
  }
}

function keyForRoom(roomCode: string): string {
  return `${SECRET_HAT_PREFIX}${roomCode.trim().toUpperCase()}`;
}

export function getSecretHatQueue(roomCode: string): SecretHatQuestion[] {
  const storage = getSession();
  if (!storage || !roomCode) return [];
  try {
    const raw = storage.getItem(keyForRoom(roomCode));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (q): q is SecretHatQuestion =>
        Boolean(q) &&
        typeof q.id === 'string' &&
        typeof q.text === 'string' &&
        typeof q.authorId === 'string' &&
        typeof q.authorName === 'string' &&
        q.text.trim().length > 0
    );
  } catch {
    return [];
  }
}

export function saveSecretHatQueue(
  roomCode: string,
  queue: SecretHatQuestion[]
): SecretHatQuestion[] {
  const storage = getSession();
  if (storage && roomCode) {
    try {
      storage.setItem(keyForRoom(roomCode), JSON.stringify(queue));
    } catch {
      // ignore storage errors
    }
  }
  return queue;
}

export function pushSecretHatQuestion(
  roomCode: string,
  incoming: SecretHatQuestion
): { queue: SecretHatQuestion[]; added: boolean } {
  const current = getSecretHatQueue(roomCode);
  const text = incoming.text.replace(/\s+/g, ' ').trim().slice(0, MAX_SECRET_QUESTION_LENGTH);
  if (!text) return { queue: current, added: false };

  if (current.some((q) => q.id === incoming.id)) {
    return { queue: current, added: false };
  }

  const authorCount = current.filter((q) => q.authorId === incoming.authorId).length;
  if (authorCount >= MAX_SECRET_QUESTIONS_PER_PLAYER) {
    return { queue: current, added: false };
  }

  const next: SecretHatQuestion[] = [
    ...current,
    {
      id: incoming.id,
      text,
      authorId: incoming.authorId,
      authorName: incoming.authorName.trim().slice(0, 20) || 'Anônimo',
    },
  ];
  return { queue: saveSecretHatQueue(roomCode, next), added: true };
}

export function popNextSecretHatQuestion(roomCode: string): SecretHatQuestion | null {
  const current = getSecretHatQueue(roomCode);
  if (current.length === 0) return null;
  const [first, ...rest] = current;
  saveSecretHatQueue(roomCode, rest);
  return first;
}

export function clearSecretHatQueue(roomCode: string): void {
  saveSecretHatQueue(roomCode, []);
}
