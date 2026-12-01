import { describe, expect, it } from 'vitest';
import {
  autoGroupAnswers,
  calculateRoundScores,
  isLateJoinAnswer,
  isValidAnswer,
  LATE_JOIN_GROUP_ID,
  levenshteinDistance,
  normalizeAnswerText,
  singularizePortugueseToken,
  TIMEOUT_GROUP_ID,
  areAnswersSimilar,
} from '../../src/utils/grouping';
import {
  isSuddenDeathRound,
  pickForbiddenWordForQuestion,
  violatesForbiddenWord,
} from '../../src/utils/forbiddenWords';
import type { Answer, Player, Room } from '../../src/types/game';

const makePlayer = (id: string, name: string, birdsCount = 0): Player => ({
  id,
  room_id: 'room-1',
  name,
  avatar_bird: 'tucano',
  color: '#4A8FE7',
  birds_count: birdsCount,
  player_token: `tok-${id}`,
  is_connected: true,
  all_in_used: false,
  joined_at: '2026-01-01T00:00:00Z',
});

const makeAnswer = (
  id: string,
  playerId: string,
  rawText: string,
  groupId = '',
  opts?: Partial<Answer>
): Answer => ({
  id,
  round_id: 'round-1',
  player_id: playerId,
  raw_text: rawText,
  group_id: groupId,
  birds_received: 0,
  is_all_in: false,
  submitted_at: '2026-01-01T00:00:00Z',
  ...opts,
});

