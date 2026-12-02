import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BirdId } from '../../src/components/birds/BirdAvatar';

class MockAudioParam {
  value = 0;
  setValueAtTime = vi.fn().mockReturnThis();
  linearRampToValueAtTime = vi.fn().mockReturnThis();
  exponentialRampToValueAtTime = vi.fn().mockReturnThis();
  setTargetAtTime = vi.fn().mockReturnThis();
}

class MockNode {
  connect = vi.fn().mockReturnThis();
  disconnect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
  type: string = 'sine';
  buffer: unknown = null;
  frequency = new MockAudioParam();
  Q = new MockAudioParam();
  gain = new MockAudioParam();
}

class MockAudioContext {
  state: AudioContextState = 'running';
  currentTime = 1.0;
  sampleRate = 44100;
  destination = new MockNode();

  resume = vi.fn(async () => {
    this.state = 'running';
  });
  createOscillator = vi.fn(() => new MockNode());
  createGain = vi.fn(() => new MockNode());
  createBiquadFilter = vi.fn(() => new MockNode());
  createBufferSource = vi.fn(() => new MockNode());
  createBuffer = vi.fn((_channels: number, length: number) => ({
    getChannelData: () => new Float32Array(length),
  }));
}

function createWindowMock() {
  const listeners = new Map<string, Set<EventListener>>();
  const store = new Map<string, string>();
  const localStorageMock: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
  };

  const win = {
    AudioContext: MockAudioContext,
    addEventListener: (name: string, cb: EventListener) => {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(cb);
    },
    removeEventListener: (name: string, cb: EventListener) => {
      listeners.get(name)?.delete(cb);
    },
    dispatchEvent: (ev: Event) => {
      listeners.get(ev.type)?.forEach((cb) => cb(ev));
      return true;
    },
  };

  Object.defineProperty(globalThis, 'window', { value: win, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock, configurable: true });
  return { win, listeners, localStorageMock };
}

beforeEach(() => {
  vi.resetModules();
  createWindowMock();
});

