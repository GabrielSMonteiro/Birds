import { describe, expect, it } from 'vitest';
import {
  sanitizeBirdCallPayload,
  sanitizeBranchReactionPayload,
  sanitizeImpostorRound,
  sanitizeLeaderPrank,
  sanitizeMatchPearl,
  sanitizePerchHold,
  sanitizePerchShake,
  sanitizePerchTumble,
  sanitizePlayerLeftPayload,
  sanitizePodiumStampPayload,
  sanitizeProtestBranchPayload,
  sanitizeReactionPayload,
  sanitizeSeagullEvent,
  sanitizeSeagullOutcome,
  sanitizeSecretHatQuestion,
  sanitizeShameAccessories,
  sanitizeThrowItemPayload,
} from '../../src/utils/broadcastSanitizer';
import {
  MAX_IMPORT_JSON_BYTES,
  parseImportedCustomQuestions,
} from '../../src/utils/customQuestions';

describe('broadcastSanitizer & segurança de importação (Etapa 1)', () => {
  it('bloqueia birdId malicioso (path traversal) e enums inválidos nos payloads de Broadcast', () => {
    expect(
      sanitizeBirdCallPayload({ id: 'c1', playerId: 'p1', birdId: '../../etc/passwd' })
    ).toBeNull();
    expect(
      sanitizeBirdCallPayload({ id: 'c1', playerId: 'p1', birdId: 'pinguim' })
    ).toEqual({ id: 'c1', playerId: 'p1', birdId: 'pinguim' });

    expect(sanitizeReactionPayload({ id: 'r1', reactionKey: 'invalid' })).toBeNull();
    expect(
      sanitizeReactionPayload({
        id: 'r1',
        reactionKey: 'genio',
        playerName: 'A'.repeat(100),
        avatarBird: '../hack',
      })
    ).toEqual({
      id: 'r1',
      reactionKey: 'genio',
      playerName: 'A'.repeat(24),
      avatarBird: 'pombo',
    });

    expect(
      sanitizeThrowItemPayload({ id: 't1', fromPlayerId: 'p1', toPlayerId: 'p2', item: 'bomb' })
    ).toBeNull();
    expect(
      sanitizeBranchReactionPayload({ id: 'b1', groupId: 'g1', kind: 'hack' })
    ).toBeNull();
  });

  it('limita coordenadas, rotação, textos e bloqueia chaves de prototype pollution', () => {
    const stamp = sanitizePodiumStampPayload(
      {
        id: 's1',
        stampId: 'text',
        text: '  GG\u0000\u0007   LENDÁRIO   EXTRA LONGO  ',
        xPercent: 999,
        yPercent: -50,
        rotation: 999,
        authorId: 'p1',
        authorName: 'Gabriel',
      },
      20
    );
    expect(stamp).toEqual({
      id: 's1',
      stampId: 'text',
      text: 'GG LENDÁRIO EXTRA LO',
      xPercent: 92,
      yPercent: 10,
      rotation: 45,
      authorId: 'p1',
      authorName: 'Gabriel',
    });
    expect(
      sanitizePodiumStampPayload(
        { id: 's2', stampId: 'flower', xPercent: Number.NaN, yPercent: 50, authorId: 'p1' },
        20
      )
    ).toBeNull();

    const shame = sanitizeShameAccessories({
      p1: 'sleep_cap',
      p2: 'invalid_hat',
      ['constructor']: 'clown_nose',
      ['prototype']: 'dizzy_stars',
    });
    expect(shame).toEqual({ p1: 'sleep_cap' });
  });

  it('valida eventos de Gaivota, Poleiros, Susto, Pérola, Cartola e Ave Impostora', () => {
    expect(
      sanitizeSeagullEvent({ id: 'sg1', leaderId: 'p1', clicksNeeded: 999, durationMs: 999999 })
    ).toMatchObject({ clicksNeeded: 20, durationMs: 10000 });
    expect(
      sanitizeSeagullOutcome({
        id: 'so1',
        seagullId: 'sg1',
        scaredOff: false,
        leaderId: 'p1',
        newLeaderBirds: 5000,
      })
    ).toMatchObject({ newLeaderBirds: 999 });

    expect(
      sanitizePerchTumble({
        id: 'pt1',
        fallenPlayerId: 'p1',
        belowPlayerId: 'p2',
        fallenBird: '../bad',
        newFallenBirds: -5,
        newBelowBirds: 2,
      })
    ).toMatchObject({ fallenBird: 'pombo', newFallenBirds: 0, newBelowBirds: 2 });

    expect(
      sanitizePerchShake({ id: 'ps1', targetPlayerId: 'p1', shakerPlayerId: 'p2', perchKind: 'ice' })
    ).toMatchObject({ perchKind: 'ice' });
    expect(sanitizePerchHold({ id: 'ph1', targetPlayerId: 'p1', targetName: 'Ana' })).toBeTruthy();
    expect(sanitizeLeaderPrank({ id: 'lp1', targetPlayerId: 'p1', forRoundNumber: 3 })).toBeTruthy();
    expect(sanitizePlayerLeftPayload({ playerId: 'p1', playerName: 'Ana' })).toBeTruthy();
    expect(sanitizeProtestBranchPayload({ id: 'pb1', groupId: 'g1', playerId: 'p1' })).toBeTruthy();
    expect(sanitizeSecretHatQuestion({ id: 'q1', authorId: 'p1', text: 'curta' })).toBeTruthy();
    expect(sanitizeSecretHatQuestion({ id: 'q1', authorId: 'p1', text: 'oi' })).toBeNull();
    expect(
      sanitizeMatchPearl({
        answerText: 'Geladeira',
        playerId: 'p1',
        playerName: 'Ana',
        playerBird: 'pinguim',
        whatCount: 4,
        roundNumber: 2,
      })
    ).toMatchObject({ answerText: 'Geladeira', playerBird: 'pinguim' });
    expect(
      sanitizeImpostorRound({
        roundNumber: 2,
        impostorPlayerId: 'p1',
        impostorQuestionText: 'Algo que você leva ao banheiro.',
      })
    ).toMatchObject({ roundNumber: 2, impostorPlayerId: 'p1' });
  });

  it('rejeita JSON de importação acima de 500 KB', () => {
    const oversized = `["${'a'.repeat(MAX_IMPORT_JSON_BYTES + 10)}"]`;
    expect(() => parseImportedCustomQuestions(oversized, [])).toThrow(/500 KB/i);
  });
});
