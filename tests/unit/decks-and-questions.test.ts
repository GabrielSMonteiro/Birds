import { beforeEach, describe, expect, it } from 'vitest';
import {
  addBulkCustomQuestions,
  addCustomQuestion,
  createCustomQuestionId,
  customIdToNumericId,
  decodeDeckFromParam,
  encodeDeckToParam,
  exportCustomQuestionsJson,
  getCustomQuestions,
  getRoomDeckMode,
  getSavedPreferredDeckMode,
  getSeenQuestionIds,
  importCustomQuestionsJson,
  importSharedDeckTexts,
  mergeUsedQuestionIds,
  pickQuestionForDeck,
  removeCustomQuestion,
  resetSeenQuestionIds,
  saveSeenQuestionIds,
  setRoomDeckMode,
  setSavedPreferredDeckMode,
  updateCustomQuestion,
} from '../../src/utils/customQuestions';
import {
  getLastPickedPlaceholderPlayerId,
  hasPlayerPlaceholder,
  resolveQuestionPlaceholders,
  saveLastPickedPlaceholderPlayerId,
} from '../../src/utils/questionTemplates';
import {
  clearSecretHatQueue,
  getSecretHatQueue,
  popNextSecretHatQuestion,
  pushSecretHatQuestion,
} from '../../src/utils/secretHat';
import { ALL_QUESTIONS } from '../../src/utils/questions';
import {
  ALL_PACK_IDS,
  getActiveQuestionPacks,
  PACK_COUNTS,
  setActiveQuestionPacks,
  STANDARD_QUESTIONS,
} from '../../src/data/questions';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
  });
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: createMemoryStorage(),
    configurable: true,
  });
});