describe('grouping.ts — normalização, similaridade e pontuação', () => {
  it('singulariza plurais regulares em PT-BR e preserva exceções', () => {
    expect(singularizePortugueseToken('coracoes')).toBe('coracao');
    expect(singularizePortugueseToken('paes')).toBe('pao');
    expect(singularizePortugueseToken('animais')).toBe('animal');
    expect(singularizePortugueseToken('papeis')).toBe('papel');
    expect(singularizePortugueseToken('farois')).toBe('farol');
    expect(singularizePortugueseToken('nuvens')).toBe('nuvem');
    expect(singularizePortugueseToken('flores')).toBe('flor');
    expect(singularizePortugueseToken('luzes')).toBe('luz');
    expect(singularizePortugueseToken('gatos')).toBe('gato');
    // exceções e palavras curtas preservadas
    expect(singularizePortugueseToken('onibus')).toBe('onibus');
    expect(singularizePortugueseToken('lapis')).toBe('lapis');
    expect(singularizePortugueseToken('sol')).toBe('sol');
    expect(singularizePortugueseToken('osso')).toBe('osso');
    expect(singularizePortugueseToken('pais')).toBe('pais');
    expect(singularizePortugueseToken('deus')).toBe('deus');
    expect(singularizePortugueseToken('avos')).toBe('avos');
  });

  it('normaliza acentos, artigos iniciais, pontuação e plurais', () => {
    expect(normalizeAnswerText('')).toBe('');
    expect(normalizeAnswerText('   !!!   ')).toBe('');
    expect(normalizeAnswerText('  Os Corações!  ')).toBe('coracao');
    expect(normalizeAnswerText('A Pizza de Calabresa')).toBe('pizza de calabresa');
    expect(normalizeAnswerText('Um Cachorro')).toBe('cachorro');
    expect(normalizeAnswerText('Os')).toBe('os');
  });

  it('calcula distância de Levenshtein e detecta similaridade fuzzy', () => {
    expect(levenshteinDistance('gato', 'gato')).toBe(0);
    expect(levenshteinDistance('', 'abc')).toBe(3);
    expect(levenshteinDistance('abc', '')).toBe(3);
    expect(levenshteinDistance('chocolate', 'chocolati')).toBe(1);

    expect(areAnswersSimilar('', 'gato')).toBe(false);
    expect(areAnswersSimilar('cafe', 'cafes')).toBe(true);
    expect(areAnswersSimilar('cafes', 'cafe')).toBe(true);
    expect(areAnswersSimilar('sol', 'sal')).toBe(false);
    expect(areAnswersSimilar('praia', 'praya')).toBe(true);
    expect(areAnswersSimilar('brigadeiro', 'brigadero')).toBe(true);
    expect(areAnswersSimilar('brigadeiro', 'brigadeyro')).toBe(true);
    expect(areAnswersSimilar('brigadeiro', 'brigadeyr')).toBe(true);
    expect(areAnswersSimilar('brigadeiro', 'brigadeiro')).toBe(true);
    expect(areAnswersSimilar('brigadeiro', 'churrasco')).toBe(false);
  });

  it('pré-agrupa respostas válidas por componentes conectados e ignora timeout/late_join', () => {
    expect(autoGroupAnswers([])).toEqual({});

    const answers = [
      makeAnswer('a1', 'p1', 'Brigadeiro'),
      makeAnswer('a2', 'p2', 'Brigadero'),
      makeAnswer('a3', 'p3', 'Pudim'),
      makeAnswer('a4', 'p4', '', TIMEOUT_GROUP_ID),
      makeAnswer('a5', 'p5', LATE_JOIN_GROUP_ID, LATE_JOIN_GROUP_ID),
    ];

    expect(isLateJoinAnswer(answers[4])).toBe(true);
    expect(isValidAnswer(answers[3])).toBe(false);
    expect(isValidAnswer(answers[0])).toBe(true);

    const grouped = autoGroupAnswers(answers);
    expect(grouped.a1).toBe(grouped.a2);
    expect(grouped.a3).not.toBe(grouped.a1);
    expect(grouped.a4).toBeUndefined();
    expect(grouped.a5).toBeUndefined();
  });

  it('pontua Maioria (0), Minoria (+1), Único (+2), Timeout (+2) e Late Join (0)', () => {
    const players = [
      makePlayer('p1', 'Ana'),
      makePlayer('p2', 'Beto'),
      makePlayer('p3', 'Caio'),
      makePlayer('p4', 'Duda'),
      makePlayer('p5', 'Eva'),
      makePlayer('p6', 'Fael'),
      makePlayer('p7', 'Gabi'),
    ];

    const answers = [
      makeAnswer('a1', 'p1', 'Praia', 'g_maj'),
      makeAnswer('a2', 'p2', 'Praia', 'g_maj'),
      makeAnswer('a3', 'p3', 'Praia', 'g_maj'),
      makeAnswer('a4', 'p4', 'Campo', 'g_min'),
      makeAnswer('a5', 'p5', 'Campo', 'g_min'),
      makeAnswer('a6', 'p6', 'Marte', 'g_solo'),
      makeAnswer('a7', 'p7', LATE_JOIN_GROUP_ID, LATE_JOIN_GROUP_ID),
    ];

    const summary = calculateRoundScores(players, answers, 'normal');
    expect(summary.isChaos).toBe(false);
    expect(summary.majorityGroupIds).toEqual(['g_maj']);
    expect(summary.scoresByPlayerId.p1).toMatchObject({ birdsReceived: 0, category: 'MAJORITY' });
    expect(summary.scoresByPlayerId.p4).toMatchObject({ birdsReceived: 1, category: 'MINORITY' });
    expect(summary.scoresByPlayerId.p6).toMatchObject({ birdsReceived: 2, category: 'SOLITARY' });
    expect(summary.scoresByPlayerId.p7).toMatchObject({ birdsReceived: 0, category: 'LATE_JOIN' });
  });

  it('pontua Caos (todos diferentes = +1), 0 respostas válidas e 1 resposta válida', () => {
    const players = [makePlayer('p1', 'Ana'), makePlayer('p2', 'Beto')];

    // Caos
    const chaos = calculateRoundScores(players, [
      makeAnswer('a1', 'p1', 'Azul', 'g1'),
      makeAnswer('a2', 'p2', 'Verde', 'g2'),
    ]);
    expect(chaos.isChaos).toBe(true);
    expect(chaos.scoresByPlayerId.p1).toMatchObject({ birdsReceived: 1, category: 'CHAOS' });

    // 0 respostas válidas (ambos timeout)
    const allTimeout = calculateRoundScores(players, [
      makeAnswer('a1', 'p1', '', TIMEOUT_GROUP_ID),
    ]);
    expect(allTimeout.majorityGroupIds).toEqual([]);
    expect(allTimeout.scoresByPlayerId.p1).toMatchObject({ birdsReceived: 2, category: 'TIMEOUT' });
    expect(allTimeout.scoresByPlayerId.p2).toMatchObject({ birdsReceived: 2, category: 'TIMEOUT' });

    // Apenas 1 válida
    const oneValid = calculateRoundScores(players, [
      makeAnswer('a1', 'p1', 'Café', 'g1'),
      makeAnswer('a2', 'p2', '', TIMEOUT_GROUP_ID),
    ]);
    expect(oneValid.majorityGroupIds).toEqual(['g1']);
    expect(oneValid.scoresByPlayerId.p1).toMatchObject({ birdsReceived: 0, category: 'MAJORITY' });
    expect(oneValid.scoresByPlayerId.p2).toMatchObject({ birdsReceived: 2, category: 'TIMEOUT' });
  });

  it('aplica modificadores double_flock, golden_nest e ficha Aposto Tudo com clamp em 0', () => {
    const players = [
      makePlayer('p1', 'Ana', 1),
      makePlayer('p2', 'Beto', 5),
      makePlayer('p3', 'Caio', 2),
    ];

    // Golden Nest + All-In acertando maioria (clamp em 0 para Ana que tinha 1)
    const golden = calculateRoundScores(
      players,
      [
        makeAnswer('a1', 'p1', 'Pizza', 'g1', { is_all_in: true }),
        makeAnswer('a2', 'p2', 'Pizza', 'g1'),
        makeAnswer('a3', 'p3', 'Sushi', 'g2', { is_all_in: true }),
      ],
      'golden_nest'
    );
    expect(golden.scoresByPlayerId.p1).toMatchObject({
      rawDelta: -3,
      birdsReceived: -1,
      nextBirdsCount: 0,
      isAllIn: true,
    });
    expect(golden.scoresByPlayerId.p2).toMatchObject({
      rawDelta: -1,
      birdsReceived: -1,
      nextBirdsCount: 4,
    });
    expect(golden.scoresByPlayerId.p3).toMatchObject({
      rawDelta: 4,
      birdsReceived: 4,
      nextBirdsCount: 6,
    });

    // Double Flock dobra penalidades
    const dbl = calculateRoundScores(
      players,
      [
        makeAnswer('a1', 'p1', 'Pizza', 'g1'),
        makeAnswer('a2', 'p2', 'Pizza', 'g1'),
        makeAnswer('a3', 'p3', 'Sushi', 'g2'),
      ],
      'double_flock'
    );
    expect(dbl.scoresByPlayerId.p3.birdsReceived).toBe(4);
  });
});

