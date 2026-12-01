import { ALL_QUESTIONS, type QuestionItem } from './questions';
import { getActiveQuestionPacks, type QuestionPackId } from '../data/questions';

export const CUSTOM_QUESTIONS_STORAGE_KEY = 'segue_o_bando_custom_questions';
export const LAST_DECK_MODE_KEY = 'segue_o_bando_last_deck_mode';
const ROOM_DECK_PREFIX = 'segue_o_bando_room_deck_';
const CUSTOM_DECK_EVENT = 'segue-o-bando-custom-deck-change';

export type DeckMode = 'default' | 'custom' | 'mixed';

export interface CustomQuestion {
  id: string;
  text: string;
  category?: string;
}

export const DEFAULT_CUSTOM_CATEGORY = 'Meus Cards';
export const MAX_CUSTOM_QUESTION_LENGTH = 140;

function hasWindow(): boolean {
  return typeof window !== 'undefined';
}

function getStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * Gera um ID único com prefixo obrigatório `custom_` para nunca colidir
 * com os IDs numéricos 1..200 do baralho padrão.
 */
export function createCustomQuestionId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  return `custom_${rand}`;
}

/**
 * Converte um ID `custom_*` para um inteiro negativo determinístico (<= -1000),
 * compatível com `rounds.question_id int` e `rooms.used_question_ids int[]` no Postgres
 * sem jamais colidir com as perguntas padrão (1..200).
 */
export function customIdToNumericId(customId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < customId.length; i++) {
    hash ^= customId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const positiveRange = (hash >>> 0) % 1_900_000_000;
  return -(positiveRange + 1000);
}

export function sanitizeQuestionText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_CUSTOM_QUESTION_LENGTH);
}

export function normalizeForDedup(raw: string): string {
  return sanitizeQuestionText(raw).toLowerCase();
}

export function getCustomQuestions(): CustomQuestion[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(CUSTOM_QUESTIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CustomQuestion =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.text === 'string' &&
          sanitizeQuestionText(item.text).length > 0
      )
      .map((item) => ({
        id: item.id.startsWith('custom_') ? item.id : `custom_${item.id}`,
        text: sanitizeQuestionText(item.text),
        category:
          typeof item.category === 'string' && item.category.trim().length > 0
            ? item.category.trim().slice(0, 28)
            : DEFAULT_CUSTOM_CATEGORY,
      }));
  } catch {
    return [];
  }
}

export function saveCustomQuestions(list: CustomQuestion[]): CustomQuestion[] {
  const cleaned = list
    .map((item) => ({
      id: item.id.startsWith('custom_') ? item.id : createCustomQuestionId(),
      text: sanitizeQuestionText(item.text),
      category:
        typeof item.category === 'string' && item.category.trim().length > 0
          ? item.category.trim().slice(0, 28)
          : DEFAULT_CUSTOM_CATEGORY,
    }))
    .filter((item) => item.text.length > 0);

  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(CUSTOM_QUESTIONS_STORAGE_KEY, JSON.stringify(cleaned));
    } catch {
      // ignore quota errors
    }
  }
  if (hasWindow()) {
    window.dispatchEvent(new Event(CUSTOM_DECK_EVENT));
  }
  return cleaned;
}

