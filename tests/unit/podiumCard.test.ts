import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generatePodiumImageBlob } from '../../src/utils/podiumCard';
import type { MatchAwardsResult } from '../../src/utils/awards';
import type { Player } from '../../src/types/game';
import type { PodiumStampId, PodiumStampPayload } from '../../src/hooks/useRoomReactions';
import type { ThemePalette } from '../../src/hooks/useThemePalette';

function createMockCtx() {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    rotate: vi.fn(),
    drawImage: vi.fn(),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    measureText: vi.fn((text: string) => ({ width: text.length * 14 })),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
  };
}

const mkPlayer = (id: string, name: string, bird: Player['avatar_bird'], birds: number): Player => ({
  id,
  room_id: 'r1',
  name,
  avatar_bird: bird,
  color: '#4A8FE7',
  birds_count: birds,
  player_token: `tok-${id}`,
  is_connected: true,
  all_in_used: false,
  joined_at: '2026-01-01T00:00:00Z',
});

let failImageSrc: string | null = null;
let mockCtxReturn: ReturnType<typeof createMockCtx> | null = null;
let mockToBlobResult: Blob | null = new Blob(['png'], { type: 'image/png' });

beforeEach(() => {
  failImageSrc = null;
  mockCtxReturn = createMockCtx();
  mockToBlobResult = new Blob(['png'], { type: 'image/png' });

  class MockImage {
    crossOrigin = '';
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    private _src = '';
    get src() {
      return this._src;
    }
    set src(val: string) {
      this._src = val;
      queueMicrotask(() => {
        if (failImageSrc && val.includes(failImageSrc)) {
          this.onerror?.();
        } else {
          this.onload?.();
        }
      });
    }
  }
  vi.stubGlobal('Image', MockImage);

  Object.defineProperty(document, 'fonts', {
    value: { ready: Promise.resolve() },
    configurable: true,
  });

  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => mockCtxReturn as unknown as CanvasRenderingContext2D
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
    cb(mockToBlobResult);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('podiumCard.ts — geração de PNG 1080x1350 em Canvas', () => {
  it('renderiza pódio Top 3 no tema Noite Estrelada com carimbos, empate, texto longo e 2 conexões', async () => {
    const p1 = mkPlayer('p1', 'Ana Super Campeã do Bando Inteiro', 'papagaio', 0);
    const p2 = mkPlayer('p2', 'Beto', 'corvo', 1);
    const p3 = mkPlayer('p3', 'Caio', 'pavao', 4);

    const awards: MatchAwardsResult = {
      ranking: [
        { player: p1, rank: 1, majorityRounds: 3, uniqueAnswers: 0, maxMajorityStreak: 3 },
        { player: p2, rank: 2, majorityRounds: 2, uniqueAnswers: 0, maxMajorityStreak: 2 },
        { player: p3, rank: 3, majorityRounds: 0, uniqueAnswers: 2, maxMajorityStreak: 0 },
      ],
      firstPlaceWinners: [p1, p2],
      hasFirstPlaceTie: true,
      awards: [
        {
          id: 'leader',
          title: 'Líder do Bando',
          subtitle: 'Pensou igual à mesa do início ao fim',
          winners: [p1, p2],
          statLabel: '0 pássaros no total',
          accentColor: '#EAB308',
          iconName: 'Crown',
        },
        {
          id: 'free_spirit',
          title: 'Espírito Livre',
          subtitle: 'Subtítulo bem grande para testar truncamento com reticências no card',
          winners: [],
          statLabel: 'Nenhuma resposta única registrada',
          accentColor: '#4A8FE7',
          iconName: 'Compass',
        },
      ],
      pairAwards: {
        soulmates: {
          id: 'soulmates',
          title: 'Almas Gêmeas',
          subtitle: 'Sintonia',
          players: [p1, p2],
          matches: 3,
          sharedRounds: 3,
          matchRate: 100,
          statLabel: 'Pensaram igual em 3 de 3 rodadas',
          accentColor: '#2E8B57',
        },
        opposites: {
          id: 'opposites',
          title: 'Polos Opostos',
          subtitle: 'Divergência',
          players: [p1, p3],
          matches: 0,
          sharedRounds: 3,
          matchRate: 0,
          statLabel: 'Concordaram só 0 de 3 rodadas',
          accentColor: '#E05A47',
        },
      },
    };

    const stamps: PodiumStampPayload[] = [
      { id: 's1', stampId: 'star', xPercent: 25, yPercent: 30, rotation: 8, authorId: 'p1', authorName: 'Ana' },
      { id: 's2', stampId: 'flower', xPercent: 60, yPercent: 50, rotation: -6, authorId: 'p2', authorName: '' },
      { id: 's-txt', stampId: 'text', text: 'LENDÁRIO!', xPercent: 48, yPercent: 24, rotation: -4, authorId: 'p1', authorName: 'Ana' },
      { id: 's-txt-empty', stampId: 'text', text: '   ', xPercent: 30, yPercent: 20, rotation: 0, authorId: 'p2', authorName: 'Beto' },
      {
        id: 's3',
        stampId: 'invalido' as PodiumStampId,
        xPercent: 40,
        yPercent: 40,
        rotation: 0,
        authorId: 'p3',
        authorName: 'Caio',
      },
    ];

    const blob = await generatePodiumImageBlob({
      players: [p1, p2, p3],
      awards,
      roomCode: 'k7x2',
      totalRounds: 1,
      theme: 'night',
      stamps,
    });
    expect(blob).toBeInstanceOf(Blob);
    expect(mockCtxReturn!.drawImage).toHaveBeenCalled();
    expect(mockCtxReturn!.fillText).toHaveBeenCalledWith('voejunto.app', 540, 1296);

    // Também testa Top 3 sem empate e totalRounds = 0 + erro de imagem (loadImageSafe onerror)
    failImageSrc = 'twig.webp';
    const blob2 = await generatePodiumImageBlob({
      players: [p1, p2, p3],
      awards: { ...awards, hasFirstPlaceTie: false },
      roomCode: 'k7x2',
      totalRounds: 0,
      theme: 'invalido' as ThemePalette,
    });
    expect(blob2).toBeInstanceOf(Blob);
  });

  it('renderiza pódio Top 2 (com e sem empate + 1 conexão) e Top 1, além de tratar erros de Canvas e toBlob', async () => {
    const p1 = mkPlayer('p1', 'Ana', 'tucano', 1);
    const p2 = mkPlayer('p2', 'Beto', 'coruja', 2);

    const top2Awards: MatchAwardsResult = {
      ranking: [
        { player: p1, rank: 1, majorityRounds: 2, uniqueAnswers: 0, maxMajorityStreak: 2 },
        { player: p2, rank: 2, majorityRounds: 1, uniqueAnswers: 1, maxMajorityStreak: 1 },
      ],
      firstPlaceWinners: [p1, p2],
      hasFirstPlaceTie: true,
      awards: [],
      pairAwards: {
        soulmates: {
          id: 'soulmates',
          title: 'Almas Gêmeas',
          subtitle: 'Sintonia',
          players: [p1, p2],
          matches: 2,
          sharedRounds: 2,
          matchRate: 100,
          statLabel: '2 de 2 rodadas',
          accentColor: '#2E8B57',
        },
        opposites: null,
      },
    };

    expect(
      await generatePodiumImageBlob({
        players: [p1, p2],
        awards: top2Awards,
        roomCode: 'AB12',
        totalRounds: 3,
        theme: 'pink',
      })
    ).toBeInstanceOf(Blob);

    expect(
      await generatePodiumImageBlob({
        players: [p1, p2],
        awards: { ...top2Awards, hasFirstPlaceTie: false },
        roomCode: 'AB12',
        totalRounds: 2,
        theme: 'green',
      })
    ).toBeInstanceOf(Blob);

    // Top 1 apenas (sem conexões)
    const top1Awards: MatchAwardsResult = {
      ranking: [{ player: p1, rank: 1, majorityRounds: 1, uniqueAnswers: 0, maxMajorityStreak: 1 }],
      firstPlaceWinners: [p1],
      hasFirstPlaceTie: false,
      awards: [],
      pairAwards: { soulmates: null, opposites: null },
    };
    expect(
      await generatePodiumImageBlob({
        players: [p1],
        awards: top1Awards,
        roomCode: 'SOLO',
        totalRounds: 1,
        theme: 'blue',
      })
    ).toBeInstanceOf(Blob);

    // Erro: toBlob retorna null
    mockToBlobResult = null;
    await expect(
      generatePodiumImageBlob({
        players: [p1],
        awards: top1Awards,
        roomCode: 'ERR1',
        totalRounds: 1,
        theme: 'blue',
      })
    ).rejects.toThrow(/Não foi possível gerar a imagem/);

    // Erro: getContext('2d') retorna null
    mockCtxReturn = null;
    await expect(
      generatePodiumImageBlob({
        players: [p1],
        awards: top1Awards,
        roomCode: 'ERR2',
        totalRounds: 1,
        theme: 'blue',
      })
    ).rejects.toThrow(/Canvas 2D indisponível/);
  });
});