describe('customQuestions.ts — CRUD, compartilhamento ?deck= e sorteio', () => {
  it('gera IDs únicos e converte para inteiro negativo determinístico', () => {
    const id = createCustomQuestionId();
    expect(id.startsWith('custom_')).toBe(true);
    const num1 = customIdToNumericId(id);
    const num2 = customIdToNumericId(id);
    expect(num1).toBe(num2);
    expect(num1).toBeLessThanOrEqual(-1000);
  });

  it('adiciona, evita duplicatas, adiciona em lote, edita, remove e exporta/importa JSON', () => {
    const first = addCustomQuestion('  Qual comida {JOGADOR} ama?  ');
    expect(first.added).not.toBeNull();
    expect(addCustomQuestion('qual comida {jogador} ama?').added).toBeNull();

    const bulk = addBulkCustomQuestions('- Pergunta 1\n2. Pergunta 2\n\n* Pergunta 1');
    expect(bulk.addedCount).toBe(2);
    expect(getCustomQuestions()).toHaveLength(3);

    const targetId = first.added!.id;
    updateCustomQuestion(targetId, 'Qual sobremesa {JOGADOR} ama?', 'Doces');
    expect(getCustomQuestions().find((q) => q.id === targetId)?.category).toBe('Doces');

    const json = exportCustomQuestionsJson();
    removeCustomQuestion(targetId);
    expect(getCustomQuestions()).toHaveLength(2);

    const imported = importCustomQuestionsJson(json);
    expect(imported.importedCount).toBe(1);
    expect(getCustomQuestions()).toHaveLength(3);
    expect(() => importCustomQuestionsJson('{"not":"array"}')).toThrow();
  });

  it('codifica, decodifica e importa baralhos via parâmetro ?deck=', () => {
    expect(encodeDeckToParam([]).param).toBe('');
    expect(decodeDeckFromParam('')).toEqual([]);
    expect(decodeDeckFromParam('!!!invalid-base64!!!')).toEqual([]);

    const sample = [
      { id: 'custom_1', text: 'Qual sabor de pizza?' },
      { id: 'custom_2', text: 'Qual música de karaokê?' },
    ];
    const encoded = encodeDeckToParam(sample);
    expect(encoded.includedCount).toBe(2);
    expect(encoded.truncated).toBe(false);

    const decoded = decodeDeckFromParam(encoded.param);
    expect(decoded).toEqual(['Qual sabor de pizza?', 'Qual música de karaokê?']);

    const res = importSharedDeckTexts([...decoded, 'Qual sabor de pizza?']);
    expect(res.importedCount).toBe(2);
    expect(importSharedDeckTexts(decoded).importedCount).toBe(0);
  });

  it('persiste modo do baralho e sorteia nos modos default, custom e mixed com reset', () => {
    expect(getSavedPreferredDeckMode()).toBe('default');
    setSavedPreferredDeckMode('mixed');
    expect(getSavedPreferredDeckMode()).toBe('mixed');
    setRoomDeckMode('k7x2', 'custom');
    expect(getRoomDeckMode('K7X2')).toBe('custom');

    const customList = [
      { id: 'custom_a', text: 'Minha pergunta A' },
      { id: 'custom_b', text: 'Minha pergunta B' },
    ];
    const stdList = [
      { id: 1, categoria: 'Clássico', texto: 'Std 1' },
      { id: 2, categoria: 'Clássico', texto: 'Std 2' },
    ];

    // Fallback para default quando não há cards pessoais
    const fallback = pickQuestionForDeck({
      mode: 'custom',
      customQuestions: [],
      standardQuestions: stdList,
      rng: () => 0,
    });
    expect(fallback.source).toBe('default');

    // Modo custom com reset quando todos já foram usados
    const c1 = pickQuestionForDeck({
      mode: 'custom',
      customQuestions: customList,
      standardQuestions: stdList,
      rng: () => 0,
    });
    expect(c1.source).toBe('custom');
    const c2 = pickQuestionForDeck({
      mode: 'custom',
      usedIds: c1.nextUsedIds,
      customQuestions: customList,
      standardQuestions: stdList,
      rng: () => 0,
    });
    const cReset = pickQuestionForDeck({
      mode: 'custom',
      usedIds: c2.nextUsedIds,
      customQuestions: customList,
      standardQuestions: stdList,
      rng: () => 0,
    });
    expect(cReset.source).toBe('custom');

    // Modo mixed priorizando custom nas rodadas 1-2 e escolhendo default quando rng alto na rodada 6
    const m1 = pickQuestionForDeck({
      mode: 'mixed',
      customQuestions: customList,
      standardQuestions: stdList,
      roundNumber: 1,
      rng: () => 0,
    });
    expect(m1.source).toBe('custom');

    const mStd = pickQuestionForDeck({
      mode: 'mixed',
      customQuestions: customList,
      standardQuestions: stdList,
      roundNumber: 6,
      rng: () => 0.99,
    });
    expect(mStd.source).toBe('default');

    // Mixed esgotado reinicia ciclo
    const allUsed = [
      1,
      2,
      customIdToNumericId('custom_a'),
      customIdToNumericId('custom_b'),
    ];
    const mReset = pickQuestionForDeck({
      mode: 'mixed',
      usedIds: allUsed,
      customQuestions: customList,
      standardQuestions: stdList,
      rng: () => 0,
    });
    expect(mReset.source).toBe('custom');
  });

  it('passa por todo o baralho aleatoriamente entre múltiplas partidas/salas sem repetir antes de zerar', () => {
    const customDeck = [
      { id: 'custom_1', text: 'Pergunta Pessoal 1' },
      { id: 'custom_2', text: 'Pergunta Pessoal 2' },
      { id: 'custom_3', text: 'Pergunta Pessoal 3' },
      { id: 'custom_4', text: 'Pergunta Pessoal 4' },
      { id: 'custom_5', text: 'Pergunta Pessoal 5' },
    ];
    const stdDeck = [
      { id: 10, categoria: 'Clássico', texto: 'Padrão 1' },
      { id: 11, categoria: 'Clássico', texto: 'Padrão 2' },
      { id: 12, categoria: 'Clássico', texto: 'Padrão 3' },
    ];

    // RNG pseudoaleatório determinístico para garantir ordem não sequencial
    let seed = 42;
    const seededRng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    // Partida 1 (Sala A, 3 rodadas) + Partida 2 (Sala B nova com room.used_question_ids vazio, 2 rodadas)
    const firstCycleIds: number[] = [];
    let roomAUsed: number[] = [];
    for (let r = 1; r <= 3; r++) {
      const merged = mergeUsedQuestionIds(roomAUsed);
      const picked = pickQuestionForDeck({
        mode: 'custom',
        usedIds: merged,
        customQuestions: customDeck,
        standardQuestions: stdDeck,
        rng: seededRng,
      });
      roomAUsed = picked.nextUsedIds;
      saveSeenQuestionIds(picked.nextUsedIds);
      firstCycleIds.push(picked.question.id);
    }

    // Nova sala (roomBUsed começa vazio!), deve continuar de onde parou sem repetir as 3 da Sala A
    let roomBUsed: number[] = [];
    for (let r = 1; r <= 2; r++) {
      const merged = mergeUsedQuestionIds(roomBUsed);
      const picked = pickQuestionForDeck({
        mode: 'custom',
        usedIds: merged,
        customQuestions: customDeck,
        standardQuestions: stdDeck,
        rng: seededRng,
      });
      roomBUsed = picked.nextUsedIds;
      saveSeenQuestionIds(picked.nextUsedIds);
      firstCycleIds.push(picked.question.id);
    }

    // Passou por todas as 5 perguntas pessoais sem repetir nenhuma
    expect(firstCycleIds).toHaveLength(5);
    expect(new Set(firstCycleIds).size).toBe(5);

    // Próxima rodada reinicia ciclo sem repetir imediatamente a última da rodada anterior
    const cycle2First = pickQuestionForDeck({
      mode: 'custom',
      usedIds: mergeUsedQuestionIds(roomBUsed),
      customQuestions: customDeck,
      standardQuestions: stdDeck,
      rng: seededRng,
    });
    expect(cycle2First.question.id).not.toBe(firstCycleIds[firstCycleIds.length - 1]);
    saveSeenQuestionIds(cycle2First.nextUsedIds);
    expect(getSeenQuestionIds()).toEqual([cycle2First.question.id]);

    // Modo mixed: passa por todas (5 custom + 3 padrão = 8) antes de repetir qualquer uma
    resetSeenQuestionIds('all');
    const mixedSeen: number[] = [];
    for (let r = 1; r <= 8; r++) {
      const picked = pickQuestionForDeck({
        mode: 'mixed',
        usedIds: getSeenQuestionIds(),
        customQuestions: customDeck,
        standardQuestions: stdDeck,
        roundNumber: r,
        rng: seededRng,
      });
      saveSeenQuestionIds(picked.nextUsedIds);
      mixedSeen.push(picked.question.id);
    }
    expect(new Set(mixedSeen).size).toBe(8);

    // Reset seletivo (custom vs default) + sanitização de storage corrompido
    saveSeenQuestionIds([10, 11, -1001, -1002]);
    resetSeenQuestionIds('custom');
    expect(getSeenQuestionIds()).toEqual([10, 11]);

    saveSeenQuestionIds([10, 11, -1001, -1002]);
    resetSeenQuestionIds('default');
    expect(getSeenQuestionIds()).toEqual([-1001, -1002]);

    localStorage.setItem('segue_o_bando_seen_questions_v1', '{invalid-json');
    expect(getSeenQuestionIds()).toEqual([]);
  });
});