export function subscribeCustomQuestions(listener: () => void): () => void {
  if (!hasWindow()) return () => {};
  const onCustom = () => listener();
  const onStorage = (e: StorageEvent) => {
    if (e.key === CUSTOM_QUESTIONS_STORAGE_KEY) listener();
  };
  window.addEventListener(CUSTOM_DECK_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CUSTOM_DECK_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

/**
 * Funções puras de manipulação de lista (fáceis de testar unitariamente)
 */
export function appendSingleQuestion(
  existing: CustomQuestion[],
  rawText: string,
  category?: string
): { list: CustomQuestion[]; added: CustomQuestion | null } {
  const text = sanitizeQuestionText(rawText);
  if (!text) return { list: existing, added: null };

  const key = normalizeForDedup(text);
  if (existing.some((q) => normalizeForDedup(q.text) === key)) {
    return { list: existing, added: null };
  }

  const created: CustomQuestion = {
    id: createCustomQuestionId(),
    text,
    category: category?.trim() ? category.trim().slice(0, 28) : DEFAULT_CUSTOM_CATEGORY,
  };
  return { list: [created, ...existing], added: created };
}

export function appendBulkQuestions(
  existing: CustomQuestion[],
  multilineText: string,
  category?: string
): { list: CustomQuestion[]; addedCount: number } {
  const seen = new Set(existing.map((q) => normalizeForDedup(q.text)));
  const cleanCategory = category?.trim()
    ? category.trim().slice(0, 28)
    : DEFAULT_CUSTOM_CATEGORY;

  const lines = multilineText.split(/\r?\n/);
  const additions: CustomQuestion[] = [];

  for (const line of lines) {
    // Remove marcadores simples de lista caso o usuário cole de notas/WhatsApp
    const stripped = line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '');
    const text = sanitizeQuestionText(stripped);
    if (!text) continue;
    const key = normalizeForDedup(text);
    if (seen.has(key)) continue;
    seen.add(key);
    additions.push({
      id: createCustomQuestionId(),
      text,
      category: cleanCategory,
    });
  }

  if (additions.length === 0) {
    return { list: existing, addedCount: 0 };
  }

  return {
    list: [...additions, ...existing],
    addedCount: additions.length,
  };
}

export function addCustomQuestion(
  rawText: string,
  category?: string
): { list: CustomQuestion[]; added: CustomQuestion | null } {
  const current = getCustomQuestions();
  const res = appendSingleQuestion(current, rawText, category);
  if (res.added) {
    return { list: saveCustomQuestions(res.list), added: res.added };
  }
  return res;
}

export function addBulkCustomQuestions(
  multilineText: string,
  category?: string
): { list: CustomQuestion[]; addedCount: number } {
  const current = getCustomQuestions();
  const res = appendBulkQuestions(current, multilineText, category);
  if (res.addedCount > 0) {
    return { list: saveCustomQuestions(res.list), addedCount: res.addedCount };
  }
  return res;
}

export function updateCustomQuestion(
  id: string,
  rawText: string,
  category?: string
): CustomQuestion[] {
  const text = sanitizeQuestionText(rawText);
  const current = getCustomQuestions();
  if (!text) return current;
  const next = current.map((q) =>
    q.id === id
      ? {
          ...q,
          text,
          category:
            category !== undefined
              ? category.trim().slice(0, 28) || DEFAULT_CUSTOM_CATEGORY
              : q.category,
        }
      : q
  );
  return saveCustomQuestions(next);
}

export function removeCustomQuestion(id: string): CustomQuestion[] {
  const current = getCustomQuestions();
  return saveCustomQuestions(current.filter((q) => q.id !== id));
}

export function exportCustomQuestionsJson(list?: CustomQuestion[]): string {
  const items = list ?? getCustomQuestions();
  return JSON.stringify(items, null, 2);
}

export function parseImportedCustomQuestions(
  rawJson: string,
  existing: CustomQuestion[]
): { list: CustomQuestion[]; importedCount: number } {
  const parsed = JSON.parse(rawJson);
  if (!Array.isArray(parsed)) {
    throw new Error('O arquivo JSON precisa conter uma lista de perguntas.');
  }

  const seen = new Set(existing.map((q) => normalizeForDedup(q.text)));
  const additions: CustomQuestion[] = [];

  for (const raw of parsed) {
    const rawText =
      typeof raw === 'string'
        ? raw
        : typeof raw?.text === 'string'
        ? raw.text
        : typeof raw?.texto === 'string'
        ? raw.texto
        : '';
    const text = sanitizeQuestionText(rawText);
    if (!text) continue;
    const key = normalizeForDedup(text);
    if (seen.has(key)) continue;
    seen.add(key);

    const rawCat =
      typeof raw?.category === 'string'
        ? raw.category
        : typeof raw?.categoria === 'string'
        ? raw.categoria
        : DEFAULT_CUSTOM_CATEGORY;
    const rawId = typeof raw?.id === 'string' && raw.id.startsWith('custom_')
      ? raw.id
      : createCustomQuestionId();

    additions.push({
      id: rawId,
      text,
      category: rawCat.trim().slice(0, 28) || DEFAULT_CUSTOM_CATEGORY,
    });
  }

  return {
    list: [...additions, ...existing],
    importedCount: additions.length,
  };
}

export function importCustomQuestionsJson(
  rawJson: string
): { list: CustomQuestion[]; importedCount: number } {
  const current = getCustomQuestions();
  const res = parseImportedCustomQuestions(rawJson, current);
  if (res.importedCount > 0) {
    return { list: saveCustomQuestions(res.list), importedCount: res.importedCount };
  }
  return res;
}

function normalizeDeckMode(raw: string | null): DeckMode {
  if (raw === 'custom' || raw === 'mixed' || raw === 'default') return raw;
  return 'default';
}

export function getSavedPreferredDeckMode(): DeckMode {
  const storage = getStorage();
  if (!storage) return 'default';
  try {
    return normalizeDeckMode(storage.getItem(LAST_DECK_MODE_KEY));
  } catch {
    return 'default';
  }
}

export function setSavedPreferredDeckMode(mode: DeckMode): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(LAST_DECK_MODE_KEY, mode);
  } catch {
    // ignore
  }
}

export function getRoomDeckMode(roomCode: string): DeckMode {
  const storage = getStorage();
  if (!storage || !roomCode) return 'default';
  try {
    const key = `${ROOM_DECK_PREFIX}${roomCode.trim().toUpperCase()}`;
    return normalizeDeckMode(storage.getItem(key));
  } catch {
    return 'default';
  }
}

export function setRoomDeckMode(roomCode: string, mode: DeckMode): void {
  const storage = getStorage();
  if (!storage || !roomCode) return;
  try {
    const key = `${ROOM_DECK_PREFIX}${roomCode.trim().toUpperCase()}`;
    storage.setItem(key, mode);
    setSavedPreferredDeckMode(mode);
  } catch {
    // ignore
  }
}