describe('forbiddenWords.ts — Bico Calado e Morte Súbita', () => {
  it('escolhe palavra proibida coerente ou retorna null quando não há regra', () => {
    expect(pickForbiddenWordForQuestion('')).toBeNull();
    expect(pickForbiddenWordForQuestion('Qual sabor de pizza é o melhor?', () => 0)).toBe('Calabresa');
    expect(pickForbiddenWordForQuestion('Qual cobertura de pizza doce?', () => 0)).toBe('Chocolate');
    expect(pickForbiddenWordForQuestion('Uma pergunta completamente genérica sem chave')).toBeNull();
  });

  it('detecta violação ignorando acentos, artigos, plurais e prefixos longos', () => {
    expect(violatesForbiddenWord('', 'Chocolate')).toBe(false);
    expect(violatesForbiddenWord('Pizza', null)).toBe(false);
    expect(violatesForbiddenWord('Calabresa', 'calabresa')).toBe(true);
    expect(violatesForbiddenWord('Uma pizza de calabresas', 'Calabresa')).toBe(true);
    expect(violatesForbiddenWord('Brigadeirão de panela', 'Brigadeiro')).toBe(false);
    expect(violatesForbiddenWord('Brigadeiros', 'Brigadeiro')).toBe(true);
    expect(violatesForbiddenWord('Chocolateiro', 'Chocolate')).toBe(true);
    expect(violatesForbiddenWord('!!!', 'Chocolate')).toBe(false);
    expect(violatesForbiddenWord('Pão de queijo quentinho', 'Pão de queijo')).toBe(true);
    expect(violatesForbiddenWord('Frango com catupiry', 'Calabresa')).toBe(false);
  });

  it('detecta corretamente Morte Súbita em modos POOL e ROUNDS', () => {
    expect(isSuddenDeathRound(null)).toBe(false);
    const poolRoom = { mode: 'POOL', birds_pool: 0, current_round: 6, total_rounds: 10 } as Room;
    expect(isSuddenDeathRound(poolRoom)).toBe(true);
    expect(isSuddenDeathRound({ ...poolRoom, birds_pool: 5 })).toBe(false);

    const roundsRoom = { mode: 'ROUNDS', birds_pool: 30, current_round: 9, total_rounds: 8 } as Room;
    expect(isSuddenDeathRound(roundsRoom)).toBe(true);
    expect(isSuddenDeathRound(roundsRoom, 8)).toBe(false);
  });
});