describe('sound.ts — motor de áudio procedural Web Audio API', () => {
  it('toca todos os 16 cantos de pássaros e todos os efeitos sonoros do jogo', async () => {
    const sound = await import('../../src/utils/sound');

    // Testa unlock manual e estado do AudioContext
    expect(sound.isAudioContextRunning()).toBe(false);
    const unlocked = await sound.unlockAudioManually();
    expect(unlocked).toBe(true);
    expect(sound.isAudioContextRunning()).toBe(true);

    // Todos os 16 pássaros + fallback
    const allBirds = Object.keys(sound.BIRD_CALL_LABELS) as BirdId[];
    expect(allBirds).toHaveLength(16);
    for (const birdId of allBirds) {
      sound.playBirdCall(birdId);
    }
    sound.playBirdCall('desconhecido' as BirdId);

    // Todos os efeitos de UI e partida
    sound.playPop();
    sound.playCardFlip();
    sound.playTick();
    sound.playBirdTakeoff();
    sound.playBirdLand();
    sound.playMajorityCheer();
    sound.playVictoryFanfare();
    sound.playTomatoSplat();
    sound.playPaperBonk();
    sound.playFlowerChime();
    sound.playGavelProtest();
    sound.playBranchReact();
    sound.playSpecialRoundAlert();
    sound.playSpecialRoundAlert('fast_wind');
    sound.playSpecialRoundAlert('golden_nest');
    sound.playSpecialRoundAlert('double_flock');
    sound.playSpecialRoundAlert('forbidden_word');
    sound.playReturnBirdChime();
    sound.playSuddenDeathBell();
    sound.playPerchShake('branch');
    sound.playPerchShake('ice');
    sound.playPerchShake('lilypad');
    sound.playPerchShake('ledge');
    sound.playPerchShake('flower');
    sound.playPerchBrace();
    sound.playPerchTumble();

    // Silenciar e reativar som + subscription
    const states: boolean[] = [];
    const unsub = sound.subscribeSoundMute((m) => states.push(m));
    expect(sound.isSoundMuted()).toBe(false);
    expect(sound.toggleSoundMuted()).toBe(true);
    expect(sound.isSoundMuted()).toBe(true);

    // Chamadas silenciadas retornam cedo sem erro
    sound.playPop();
    sound.playCardFlip();
    sound.playTick();
    sound.playBirdTakeoff();
    sound.playBirdLand();
    sound.playMajorityCheer();
    sound.playVictoryFanfare();
    sound.playBirdCall('papagaio');
    sound.playTomatoSplat();
    sound.playPaperBonk();
    sound.playFlowerChime();
    sound.playGavelProtest();
    sound.playBranchReact();
    sound.playSpecialRoundAlert();
    sound.playSpecialRoundAlert('fast_wind');
    sound.playSpecialRoundAlert('golden_nest');
    sound.playSpecialRoundAlert('double_flock');
    sound.playSpecialRoundAlert('forbidden_word');
    sound.playReturnBirdChime();
    sound.playSuddenDeathBell();
    sound.playPerchShake('branch');
    sound.playPerchShake('ice');
    sound.playPerchShake('lilypad');
    sound.playPerchShake('ledge');
    sound.playPerchShake('flower');
    sound.playPerchBrace();
    sound.playPerchTumble();

    sound.setSoundMuted(false);
    expect(states).toEqual([true, false]);
    unsub();
  });

  it('lida com AudioContext suspenso, ausente ou com erro sem lançar exceções', async () => {
    // Caso AudioContext ausente
    Object.defineProperty(globalThis, 'window', {
      value: {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      },
      configurable: true,
    });
    const soundNoCtx = await import('../../src/utils/sound');
    expect(await soundNoCtx.unlockAudioManually()).toBe(false);
    soundNoCtx.playPop();
    soundNoCtx.playBirdCall('tucano');

    // Caso AudioContext suspenso
    vi.resetModules();
    const { win } = createWindowMock();
    class SuspendedCtx extends MockAudioContext {
      state: AudioContextState = 'suspended';
    }
    (win as unknown as { AudioContext: typeof SuspendedCtx }).AudioContext = SuspendedCtx;
    const soundSuspended = await import('../../src/utils/sound');
    expect(await soundSuspended.unlockAudioManually()).toBe(true);
    soundSuspended.playPop();
  });

  it('reproduz áudio real em MP3 com cache instantâneo via decodeAudioData e faz fallback se falhar', async () => {
    const fakeBuffer = { duration: 1.8 } as unknown as AudioBuffer;
    const decodeAudioData = vi.fn(async () => fakeBuffer);
    const { win } = createWindowMock();
    class DecodingCtx extends MockAudioContext {
      decodeAudioData = decodeAudioData;
    }
    (win as unknown as { AudioContext: typeof DecodingCtx }).AudioContext = DecodingCtx;

    const origFetch = globalThis.fetch;
    const fetchMock = vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(16),
    }));
    Object.defineProperty(globalThis, 'fetch', { value: fetchMock, configurable: true });

    try {
      const sound = await import('../../src/utils/sound');
      // 1ª chamada: baixa /sounds/birds/bem-te-vi.mp3 e decodifica
      sound.playBirdCall('bem-te-vi');
      await new Promise((r) => setTimeout(r, 20));
      expect(fetchMock).toHaveBeenCalledWith('/sounds/birds/bem-te-vi.mp3');
      expect(decodeAudioData).toHaveBeenCalledTimes(1);

      // 2ª chamada: usa cache instantâneo sem novo fetch
      sound.playBirdCall('bem-te-vi');
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // Falha de rede aciona fallback procedural sem lançar erro
      fetchMock.mockResolvedValueOnce({
        ok: false,
        arrayBuffer: async () => new ArrayBuffer(0),
      });
      sound.playBirdCall('tucano');
      await new Promise((r) => setTimeout(r, 20));
      expect(fetchMock).toHaveBeenCalledWith('/sounds/birds/tucano.mp3');
    } finally {
      Object.defineProperty(globalThis, 'fetch', { value: origFetch, configurable: true });
    }
  });
});