export interface PickQuestionForDeckParams {
  mode: DeckMode;
  usedIds?: number[];
  customQuestions?: CustomQuestion[];
  standardQuestions?: QuestionItem[];
  /** Pacotes temáticos ativos para filtrar as perguntas padrão */
  activePacks?: QuestionPackId[];
  /** Número da próxima rodada (1-based). Usado no modo 'mixed' para priorizar cards pessoais no início. */
  roundNumber?: number;
  rng?: () => number;
}

export interface PickedDeckQuestion {
  question: QuestionItem;
  source: 'default' | 'custom';
  customId?: string;
  nextUsedIds: number[];
}

function customToQuestionItem(q: CustomQuestion): QuestionItem {
  return {
    id: customIdToNumericId(q.id),
    categoria: q.category?.trim() || DEFAULT_CUSTOM_CATEGORY,
    texto: q.text,
  };
}

/**
 * Sorteia a próxima pergunta respeitando o modo de baralho (Padrão, Meus Cards ou Misturado)
 * sem repetir perguntas presentes em `usedIds` e com fallback silencioso para o padrão
 * caso o Host atual não tenha cards pessoais salvos.
 */
export function pickQuestionForDeck({
  mode,
  usedIds = [],
  customQuestions,
  standardQuestions = ALL_QUESTIONS,
  activePacks,
  roundNumber = 1,
  rng = Math.random,
}: PickQuestionForDeckParams): PickedDeckQuestion {
  const customs = customQuestions ?? getCustomQuestions();
  const usedSet = new Set(usedIds);

  // Filtra perguntas padrão pelos pacotes temáticos ativos (se aplicável)
  const packs = activePacks ?? getActiveQuestionPacks();
  const packSet = packs.length > 0 ? new Set(packs) : null;
  const filteredStandard =
    packSet && standardQuestions.some((q) => q.category !== undefined)
      ? standardQuestions.filter((q) => !q.category || packSet.has(q.category))
      : standardQuestions;
  const effectiveStandard =
    filteredStandard.length > 0 ? filteredStandard : standardQuestions;

  const pickFrom = <T,>(items: T[]): T => {
    const idx = Math.min(items.length - 1, Math.floor(rng() * items.length));
    return items[idx];
  };

  // Fallback silencioso para o baralho padrão se não houver cards pessoais na máquina do Host
  const effectiveMode: DeckMode =
    mode === 'default' || customs.length === 0 ? 'default' : mode;

  if (effectiveMode === 'default') {
    const available = effectiveStandard.filter((q) => !usedSet.has(q.id));
    const shouldReset = available.length === 0;
    const pool = shouldReset ? effectiveStandard : available;
    const baseUsed = shouldReset ? usedIds.filter((id) => id < 0) : usedIds;
    const picked = pickFrom(pool);
    return {
      question: picked,
      source: 'default',
      nextUsedIds: [...baseUsed, picked.id],
    };
  }

  if (effectiveMode === 'custom') {
    const mapped = customs.map((c) => ({ raw: c, item: customToQuestionItem(c) }));
    const available = mapped.filter((m) => !usedSet.has(m.item.id));
    const shouldReset = available.length === 0;
    const pool = shouldReset ? mapped : available;
    const baseUsed = shouldReset ? usedIds.filter((id) => id > 0) : usedIds;
    const picked = pickFrom(pool);
    return {
      question: picked.item,
      source: 'custom',
      customId: picked.raw.id,
      nextUsedIds: [...baseUsed, picked.item.id],
    };
  }

  // Modo 'mixed': junta os padrão ativos + cards pessoais, priorizando os pessoais nas primeiras rodadas
  const mappedCustoms = customs.map((c) => ({ raw: c, item: customToQuestionItem(c) }));
  const availableCustoms = mappedCustoms.filter((m) => !usedSet.has(m.item.id));
  const availableStandard = effectiveStandard.filter((q) => !usedSet.has(q.id));

  // Se acabaram todas as perguntas dos dois baralhos, reinicia o ciclo inteiro
  if (availableCustoms.length === 0 && availableStandard.length === 0) {
    const picked = pickFrom(mappedCustoms);
    return {
      question: picked.item,
      source: 'custom',
      customId: picked.raw.id,
      nextUsedIds: [picked.item.id],
    };
  }

  // Prioriza cards pessoais nas primeiras rodadas (rodada 1-2 sempre que houver,
  // rodadas 3-5 com 70% de chance, depois 45% enquanto restarem cards pessoais)
  if (availableCustoms.length > 0) {
    const preferCustom =
      availableStandard.length === 0 ||
      roundNumber <= 2 ||
      (roundNumber <= 5 && rng() < 0.7) ||
      rng() < 0.45;

    if (preferCustom) {
      const picked = pickFrom(availableCustoms);
      return {
        question: picked.item,
        source: 'custom',
        customId: picked.raw.id,
        nextUsedIds: [...usedIds, picked.item.id],
      };
    }
  }

  const pickedStd = pickFrom(availableStandard);
  return {
    question: pickedStd,
    source: 'default',
    nextUsedIds: [...usedIds, pickedStd.id],
  };
}
