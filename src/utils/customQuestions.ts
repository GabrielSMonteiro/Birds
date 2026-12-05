import { ALL_QUESTIONS, type QuestionItem } from './questions';
import { getActiveQuestionPacks, type QuestionPackId } from '../data/questions';

export const CUSTOM_QUESTIONS_STORAGE_KEY = 'segue_o_bando_custom_questions';
export const LAST_DECK_MODE_KEY = 'segue_o_bando_last_deck_mode';
export const SEEN_QUESTIONS_KEY = 'segue_o_bando_seen_questions_v1';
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

export const MAX_IMPORT_JSON_BYTES = 512 * 1024;
export const MAX_IMPORT_JSON_ITEMS = 500;

export function parseImportedCustomQuestions(
  rawJson: string,
  existing: CustomQuestion[]
): { list: CustomQuestion[]; importedCount: number } {
  if (rawJson.length > MAX_IMPORT_JSON_BYTES) {
    throw new Error('O arquivo JSON excede o limite de 500 KB.');
  }
  const parsed = JSON.parse(rawJson);
  if (!Array.isArray(parsed)) {
    throw new Error('O arquivo JSON precisa conter uma lista de perguntas.');
  }

  const seen = new Set(existing.map((q) => normalizeForDedup(q.text)));
  const additions: CustomQuestion[] = [];

  for (const raw of parsed.slice(0, MAX_IMPORT_JSON_ITEMS)) {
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

const MAX_SHARED_URL_PARAM_LENGTH = 3600;
const MAX_SHARED_DECK_ITEMS = 80;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const normalized = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Serializa uma lista de cards pessoais em um parâmetro URL-safe (`?deck=...`)
 * respeitando um limite confortável para compartilhamento no WhatsApp.
 */
export function encodeDeckToParam(list?: CustomQuestion[]): {
  param: string;
  includedCount: number;
  truncated: boolean;
} {
  const items = (list ?? getCustomQuestions())
    .map((q) => sanitizeQuestionText(q.text))
    .filter((t) => t.length > 0);

  if (items.length === 0) {
    return { param: '', includedCount: 0, truncated: false };
  }

  const encoder = new TextEncoder();
  const selected: string[] = [];
  let lastParam = '';

  for (const text of items.slice(0, MAX_SHARED_DECK_ITEMS)) {
    const candidate = [...selected, text];
    const encoded = bytesToBase64Url(encoder.encode(JSON.stringify(candidate)));
    if (encoded.length > MAX_SHARED_URL_PARAM_LENGTH && selected.length > 0) {
      break;
    }
    selected.push(text);
    lastParam = encoded;
  }

  return {
    param: lastParam,
    includedCount: selected.length,
    truncated: selected.length < items.length,
  };
}

/**
 * Decodifica o parâmetro `?deck=...` retornando uma lista sanitizada e sem duplicatas.
 */
export function decodeDeckFromParam(rawParam: string): string[] {
  if (!rawParam || rawParam.length > MAX_SHARED_URL_PARAM_LENGTH * 2) return [];
  try {
    const bytes = base64UrlToBytes(rawParam.trim());
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const result: string[] = [];

    for (const item of parsed) {
      const rawText =
        typeof item === 'string'
          ? item
          : typeof item?.text === 'string'
          ? item.text
          : '';
      const clean = sanitizeQuestionText(rawText);
      if (!clean) continue;
      const key = normalizeForDedup(clean);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(clean);
      if (result.length >= MAX_SHARED_DECK_ITEMS) break;
    }

    return result;
  } catch {
    return [];
  }
}

export function importSharedDeckTexts(
  texts: string[]
): { list: CustomQuestion[]; importedCount: number } {
  const current = getCustomQuestions();
  const seen = new Set(current.map((q) => normalizeForDedup(q.text)));
  const additions: CustomQuestion[] = [];

  for (const raw of texts) {
    const text = sanitizeQuestionText(raw);
    if (!text) continue;
    const key = normalizeForDedup(text);
    if (seen.has(key)) continue;
    seen.add(key);
    additions.push({
      id: createCustomQuestionId(),
      text,
      category: DEFAULT_CUSTOM_CATEGORY,
    });
  }

  if (additions.length === 0) {
    return { list: current, importedCount: 0 };
  }

  return {
    list: saveCustomQuestions([...additions, ...current]),
    importedCount: additions.length,
  };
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

function sanitizeIdList(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const clean: number[] = [];
  for (const item of raw) {
    if (typeof item === 'number' && Number.isFinite(item) && Number.isInteger(item)) {
      if (!seen.has(item)) {
        seen.add(item);
        clean.push(item);
      }
    }
  }
  return clean;
}

/**
 * Lê o histórico persistente de perguntas já sorteadas neste navegador (entre partidas e salas).
 * Mantém a ordem cronológica (última pergunta sorteada no final) para evitar repetição seguida ao reiniciar o ciclo.
 */
export function getSeenQuestionIds(): number[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(SEEN_QUESTIONS_KEY);
    if (!raw) return [];
    return sanitizeIdList(JSON.parse(raw));
  } catch {
    return [];
  }
}

/**
 * Salva o histórico persistente de perguntas já sorteadas no localStorage.
 */
export function saveSeenQuestionIds(ids: number[]): number[] {
  const clean = sanitizeIdList(ids);
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(SEEN_QUESTIONS_KEY, JSON.stringify(clean));
    } catch {
      // ignore storage errors
    }
  }
  return clean;
}