describe('questionTemplates.ts, secretHat.ts e data/questions.ts', () => {
  it('resolve {JOGADOR} evitando repetir o último jogador sorteado', () => {
    expect(hasPlayerPlaceholder('Quem é {JOGADOR}?')).toBe(true);
    expect(hasPlayerPlaceholder('Quem é @?')).toBe(true);
    expect(hasPlayerPlaceholder('@ nunca recusa pizza')).toBe(true);
    expect(hasPlayerPlaceholder('contato@email.com')).toBe(false);
    expect(hasPlayerPlaceholder('Me segue @fulano')).toBe(false);
    expect(hasPlayerPlaceholder('Qual sua cor?')).toBe(false);

    const players = [
      { id: 'p1', name: 'Ana' },
      { id: 'p2', name: 'Beto' },
    ];
    const rAt = resolveQuestionPlaceholders('Qual filme @ ama?', players, {
      lastPickedId: 'p1',
      rng: () => 0,
    });
    expect(rAt.text).toBe('Qual filme Beto ama?');
    expect(rAt.pickedPlayerId).toBe('p2');

    const r1 = resolveQuestionPlaceholders('Qual filme {JOGADOR} ama?', players, {
      lastPickedId: 'p1',
      rng: () => 0,
    });
    expect(r1.text).toBe('Qual filme Beto ama?');
    expect(r1.pickedPlayerId).toBe('p2');

    // Fallback sem jogadores
    const rEmpty = resolveQuestionPlaceholders('Oi {JOGADOR}', []);
    expect(rEmpty.text).toBe('Oi alguém da mesa');

    // sessionStorage helper + múltiplas ocorrências de {JOGADOR} + 1 jogador + erro de storage
    expect(resolveQuestionPlaceholders('Sem marcador aqui', players)).toEqual({
      text: 'Sem marcador aqui',
      pickedPlayerId: null,
    });
    const rMulti2 = resolveQuestionPlaceholders('{JOGADOR} vs {JOGADOR}', players, {
      lastPickedId: 'p1',
      rng: () => 0,
    });
    expect(rMulti2.text).toBe('Beto vs Ana');
    const rMulti1 = resolveQuestionPlaceholders('{JOGADOR} e {JOGADOR}', [players[0]], {
      lastPickedId: 'p1',
      rng: () => 0,
    });
    expect(rMulti1.text).toBe('Ana e Ana');

    saveLastPickedPlaceholderPlayerId('room-1', null);
    saveLastPickedPlaceholderPlayerId('room-1', 'p2');
    expect(getLastPickedPlaceholderPlayerId('room-1')).toBe('p2');

    const origSession = globalThis.sessionStorage;
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: {
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => {
          throw new Error('quota');
        },
      },
      configurable: true,
    });
    expect(getLastPickedPlaceholderPlayerId('room-1')).toBeNull();
    saveLastPickedPlaceholderPlayerId('room-1', 'p2');
    Object.defineProperty(globalThis, 'sessionStorage', { value: undefined, configurable: true });
    expect(getLastPickedPlaceholderPlayerId('room-1')).toBeNull();
    saveLastPickedPlaceholderPlayerId('room-1', 'p2');
    Object.defineProperty(globalThis, 'sessionStorage', { value: origSession, configurable: true });
  });

  it('gerencia fila da Cartola Secreta respeitando limite de 2 por jogador e FIFO', () => {
    expect(getSecretHatQueue('ABCD')).toEqual([]);
    expect(popNextSecretHatQuestion('ABCD')).toBeNull();

    const p1 = pushSecretHatQuestion('ABCD', {
      id: 'q1',
      text: 'Primeira pergunta?',
      authorId: 'u1',
      authorName: 'Ana',
    });
    expect(p1.added).toBe(true);

    // Duplicada por id
    expect(
      pushSecretHatQuestion('ABCD', {
        id: 'q1',
        text: 'Outra?',
        authorId: 'u1',
        authorName: 'Ana',
      }).added
    ).toBe(false);

    // Segunda pergunta do mesmo autor
    expect(
      pushSecretHatQuestion('ABCD', {
        id: 'q2',
        text: 'Segunda pergunta?',
        authorId: 'u1',
        authorName: 'Ana',
      }).added
    ).toBe(true);

    // Terceira pergunta do mesmo autor bloqueada
    expect(
      pushSecretHatQuestion('ABCD', {
        id: 'q3',
        text: 'Terceira pergunta?',
        authorId: 'u1',
        authorName: 'Ana',
      }).added
    ).toBe(false);

    expect(popNextSecretHatQuestion('ABCD')?.id).toBe('q1');
    clearSecretHatQueue('ABCD');
    expect(getSecretHatQueue('ABCD')).toEqual([]);
  });

  it('filtra pacotes temáticos ativos e sorteia sem repetir até esgotar', () => {
    expect(STANDARD_QUESTIONS.length).toBeGreaterThanOrEqual(400);
    expect(Object.keys(PACK_COUNTS).length).toBe(ALL_PACK_IDS.length);

    const saved = setActiveQuestionPacks(['familia']);
    expect(saved).toEqual(['familia']);
    expect(getActiveQuestionPacks()).toEqual(['familia']);

    // Lista vazia faz fallback para todos os pacotes
    expect(setActiveQuestionPacks([])).toEqual(ALL_PACK_IDS);
    expect(ALL_QUESTIONS.length).toBe(STANDARD_QUESTIONS.length);

    // Cobertura completa de getActiveQuestionPacks / setActiveQuestionPacks (legado, corrompido, erro)
    localStorage.clear();
    expect(getActiveQuestionPacks()).toEqual(ALL_PACK_IDS);

    // Legado sem KNOWN_PACKS_STORAGE_KEY -> mescla novos pacotes automaticamente
    localStorage.clear();
    localStorage.setItem('segue_o_bando_active_packs', JSON.stringify(['classico']));
    const mergedLegacy = getActiveQuestionPacks();
    expect(mergedLegacy).toContain('classico');
    expect(mergedLegacy).toContain('familia');

    // JSON não-array e JSON inválido
    localStorage.setItem('segue_o_bando_active_packs', '{"x":1}');
    expect(getActiveQuestionPacks()).toEqual(ALL_PACK_IDS);
    localStorage.setItem('segue_o_bando_active_packs', '{broken');
    expect(getActiveQuestionPacks()).toEqual(ALL_PACK_IDS);

    // Todos pacotes inválidos com known completo -> fallback ALL_PACK_IDS
    localStorage.setItem('segue_o_bando_active_packs', JSON.stringify(['invalido']));
    localStorage.setItem('segue_o_bando_known_packs', JSON.stringify(ALL_PACK_IDS));
    expect(getActiveQuestionPacks()).toEqual(ALL_PACK_IDS);

    // known_packs não-array com active vazio -> fallback ALL_PACK_IDS
    localStorage.setItem('segue_o_bando_active_packs', JSON.stringify([]));
    localStorage.setItem('segue_o_bando_known_packs', '"bad"');
    expect(getActiveQuestionPacks()).toEqual(ALL_PACK_IDS);

    // Erro de storage em setActiveQuestionPacks
    const origLocal = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => {
          throw new Error('quota');
        },
      },
      configurable: true,
    });
    expect(getActiveQuestionPacks()).toEqual(ALL_PACK_IDS);
    expect(setActiveQuestionPacks(['familia'])).toEqual(['familia']);

    // localStorage undefined
    Object.defineProperty(globalThis, 'localStorage', {
      value: undefined,
      configurable: true,
    });
    expect(getActiveQuestionPacks()).toEqual(ALL_PACK_IDS);
    expect(setActiveQuestionPacks(['familia'])).toEqual(['familia']);

    Object.defineProperty(globalThis, 'localStorage', {
      value: origLocal,
      configurable: true,
    });
  });
});