/**
 * Mescla o histórico persistente do navegador com `room.used_question_ids`,
 * preservando a ordem cronológica (mais recentes por último).
 */
export function mergeUsedQuestionIds(roomUsedIds: number[] = []): number[] {
  const persisted = getSeenQuestionIds();
  const merged: number[] = [];
  const seen = new Set<number>();
  for (const id of [...persisted, ...roomUsedIds]) {
    if (typeof id === 'number' && Number.isFinite(id) && Number.isInteger(id)) {
      if (seen.has(id)) {
        const idx = merged.indexOf(id);
        if (idx >= 0) merged.splice(idx, 1);
      }
      seen.add(id);
      merged.push(id);
    }
  }
  return merged;
}

/**
 * Limpa o histórico persistente de perguntas já vistas (total ou apenas padrão/custom).
 */
export function resetSeenQuestionIds(scope: 'all' | 'default' | 'custom' = 'all'): void {
  if (scope === 'all') {
    saveSeenQuestionIds([]);
    return;
  }
  const current = getSeenQuestionIds();
  const filtered =
    scope === 'custom'
      ? current.filter((id) => id >= 0)
      : current.filter((id) => id < 0);
  saveSeenQuestionIds(filtered);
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

  // Encontra o último ID jogado dentro de um conjunto específico para evitar repetição consecutiva na virada do ciclo
  const getLastUsedInSet = (poolIdSet: Set<number>): number | null => {
    for (let i = usedIds.length - 1; i >= 0; i--) {
      if (poolIdSet.has(usedIds[i])) return usedIds[i];
    }
    return null;
  };

  // Fallback silencioso para o baralho padrão se não houver cards pessoais na máquina do Host
  const effectiveMode: DeckMode =
    mode === 'default' || customs.length === 0 ? 'default' : mode;

  if (effectiveMode === 'default') {
    const activePoolIds = new Set(effectiveStandard.map((q) => q.id));
    const available = effectiveStandard.filter((q) => !usedSet.has(q.id));
    const shouldReset = available.length === 0;
    const lastId = shouldReset ? getLastUsedInSet(activePoolIds) : null;
    const resetPool =
      shouldReset && effectiveStandard.length > 1 && lastId !== null
        ? effectiveStandard.filter((q) => q.id !== lastId)
        : effectiveStandard;
    const pool = shouldReset ? resetPool : available;
    const baseUsed = shouldReset
      ? usedIds.filter((id) => !activePoolIds.has(id))
      : usedIds;
    const picked = pickFrom(pool);
    return {
      question: picked,
      source: 'default',
      nextUsedIds: [...baseUsed, picked.id],
    };
  }

  if (effectiveMode === 'custom') {
    const mapped = customs.map((c) => ({ raw: c, item: customToQuestionItem(c) }));
    const customPoolIds = new Set(mapped.map((m) => m.item.id));
    const available = mapped.filter((m) => !usedSet.has(m.item.id));
    const shouldReset = available.length === 0;
    const lastId = shouldReset ? getLastUsedInSet(customPoolIds) : null;
    const resetPool =
      shouldReset && mapped.length > 1 && lastId !== null
        ? mapped.filter((m) => m.item.id !== lastId)
        : mapped;
    const pool = shouldReset ? resetPool : available;
    // Ao reiniciar o baralho pessoal, limpa todos os IDs negativos (incluindo cards excluídos) preservando os padrão
    const baseUsed = shouldReset ? usedIds.filter((id) => id >= 0) : usedIds;
    const picked = pickFrom(pool);
    return {
      question: picked.item,
      source: 'custom',
      customId: picked.raw.id,
      nextUsedIds: [...baseUsed, picked.item.id],
    };
  }

  // Modo 'mixed': passa por TODAS as perguntas (pessoais + padrão ativos) aleatoriamente antes de repetir qualquer uma
  const mappedCustoms = customs.map((c) => ({ raw: c, item: customToQuestionItem(c) }));
  const availableCustoms = mappedCustoms.filter((m) => !usedSet.has(m.item.id));
  const availableStandard = effectiveStandard.filter((q) => !usedSet.has(q.id));

  // Se acabaram todas as perguntas dos dois baralhos ativos, reinicia o ciclo inteiro evitando repetir a última jogada
  if (availableCustoms.length === 0 && availableStandard.length === 0) {
    const activeMixedIds = new Set<number>([
      ...mappedCustoms.map((m) => m.item.id),
      ...effectiveStandard.map((q) => q.id),
    ]);
    const lastId = getLastUsedInSet(activeMixedIds);
    const resetCustoms =
      mappedCustoms.length > 1 && lastId !== null
        ? mappedCustoms.filter((m) => m.item.id !== lastId)
        : mappedCustoms;
    const picked = pickFrom(resetCustoms);
    const preservedOtherPacks = usedIds.filter((id) => id >= 0 && !activeMixedIds.has(id));
    return {
      question: picked.item,
      source: 'custom',
      customId: picked.raw.id,
      nextUsedIds: [...preservedOtherPacks, picked.item.id],
    };
  }

  // Prioriza cards pessoais ainda NÃO vistos nas primeiras rodadas sem nunca repetir antes de zerar o baralho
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
