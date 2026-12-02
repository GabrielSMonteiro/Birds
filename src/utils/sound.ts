// Motor de áudio procedural leve usando Web Audio API
// Sem arquivos externos .mp3 e com proteção segura antes da primeira interação do usuário

import type { BirdId } from '../components/birds/BirdAvatar';
import type { RoundModifier } from '../types/game';
import type { PerchKind } from './perchRanking';

export const BIRD_CALL_LABELS: Record<BirdId, string> = {
  'bem-te-vi': 'Bem-te-vi!',
  galo: 'Cocoricó!',
  pombo: 'Pruu-pruu!',
  coruja: 'Uhu-uhuu!',
  patinho: 'Quá-quá!',
  pinguim: 'Guá-guá!',
  calopsita: 'Fiu-fiu!',
  arara: 'Crá-crá!',
  tucano: 'Tróc-tróc!',
  flamingo: 'Gón-gón!',
  'beija-flor': 'Zumm-piu!',
  pardal: 'Piu-piu!',
  papagaio: 'Loro!',
  'pica-pau': 'Tóc-tóc!',
  pavao: 'Pi-óóó!',
  corvo: 'Cráá-cráá!',
};

const MUTED_STORAGE_KEY = 'segue_o_bando_muted';
const SOUND_EVENT_NAME = 'segue-o-bando-sound-change';

let sharedAudioCtx: AudioContext | null = null;
let cachedMuted: boolean | null = null;
let unlockListenersAttached = false;

function unlockAudioContext(): void {
  if (typeof window === 'undefined') return;
  try {
    if (!sharedAudioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {
        // Ignora silenciosamente se o navegador exigir nova interação
      });
    }
  } catch {
    // ignore
  }
}

function attachUnlockListenersOnce(): void {
  if (typeof window === 'undefined' || unlockListenersAttached) return;
  unlockListenersAttached = true;

  const handleFirstGesture = () => {
    unlockAudioContext();
  };

  window.addEventListener('pointerdown', handleFirstGesture, { once: true, passive: true });
  window.addEventListener('keydown', handleFirstGesture, { once: true, passive: true });
}

attachUnlockListenersOnce();

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedAudioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {
        // Navegador ainda aguardando gesto do usuário — ignora silenciosamente
      });
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function isSoundMuted(): boolean {
  if (cachedMuted !== null) return cachedMuted;
  try {
    cachedMuted = localStorage.getItem(MUTED_STORAGE_KEY) === 'true';
  } catch {
    cachedMuted = false;
  }
  return cachedMuted;
}

export function setSoundMuted(muted: boolean): void {
  cachedMuted = muted;
  try {
    localStorage.setItem(MUTED_STORAGE_KEY, String(muted));
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SOUND_EVENT_NAME));
  }
}

export function toggleSoundMuted(): boolean {
  const next = !isSoundMuted();
  setSoundMuted(next);
  return next;
}

export function subscribeSoundMute(listener: (muted: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener(isSoundMuted());
  window.addEventListener(SOUND_EVENT_NAME, handler);
  return () => window.removeEventListener(SOUND_EVENT_NAME, handler);
}

/** Retorna true quando o AudioContext do navegador já está ativo (desbloqueado por gesto) */
export function isAudioContextRunning(): boolean {
  return Boolean(sharedAudioCtx && sharedAudioCtx.state === 'running');
}

/** Cria/retoma o AudioContext explicitamente a partir de um clique (usado no banner do Telão) */
export async function unlockAudioManually(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

function canPlay(): AudioContext | null {
  if (isSoundMuted()) return null;
  const ctx = getAudioContext();
  if (!ctx || ctx.state === 'closed') return null;
  return ctx;
}

/**
 * 1. Clique/bolha suave ao confirmar resposta ou juntar galhos
 */
export function playPop(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.075);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  } catch {
    // ignore audio errors
  }
}

/**
 * 2. Ruído suave curto simulando carta de papel virando ao iniciar rodada
 */
export function playCardFlip(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const duration = 0.11;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + duration);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + duration + 0.01);
  } catch {
    // ignore
  }
}

/**
 * 3. Tic discreto nos últimos 5 segundos do cronômetro
 */
export function playTick(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1050, now);
    osc.frequency.exponentialRampToValueAtTime(700, now + 0.035);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  } catch {
    // ignore
  }
}

/**
 * 4. Leve whoosh ascendente quando um pássaro decola do Ninho Central
 */
export function playBirdTakeoff(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const duration = 0.16;

    // Ruído filtrado (bater de asas)
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(500, now);
    filter.frequency.exponentialRampToValueAtTime(1800, now + duration);
    filter.Q.value = 1.6;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.09, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + duration + 0.01);

    // Subida suave de tom
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.14);

    oscGain.gain.setValueAtTime(0.05, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  } catch {
    // ignore
  }
}

/**
 * 5. Piado curto divertido + batida suave ao pousar no card do jogador
 */
export function playBirdLand(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;

    // Piado curto
    const chirp = ctx.createOscillator();
    const chirpGain = ctx.createGain();
    chirp.type = 'sine';
    chirp.frequency.setValueAtTime(1150, now);
    chirp.frequency.exponentialRampToValueAtTime(1950, now + 0.055);
    chirp.frequency.exponentialRampToValueAtTime(1420, now + 0.13);

    chirpGain.gain.setValueAtTime(0.001, now);
    chirpGain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    chirpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    chirp.connect(chirpGain);
    chirpGain.connect(ctx.destination);
    chirp.start(now);
    chirp.stop(now + 0.15);

    // Batida suave no card
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(150, now);
    thump.frequency.exponentialRampToValueAtTime(65, now + 0.07);

    thumpGain.gain.setValueAtTime(0.12, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    thump.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.09);
  } catch {
    // ignore
  }
}

/**
 * 6. Acorde alegre curto (tríade maior) quando o jogador fica salvo ou há Harmonia Total
 */
export function playMajorityCheer(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5

    notes.forEach((freq, i) => {
      const start = now + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  } catch {
    // ignore
  }
}

/**
 * 7. Pequena fanfarra alegre ao abrir o Pódio Final
 */
export function playVictoryFanfare(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const melody: { freq: number; offset: number; dur: number }[] = [
      { freq: 523.25, offset: 0.0, dur: 0.16 },   // C5
      { freq: 659.25, offset: 0.12, dur: 0.16 },  // E5
      { freq: 783.99, offset: 0.24, dur: 0.16 },  // G5
      { freq: 1046.5, offset: 0.36, dur: 0.42 },  // C6
      { freq: 783.99, offset: 0.56, dur: 0.14 },  // G5
      { freq: 1046.5, offset: 0.70, dur: 0.55 },  // C6
    ];

    melody.forEach(({ freq, offset, dur }) => {
      const start = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  } catch {
    // ignore
  }
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * Helper orgânico: adiciona leve sopro de ar filtrado no ataque do canto
 * para soar como trato vocal de ave real e menos como oscilador eletrônico puro.
 */
function playOrganicBreath(
  ctx: AudioContext,
  startTime: number,
  durationSec: number,
  centerFreq: number,
  peakGain: number,
  q = 2.6
): void {
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, durationSec);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(centerFreq, startTime);
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.025, durationSec * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(startTime);
  noise.stop(startTime + durationSec + 0.015);
}

const REAL_BIRD_AUDIO_IDS = new Set<string>(Object.keys(BIRD_CALL_LABELS));
const birdBufferCache = new Map<string, AudioBuffer>();
const birdBufferLoading = new Map<string, Promise<AudioBuffer | null>>();

async function loadBirdAudioBuffer(
  ctx: AudioContext,
  birdId: string
): Promise<AudioBuffer | null> {
  const cached = birdBufferCache.get(birdId);
  if (cached) return cached;
  const inflight = birdBufferLoading.get(birdId);
  if (inflight) return inflight;
  if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') {
    return null;
  }

  const task = (async () => {
    try {
      const res = await fetch(`/sounds/birds/${birdId}.mp3`);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      birdBufferCache.set(birdId, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      birdBufferLoading.delete(birdId);
    }
  })();

  birdBufferLoading.set(birdId, task);
  return task;
}

function playDecodedBirdBuffer(ctx: AudioContext, buffer: AudioBuffer): void {
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  const gain = ctx.createGain();
  src.buffer = buffer;
  if (src.playbackRate) {
    src.playbackRate.value = 0.985 + Math.random() * 0.03;
  }
  gain.gain.setValueAtTime(0.78, now);
  src.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
}

/**
 * 8. Canto exclusivo de cada um dos 16 pássaros:
 * toca a gravação real de campo em `/sounds/birds/<birdId>.mp3` (com cache instantâneo
 * via Web Audio API) e usa síntese orgânica como fallback automático caso offline.
 */
export function playBirdCall(birdId: BirdId): void {
  const ctx = canPlay();
  if (!ctx) return;

  if (
    REAL_BIRD_AUDIO_IDS.has(birdId) &&
    typeof fetch === 'function' &&
    typeof ctx.decodeAudioData === 'function'
  ) {
    const cached = birdBufferCache.get(birdId);
    if (cached) {
      try {
        playDecodedBirdBuffer(ctx, cached);
        return;
      } catch {
        // segue para fallback procedural
      }
    } else {
      void loadBirdAudioBuffer(ctx, birdId).then((buf) => {
        if (isSoundMuted()) return;
        if (buf) {
          try {
            playDecodedBirdBuffer(ctx, buf);
            return;
          } catch {
            // fallback
          }
        }
        playProceduralBirdCall(ctx, birdId);
      });
      return;
    }
  }

  playProceduralBirdCall(ctx, birdId);
}

function playProceduralBirdCall(ctx: AudioContext, birdId: BirdId): void {
  try {
    const now = ctx.currentTime;
    // Leve variação natural de afinação para nunca soar robótico em cliques seguidos
    const pv = 0.97 + Math.random() * 0.06;

    switch (birdId) {
      case 'bem-te-vi': {
        // Assobio limpo brasileiro em 3 notas ("Bem-te-víí!") com harmônico aéreo suave
        const notes = [
          { start: 0.0, dur: 0.09, f0: 1480 * pv, f1: 1620 * pv, peak: 0.11 },
          { start: 0.115, dur: 0.085, f0: 1320 * pv, f1: 1420 * pv, peak: 0.1 },
          { start: 0.23, dur: 0.28, f0: 1720 * pv, f1: 2560 * pv, peak: 0.125 },
        ];
        notes.forEach((n, idx) => {
          const t0 = now + n.start;
          const osc = ctx.createOscillator();
          const harm = ctx.createOscillator();
          const gain = ctx.createGain();
          const hGain = ctx.createGain();

          osc.type = 'sine';
          harm.type = 'triangle';
          osc.frequency.setValueAtTime(n.f0, t0);
          harm.frequency.setValueAtTime(n.f0 * 2, t0);

          const peakTime = t0 + n.dur * (idx === 2 ? 0.58 : 1);
          osc.frequency.exponentialRampToValueAtTime(n.f1, peakTime);
          harm.frequency.exponentialRampToValueAtTime(n.f1 * 2, peakTime);
          if (idx === 2) {
            osc.frequency.exponentialRampToValueAtTime(2260 * pv, t0 + n.dur);
            harm.frequency.exponentialRampToValueAtTime(4520 * pv, t0 + n.dur);
          }

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(n.peak, t0 + 0.016);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.dur);

          hGain.gain.setValueAtTime(0.001, t0);
          hGain.gain.linearRampToValueAtTime(n.peak * 0.14, t0 + 0.016);
          hGain.gain.exponentialRampToValueAtTime(0.001, t0 + n.dur);

          osc.connect(gain);
          harm.connect(hGain);
          gain.connect(ctx.destination);
          hGain.connect(ctx.destination);

          osc.start(t0);
          harm.start(t0);
          osc.stop(t0 + n.dur + 0.02);
          harm.stop(t0 + n.dur + 0.02);

          playOrganicBreath(ctx, t0, Math.min(0.07, n.dur), n.f1 * 1.15, 0.022, 4.0);
        });
        break;
      }

      case 'galo': {
        // "Co-co-ri-cóóó!" orgânico com textura de garganta e queda natural no fim
        const steps = [
          { start: 0.0, dur: 0.08, f0: 470 * pv, f1: 525 * pv, vibrato: false },
          { start: 0.1, dur: 0.08, f0: 620 * pv, f1: 680 * pv, vibrato: false },
          { start: 0.2, dur: 0.09, f0: 790 * pv, f1: 880 * pv, vibrato: false },
          { start: 0.31, dur: 0.48, f0: 1060 * pv, f1: 820 * pv, vibrato: true },
        ];
        steps.forEach((s) => {
          const t0 = now + s.start;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const warmth = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(s.f0, t0);
          if (s.vibrato) {
            osc.frequency.exponentialRampToValueAtTime(s.f0 * 1.05, t0 + 0.14);
            osc.frequency.exponentialRampToValueAtTime(s.f1, t0 + s.dur);
            const lfo = ctx.createOscillator();
            const lfoGain = ctx.createGain();
            lfo.frequency.value = 19;
            lfoGain.gain.value = 26;
            lfo.connect(lfoGain);
            lfoGain.connect(osc.frequency);
            lfo.start(t0);
            lfo.stop(t0 + s.dur + 0.02);
          } else {
            osc.frequency.exponentialRampToValueAtTime(s.f1, t0 + s.dur);
          }

          filter.type = 'bandpass';
          filter.frequency.value = 1350 * pv;
          filter.Q.value = 2.6;

          warmth.type = 'lowpass';
          warmth.frequency.value = 2600;

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.135, t0 + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + s.dur);

          osc.connect(filter);
          filter.connect(warmth);
          warmth.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + s.dur + 0.02);

          playOrganicBreath(ctx, t0, s.dur * 0.85, 1650 * pv, 0.028, 2.2);
        });
        break;
      }

      case 'pombo': {
        // Arrulho macio de garganta ("Pruu-pruu-pruuu") com vibrato natural de peito
        const coos = [
          { start: 0.0, dur: 0.14, f0: 410 * pv, f1: 368 * pv },
          { start: 0.17, dur: 0.15, f0: 440 * pv, f1: 382 * pv },
          { start: 0.35, dur: 0.34, f0: 452 * pv, f1: 325 * pv },
        ];
        coos.forEach((c) => {
          const t0 = now + c.start;
          const osc = ctx.createOscillator();
          const sub = ctx.createOscillator();
          const amGain = ctx.createGain();
          const outGain = ctx.createGain();
          const lfo = ctx.createOscillator();
          const lfoDepth = ctx.createGain();

          osc.type = 'sine';
          sub.type = 'triangle';
          osc.frequency.setValueAtTime(c.f0, t0);
          osc.frequency.exponentialRampToValueAtTime(c.f1, t0 + c.dur);
          sub.frequency.setValueAtTime(c.f0 * 0.5, t0);
          sub.frequency.exponentialRampToValueAtTime(c.f1 * 0.5, t0 + c.dur);

          amGain.gain.value = 0.72;
          lfo.type = 'sine';
          lfo.frequency.value = 24;
          lfoDepth.gain.value = 0.28;
          lfo.connect(lfoDepth);
          lfoDepth.connect(amGain.gain);

          outGain.gain.setValueAtTime(0.001, t0);
          outGain.gain.linearRampToValueAtTime(0.14, t0 + 0.025);
          outGain.gain.exponentialRampToValueAtTime(0.001, t0 + c.dur);

          const subGain = ctx.createGain();
          subGain.gain.value = 0.22;

          osc.connect(amGain);
          sub.connect(subGain);
          subGain.connect(amGain);
          amGain.connect(outGain);
          outGain.connect(ctx.destination);

          osc.start(t0);
          sub.start(t0);
          lfo.start(t0);
          osc.stop(t0 + c.dur + 0.02);
          sub.stop(t0 + c.dur + 0.02);
          lfo.stop(t0 + c.dur + 0.02);

          playOrganicBreath(ctx, t0, c.dur * 0.75, 580, 0.02, 2.0);
        });
        break;
      }

      case 'coruja': {
        // Piado aveludado noturno ("U-huu... u-huuuu") com sopro suave tipo flauta de madeira
        const hoots = [
          { start: 0.0, dur: 0.17, f0: 360 * pv, f1: 328 * pv },
          { start: 0.26, dur: 0.44, f0: 350 * pv, f1: 282 * pv },
        ];
        hoots.forEach((h) => {
          const t0 = now + h.start;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(h.f0, t0);
          osc.frequency.exponentialRampToValueAtTime(h.f1, t0 + h.dur);

          filter.type = 'lowpass';
          filter.frequency.value = 900;

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.15, t0 + 0.045);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + h.dur);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + h.dur + 0.02);

          playOrganicBreath(ctx, t0, h.dur * 0.85, 520, 0.026, 2.5);
        });
        break;
      }

      case 'patinho': {
        // "Quá-quá!" natural com ressonância nasal de bico e tremolo orgânico de garganta
        [0.0, 0.2].forEach((offset, idx) => {
          const t0 = now + offset;
          const dur = idx === 0 ? 0.15 : 0.19;
          const osc = ctx.createOscillator();
          const filter1 = ctx.createBiquadFilter();
          const filter2 = ctx.createBiquadFilter();
          const am = ctx.createGain();
          const lfo = ctx.createOscillator();
          const lfoGain = ctx.createGain();
          const gain = ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime((idx === 0 ? 255 : 240) * pv, t0);
          osc.frequency.exponentialRampToValueAtTime(168 * pv, t0 + dur);

          filter1.type = 'bandpass';
          filter1.frequency.setValueAtTime(1320 * pv, t0);
          filter1.frequency.exponentialRampToValueAtTime(640 * pv, t0 + dur);
          filter1.Q.value = 3.8;

          filter2.type = 'lowpass';
          filter2.frequency.value = 2100;

          am.gain.value = 0.82;
          lfo.frequency.value = 36;
          lfoGain.gain.value = 0.18;
          lfo.connect(lfoGain);
          lfoGain.connect(am.gain);

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.17, t0 + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

          osc.connect(filter1);
          filter1.connect(filter2);
          filter2.connect(am);
          am.connect(gain);
          gain.connect(ctx.destination);

          osc.start(t0);
          lfo.start(t0);
          osc.stop(t0 + dur + 0.02);
          lfo.stop(t0 + dur + 0.02);

          playOrganicBreath(ctx, t0, dur * 0.7, 1100, 0.03, 2.4);
        });
        break;
      }

      case 'pinguim': {
        // Chamado nasal natural de pinguim ("Guá-guá!") quente e expressivo (sem onda quadrada robótica)
        [
          { start: 0.0, dur: 0.15, f0: 360 * pv, f1: 430 * pv, f2: 330 * pv },
          { start: 0.2, dur: 0.22, f0: 390 * pv, f1: 495 * pv, f2: 345 * pv },
        ].forEach((n) => {
          const t0 = now + n.start;
          const oscA = ctx.createOscillator();
          const oscB = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const warmth = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          oscA.type = 'sawtooth';
          oscB.type = 'triangle';
          oscA.frequency.setValueAtTime(n.f0, t0);
          oscA.frequency.exponentialRampToValueAtTime(n.f1, t0 + n.dur * 0.42);
          oscA.frequency.exponentialRampToValueAtTime(n.f2, t0 + n.dur);

          oscB.frequency.setValueAtTime(n.f0 * 0.99, t0);
          oscB.frequency.exponentialRampToValueAtTime(n.f1 * 0.99, t0 + n.dur * 0.42);
          oscB.frequency.exponentialRampToValueAtTime(n.f2 * 0.99, t0 + n.dur);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(920 * pv, t0);
          filter.frequency.exponentialRampToValueAtTime(1180 * pv, t0 + n.dur * 0.45);
          filter.frequency.exponentialRampToValueAtTime(760 * pv, t0 + n.dur);
          filter.Q.value = 3.1;

          warmth.type = 'lowpass';
          warmth.frequency.value = 1850;

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.15, t0 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.dur);

          oscA.connect(filter);
          oscB.connect(filter);
          filter.connect(warmth);
          warmth.connect(gain);
          gain.connect(ctx.destination);

          oscA.start(t0);
          oscB.start(t0);
          oscA.stop(t0 + n.dur + 0.02);
          oscB.stop(t0 + n.dur + 0.02);

          playOrganicBreath(ctx, t0, n.dur * 0.8, 980, 0.032, 2.3);
        });
        break;
      }

      case 'calopsita': {
        // Assobio doce e alegre ("Fiu-fiuu!") com sopro delicado e trinado leve
        const osc1 = ctx.createOscillator();
        const g1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(1620 * pv, now);
        osc1.frequency.exponentialRampToValueAtTime(2440 * pv, now + 0.13);
        g1.gain.setValueAtTime(0.001, now);
        g1.gain.linearRampToValueAtTime(0.115, now + 0.018);
        g1.gain.exponentialRampToValueAtTime(0.001, now + 0.145);
        osc1.connect(g1);
        g1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.16);
        playOrganicBreath(ctx, now, 0.11, 2100 * pv, 0.022, 4.5);

        const t2 = now + 0.185;
        const osc2 = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const g2 = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(1520 * pv, t2);
        osc2.frequency.exponentialRampToValueAtTime(2660 * pv, t2 + 0.12);
        osc2.frequency.exponentialRampToValueAtTime(2120 * pv, t2 + 0.29);

        lfo.frequency.value = 26;
        lfoGain.gain.value = 62;
        lfo.connect(lfoGain);
        lfoGain.connect(osc2.frequency);

        g2.gain.setValueAtTime(0.001, t2);
        g2.gain.linearRampToValueAtTime(0.12, t2 + 0.018);
        g2.gain.exponentialRampToValueAtTime(0.001, t2 + 0.3);

        osc2.connect(g2);
        g2.connect(ctx.destination);
        osc2.start(t2);
        lfo.start(t2);
        osc2.stop(t2 + 0.32);
        lfo.stop(t2 + 0.32);
        playOrganicBreath(ctx, t2, 0.2, 2350 * pv, 0.022, 4.5);
        break;
      }

      case 'arara': {
        // Grasnado tropical natural ("Crá-crá!") com duplo formante e textura de garganta
        [0.0, 0.23].forEach((offset, idx) => {
          const t0 = now + offset;
          const dur = idx === 0 ? 0.18 : 0.21;
          const oscA = ctx.createOscillator();
          const oscB = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const lp = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          oscA.type = 'sawtooth';
          oscB.type = 'sawtooth';
          oscA.frequency.setValueAtTime(580 * pv, t0);
          oscA.frequency.exponentialRampToValueAtTime(435 * pv, t0 + dur);
          oscB.frequency.setValueAtTime(638 * pv, t0);
          oscB.frequency.exponentialRampToValueAtTime(478 * pv, t0 + dur);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1650 * pv, t0);
          filter.frequency.exponentialRampToValueAtTime(1280 * pv, t0 + dur);
          filter.Q.value = 2.2;

          lp.type = 'lowpass';
          lp.frequency.value = 2800;

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.105, t0 + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

          oscA.connect(filter);
          oscB.connect(filter);
          filter.connect(lp);
          lp.connect(gain);
          gain.connect(ctx.destination);
          oscA.start(t0);
          oscB.start(t0);
          oscA.stop(t0 + dur + 0.02);
          oscB.stop(t0 + dur + 0.02);

          playOrganicBreath(ctx, t0, dur, 1780 * pv, 0.055, 2.4);
        });
        break;
      }

      case 'tucano': {
        // Estalo de bico amadeirado + coaxo curto de floresta ("Tróc-tróc-tróc!")
        [0.0, 0.115, 0.23].forEach((offset, idx) => {
          const t0 = now + offset;
          const freq = (idx === 1 ? 860 : 730) * pv;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t0);
          osc.frequency.exponentialRampToValueAtTime(220 * pv, t0 + 0.06);

          filter.type = 'bandpass';
          filter.frequency.value = freq * 1.1;
          filter.Q.value = 2.0;

          gain.gain.setValueAtTime(0.17, t0);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.068);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.075);

          playOrganicBreath(ctx, t0, 0.045, freq * 1.35, 0.085, 4.4);
        });
        break;
      }

      case 'flamingo': {
        // Grasnado nasal suave e ressonante de ave aquática ("Gón-gón!")
        [0.0, 0.21].forEach((offset, idx) => {
          const t0 = now + offset;
          const dur = idx === 0 ? 0.16 : 0.2;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const lp = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime((idx === 0 ? 315 : 340) * pv, t0);
          osc.frequency.exponentialRampToValueAtTime(260 * pv, t0 + dur);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(840 * pv, t0);
          filter.frequency.exponentialRampToValueAtTime(710 * pv, t0 + dur);
          filter.Q.value = 4.2;

          lp.type = 'lowpass';
          lp.frequency.value = 1800;

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.155, t0 + 0.022);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

          osc.connect(filter);
          filter.connect(lp);
          lp.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + dur + 0.02);

          playOrganicBreath(ctx, t0, dur * 0.75, 920, 0.028, 2.5);
        });
        break;
      }

      case 'beija-flor': {
        // Zumbido orgânico de asas rápidas + pios miudinhos cristalinos ("Zumm-piu!")
        [0.02, 0.1, 0.18].forEach((offset, idx) => {
          const t0 = now + offset;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          const base = (idx === 1 ? 3350 : 3050) * pv;
          osc.frequency.setValueAtTime(base, t0);
          osc.frequency.exponentialRampToValueAtTime(base * 1.32, t0 + 0.022);
          osc.frequency.exponentialRampToValueAtTime(base * 0.92, t0 + 0.052);

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.082, t0 + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.058);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.065);
        });

        // Bater rápido de asas (zumbido aveludado filtrado)
        const hum = ctx.createOscillator();
        const humFilter = ctx.createBiquadFilter();
        const humAm = ctx.createGain();
        const humOut = ctx.createGain();
        const lfo = ctx.createOscillator();
        const lfoDepth = ctx.createGain();
        hum.type = 'triangle';
        hum.frequency.value = 132 * pv;
        humFilter.type = 'lowpass';
        humFilter.frequency.value = 340;
        humAm.gain.value = 0.62;
        lfo.frequency.value = 42;
        lfoDepth.gain.value = 0.38;
        lfo.connect(lfoDepth);
        lfoDepth.connect(humAm.gain);

        humOut.gain.setValueAtTime(0.001, now);
        humOut.gain.linearRampToValueAtTime(0.055, now + 0.04);
        humOut.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

        hum.connect(humFilter);
        humFilter.connect(humAm);
        humAm.connect(humOut);
        humOut.connect(ctx.destination);
        hum.start(now);
        lfo.start(now);
        hum.stop(now + 0.32);
        lfo.stop(now + 0.32);
        playOrganicBreath(ctx, now, 0.24, 520, 0.024, 1.8);
        break;
      }

      case 'papagaio': {
        // Voz alegre em 2 sílabas moduladas ("Lo-ro!") com formantes quentes
        [
          { start: 0.0, dur: 0.145, f0: 640 * pv, f1: 960 * pv, f2: 810 * pv },
          { start: 0.175, dur: 0.21, f0: 720 * pv, f1: 1180 * pv, f2: 870 * pv },
        ].forEach((s) => {
          const t0 = now + s.start;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const lp = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(s.f0, t0);
          osc.frequency.exponentialRampToValueAtTime(s.f1, t0 + s.dur * 0.45);
          osc.frequency.exponentialRampToValueAtTime(s.f2, t0 + s.dur);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1320 * pv, t0);
          filter.frequency.exponentialRampToValueAtTime(1840 * pv, t0 + s.dur * 0.5);
          filter.Q.value = 3.0;

          lp.type = 'lowpass';
          lp.frequency.value = 2600;

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.135, t0 + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + s.dur);

          osc.connect(filter);
          filter.connect(lp);
          lp.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + s.dur + 0.02);

          playOrganicBreath(ctx, t0, s.dur * 0.65, 1600, 0.028, 2.5);
        });
        break;
      }

      case 'pica-pau': {
        // Tamborilar rápido em tronco oco de árvore ("Tóc-tóc-tóc-tóc!")
        [0.0, 0.062, 0.124, 0.186, 0.248, 0.31].forEach((offset, idx) => {
          const t0 = now + offset;
          const baseFreq = (idx % 2 === 0 ? 1060 : 940) * pv;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(baseFreq, t0);
          osc.frequency.exponentialRampToValueAtTime(310 * pv, t0 + 0.036);

          gain.gain.setValueAtTime(0.155, t0);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.044);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.05);

          playOrganicBreath(ctx, t0, 0.028, baseFreq * 1.45, 0.1, 4.6);
        });
        break;
      }

      case 'pavao': {
        // Chamado teatral de pavão ("Pi-óóó!") com ressonância natural e vibrato
        const dur = 0.46;
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1580 * pv, now);
        osc.frequency.exponentialRampToValueAtTime(1820 * pv, now + 0.12);
        osc.frequency.exponentialRampToValueAtTime(720 * pv, now + dur);

        lfo.frequency.value = 16;
        lfoGain.gain.value = 36;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1950 * pv, now);
        filter.frequency.exponentialRampToValueAtTime(980 * pv, now + dur);
        filter.Q.value = 3.0;

        lp.type = 'lowpass';
        lp.frequency.value = 2800;

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.135, now + 0.032);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(filter);
        filter.connect(lp);
        lp.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        lfo.start(now);
        osc.stop(now + dur + 0.02);
        lfo.stop(now + dur + 0.02);

        playOrganicBreath(ctx, now, dur * 0.75, 1650 * pv, 0.032, 2.2);
        break;
      }

      case 'corvo': {
        // Grasnado grave e rouco duplo ("Cráá-cráá!") com textura orgânica de garganta
        [0.0, 0.25].forEach((offset, idx) => {
          const t0 = now + offset;
          const dur = idx === 0 ? 0.19 : 0.24;
          const oscA = ctx.createOscillator();
          const oscB = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const lp = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          oscA.type = 'sawtooth';
          oscB.type = 'sawtooth';
          oscA.frequency.setValueAtTime(305 * pv, t0);
          oscA.frequency.exponentialRampToValueAtTime(220 * pv, t0 + dur);
          oscB.frequency.setValueAtTime(338 * pv, t0);
          oscB.frequency.exponentialRampToValueAtTime(244 * pv, t0 + dur);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(890 * pv, t0);
          filter.Q.value = 2.2;

          lp.type = 'lowpass';
          lp.frequency.value = 2100;

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.13, t0 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

          oscA.connect(filter);
          oscB.connect(filter);
          filter.connect(lp);
          lp.connect(gain);
          gain.connect(ctx.destination);
          oscA.start(t0);
          oscB.start(t0);
          oscA.stop(t0 + dur + 0.02);
          oscB.stop(t0 + dur + 0.02);

          playOrganicBreath(ctx, t0, dur, 1080 * pv, 0.062, 2.3);
        });
        break;
      }

      case 'pardal':
      default: {
        // "Piu-piu!" natural de passarinho de quintal (3 trinados curtinhos e suaves)
        [0.0, 0.115, 0.225].forEach((offset, idx) => {
          const t0 = now + offset;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          const base = (idx === 1 ? 2480 : 2260) * pv;
          osc.frequency.setValueAtTime(base, t0);
          osc.frequency.exponentialRampToValueAtTime(base + 820 * pv, t0 + 0.036);
          osc.frequency.exponentialRampToValueAtTime(base + 160 * pv, t0 + 0.085);

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.1, t0 + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.1);

          playOrganicBreath(ctx, t0, 0.055, base + 400, 0.018, 4.5);
        });
        break;
      }
    }
  } catch {
    // ignore audio errors
  }
}

/**
 * 9. Tomate espatifando (ruído branco com passa-baixa rápido + pop grave úmido)
 */
export function playTomatoSplat(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const dur = 0.2;

    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, dur);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + dur);
    filter.Q.value = 3.2;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.19, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + dur + 0.01);

    // Pop grave úmido
    const pop = ctx.createOscillator();
    const popGain = ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(195, now);
    pop.frequency.exponentialRampToValueAtTime(52, now + 0.11);
    popGain.gain.setValueAtTime(0.17, now);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    pop.connect(popGain);
    popGain.connect(ctx.destination);
    pop.start(now);
    pop.stop(now + 0.13);

    // Mini respingo secundário
    const drip = ctx.createOscillator();
    const dripGain = ctx.createGain();
    drip.type = 'sine';
    drip.frequency.setValueAtTime(540, now + 0.065);
    drip.frequency.exponentialRampToValueAtTime(290, now + 0.13);
    dripGain.gain.setValueAtTime(0.065, now + 0.065);
    dripGain.gain.exponentialRampToValueAtTime(0.001, now + 0.135);
    drip.connect(dripGain);
    dripGain.connect(ctx.destination);
    drip.start(now + 0.065);
    drip.stop(now + 0.145);
  } catch {
    // ignore
  }
}

/**
 * 10. "Pof!" seco e leve de bolinha de papel batendo
 */
export function playPaperBonk(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(240, now);
    thud.frequency.exponentialRampToValueAtTime(105, now + 0.065);
    thudGain.gain.setValueAtTime(0.15, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    thud.connect(thudGain);
    thudGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.085);

    const crinkle = ctx.createBufferSource();
    crinkle.buffer = createNoiseBuffer(ctx, 0.065);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    filter.Q.value = 1.8;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.09, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    crinkle.connect(filter);
    filter.connect(cGain);
    cGain.connect(ctx.destination);
    crinkle.start(now);
    crinkle.stop(now + 0.07);
  } catch {
    // ignore
  }
}

/**
 * 11. Acorde curto, doce e brilhante ao receber uma florzinha
 */
export function playFlowerChime(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [659.25, 830.61, 987.77, 1318.51]; // E5, G#5, B5, E6
    notes.forEach((freq, i) => {
      const start = now + i * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.095, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  } catch {
    // ignore
  }
}

/**
 * 12. Dois golpes curtos e amadeirados de martelo de juiz ao clicar em "Protestar!"
 */
export function playGavelProtest(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    [0.0, 0.155].forEach((offset, idx) => {
      const t0 = now + offset;
      const pitchMult = idx === 0 ? 1.0 : 1.08;

      // Golpe grave de madeira
      const body = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(310 * pitchMult, t0);
      body.frequency.exponentialRampToValueAtTime(92, t0 + 0.085);

      bodyGain.gain.setValueAtTime(0.19, t0);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.095);

      body.connect(bodyGain);
      bodyGain.connect(ctx.destination);
      body.start(t0);
      body.stop(t0 + 0.105);

      // Estalo seco amadeirado
      const knock = ctx.createBufferSource();
      knock.buffer = createNoiseBuffer(ctx, 0.06);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 720 * pitchMult;
      filter.Q.value = 4.2;

      const kGain = ctx.createGain();
      kGain.gain.setValueAtTime(0.18, t0);
      kGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.06);

      knock.connect(filter);
      filter.connect(kGain);
      kGain.connect(ctx.destination);
      knock.start(t0);
      knock.stop(t0 + 0.065);
    });
  } catch {
    // ignore
  }
}

/**
 * 13. Pop/risadinha curta ao reagir a uma resposta na Mesa de Julgamento
 */
export function playBranchReact(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    [
      { start: 0.0, f0: 540, f1: 860, dur: 0.06 },
      { start: 0.065, f0: 760, f1: 1120, dur: 0.075 },
    ].forEach((p) => {
      const t0 = now + p.start;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.f0, t0);
      osc.frequency.exponentialRampToValueAtTime(p.f1, t0 + p.dur);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.1, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + p.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + p.dur + 0.015);
    });
  } catch {
    // ignore
  }
}

/**
 * 14. Áudio temático procedural ao abrir uma Rodada Especial:
 * - fast_wind: trovão grave + rajada de vento (~1.1s)
 * - golden_nest: harpa/sinos dourados em arpejo ascendente cristalino
 * - double_flock: batida dupla dramática estilo tambor de tensão
 * - forbidden_word / padrão: brisa rápida + acorde ascendente
 */
export function playSpecialRoundAlert(modifier?: RoundModifier): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;

    if (modifier === 'fast_wind') {
      // Trovão grave com ruído passa-baixa (~1.12s)
      const thunder = ctx.createBufferSource();
      thunder.buffer = createNoiseBuffer(ctx, 1.15);
      const tFilter = ctx.createBiquadFilter();
      tFilter.type = 'lowpass';
      tFilter.frequency.setValueAtTime(240, now);
      tFilter.frequency.exponentialRampToValueAtTime(62, now + 1.1);
      tFilter.Q.value = 1.4;

      const tGain = ctx.createGain();
      tGain.gain.setValueAtTime(0.001, now);
      tGain.gain.linearRampToValueAtTime(0.24, now + 0.05);
      tGain.gain.exponentialRampToValueAtTime(0.09, now + 0.35);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 1.12);

      thunder.connect(tFilter);
      tFilter.connect(tGain);
      tGain.connect(ctx.destination);
      thunder.start(now);
      thunder.stop(now + 1.16);

      // Sub-impacto inicial do raio
      const boom = ctx.createOscillator();
      const boomGain = ctx.createGain();
      boom.type = 'triangle';
      boom.frequency.setValueAtTime(98, now);
      boom.frequency.exponentialRampToValueAtTime(36, now + 0.42);
      boomGain.gain.setValueAtTime(0.001, now);
      boomGain.gain.linearRampToValueAtTime(0.18, now + 0.02);
      boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      boom.connect(boomGain);
      boomGain.connect(ctx.destination);
      boom.start(now);
      boom.stop(now + 0.46);

      // Rajada assobiante de vento
      const gust = ctx.createBufferSource();
      gust.buffer = createNoiseBuffer(ctx, 0.85);
      const gFilter = ctx.createBiquadFilter();
      gFilter.type = 'bandpass';
      gFilter.frequency.setValueAtTime(620, now + 0.06);
      gFilter.frequency.exponentialRampToValueAtTime(1850, now + 0.4);
      gFilter.frequency.exponentialRampToValueAtTime(740, now + 0.88);
      gFilter.Q.value = 3.2;

      const gGain = ctx.createGain();
      gGain.gain.setValueAtTime(0.001, now + 0.06);
      gGain.gain.linearRampToValueAtTime(0.09, now + 0.24);
      gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

      gust.connect(gFilter);
      gFilter.connect(gGain);
      gGain.connect(ctx.destination);
      gust.start(now + 0.06);
      gust.stop(now + 0.92);
      return;
    }

    if (modifier === 'golden_nest') {
      // Harpa / sinos dourados em arpejo cristalino ascendente (C5 - E5 - G5 - B5 - D6 - G6)
      const harpNotes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
      harpNotes.forEach((freq, i) => {
        const start = now + i * 0.062;
        const mainOsc = ctx.createOscillator();
        const shimmerOsc = ctx.createOscillator();
        const gain = ctx.createGain();
        const shimmerGain = ctx.createGain();

        mainOsc.type = 'sine';
        mainOsc.frequency.setValueAtTime(freq, start);
        shimmerOsc.type = 'triangle';
        shimmerOsc.frequency.setValueAtTime(freq * 2, start);

        const dur = i === harpNotes.length - 1 ? 0.62 : 0.42;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

        shimmerGain.gain.setValueAtTime(0.001, start);
        shimmerGain.gain.linearRampToValueAtTime(0.032, start + 0.01);
        shimmerGain.gain.exponentialRampToValueAtTime(0.001, start + dur * 0.72);

        mainOsc.connect(gain);
        gain.connect(ctx.destination);
        shimmerOsc.connect(shimmerGain);
        shimmerGain.connect(ctx.destination);

        mainOsc.start(start);
        mainOsc.stop(start + dur + 0.02);
        shimmerOsc.start(start);
        shimmerOsc.stop(start + dur * 0.75);
      });
      return;
    }

    if (modifier === 'double_flock') {
      // Batida dupla dramática estilo tambor de tensão (TUM... TUM!)
      const hits = [
        { offset: 0.0, f0: 132, f1: 44, peak: 0.24, dur: 0.24 },
        { offset: 0.22, f0: 152, f1: 48, peak: 0.28, dur: 0.36 },
      ];
      hits.forEach((hit) => {
        const t0 = now + hit.offset;
        const drum = ctx.createOscillator();
        const dGain = ctx.createGain();
        drum.type = 'triangle';
        drum.frequency.setValueAtTime(hit.f0, t0);
        drum.frequency.exponentialRampToValueAtTime(hit.f1, t0 + hit.dur);
        dGain.gain.setValueAtTime(0.001, t0);
        dGain.gain.linearRampToValueAtTime(hit.peak, t0 + 0.012);
        dGain.gain.exponentialRampToValueAtTime(0.001, t0 + hit.dur);
        drum.connect(dGain);
        dGain.connect(ctx.destination);
        drum.start(t0);
        drum.stop(t0 + hit.dur + 0.02);

        // Ataque percussivo de pele de tambor
        const snap = ctx.createBufferSource();
        snap.buffer = createNoiseBuffer(ctx, 0.07);
        const sFilter = ctx.createBiquadFilter();
        sFilter.type = 'lowpass';
        sFilter.frequency.value = 420;
        const sGain = ctx.createGain();
        sGain.gain.setValueAtTime(0.14, t0);
        sGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.065);
        snap.connect(sFilter);
        sFilter.connect(sGain);
        sGain.connect(ctx.destination);
        snap.start(t0);
        snap.stop(t0 + 0.07);
      });

      // Quinta grave de tensão na segunda batida
      [110, 164.81].forEach((freq) => {
        const t0 = now + 0.22;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t0);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 520;
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.065, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
        osc.connect(lp);
        lp.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.44);
      });
      return;
    }

    // Padrão / Bico Calado: brisa rápida + acorde ascendente brilhante
    const wind = ctx.createBufferSource();
    wind.buffer = createNoiseBuffer(ctx, 0.28);
    const wFilter = ctx.createBiquadFilter();
    wFilter.type = 'bandpass';
    wFilter.frequency.setValueAtTime(520, now);
    wFilter.frequency.exponentialRampToValueAtTime(2100, now + 0.26);
    wFilter.Q.value = 2.0;
    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.001, now);
    wGain.gain.linearRampToValueAtTime(0.08, now + 0.06);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    wind.connect(wFilter);
    wFilter.connect(wGain);
    wGain.connect(ctx.destination);
    wind.start(now);
    wind.stop(now + 0.3);

    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((freq, i) => {
      const start = now + 0.04 + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  } catch {
    // ignore
  }
}

/**
 * 15. Som leve e alegre quando um pássaro volta do jogador para o Ninho Central
 */
export function playReturnBirdChime(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [783.99, 987.77, 1174.66]; // G5, B5, D6
    notes.forEach((freq, i) => {
      const start = now + i * 0.048;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.105, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.28);
    });
  } catch {
    // ignore
  }
}

/**
 * 16. Sino dramático grave + acorde de tensão ao iniciar Voo de Desempate (Morte Súbita)
 */
export function playSuddenDeathBell(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const bellFreqs = [220, 329.63, 440, 659.25];
    bellFreqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.992, now + 0.85);

      const peak = i === 0 ? 0.14 : 0.065;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.9);
    });
  } catch {
    // ignore
  }
}

/**
 * 17. Som tátil curto ao sacudir um poleiro (varia conforme galho, gelo, água, cerca, flor ou pedra)
 */
export function playPerchShake(kind: PerchKind = 'branch'): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    if (kind === 'ice') {
      // Estalo cristalino de gelo rachando
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1950, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.065);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.085);
      return;
    }

    if (kind === 'lilypad') {
      // Splash suave na água
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.09);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(850, now);
      filter.frequency.exponentialRampToValueAtTime(1600, now + 0.08);
      filter.Q.value = 2.2;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.095);
      return;
    }

    // Galho / cerca / pedra / flor: rangido/estalo leve de madeira
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const base = kind === 'ledge' ? 260 : kind === 'flower' ? 520 : 340;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.62, now + 0.075);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  } catch {
    // ignore
  }
}

/**
 * 18. Pop firme quando o alvo clica no próprio poleiro para se segurar
 */
export function playPerchBrace(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.07);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  } catch {
    // ignore
  }
}

/**
 * 19. Tombo cômico (assobio descendente + baque fofo) quando alguém cai do poleiro
 */
export function playPerchTumble(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;

    // Assobio descendente de queda
    const whistle = ctx.createOscillator();
    const wGain = ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(980, now);
    whistle.frequency.exponentialRampToValueAtTime(210, now + 0.34);
    wGain.gain.setValueAtTime(0.001, now);
    wGain.gain.linearRampToValueAtTime(0.12, now + 0.02);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    whistle.connect(wGain);
    wGain.connect(ctx.destination);
    whistle.start(now);
    whistle.stop(now + 0.37);

    // Baque suave no final
    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(140, now + 0.31);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.48);
    tGain.gain.setValueAtTime(0.001, now + 0.31);
    tGain.gain.linearRampToValueAtTime(0.19, now + 0.325);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    thud.connect(tGain);
    tGain.connect(ctx.destination);
    thud.start(now + 0.31);
    thud.stop(now + 0.52);
  } catch {
    // ignore
  }
}

/**
 * 20. Risada/grasnado da Gaivota Ladrã ("Iáá-iá-iá!")
 */
export function playSeagullSquawk(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    [
      { start: 0.0, dur: 0.18, f0: 1420, f1: 1850, f2: 1120 },
      { start: 0.21, dur: 0.14, f0: 1320, f1: 1620, f2: 1020 },
      { start: 0.37, dur: 0.16, f0: 1220, f1: 1460, f2: 920 },
    ].forEach((n) => {
      const t0 = now + n.start;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.f0, t0);
      osc.frequency.exponentialRampToValueAtTime(n.f1, t0 + n.dur * 0.35);
      osc.frequency.exponentialRampToValueAtTime(n.f2, t0 + n.dur);
      filter.type = 'bandpass';
      filter.frequency.value = 1750;
      filter.Q.value = 2.8;
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.13, t0 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.02);
      playOrganicBreath(ctx, t0, n.dur * 0.7, 1900, 0.03, 2.2);
    });
  } catch {
    // ignore
  }
}

/**
 * 21. Acorde alegre e desafinado do Coro do Bando (quando 3+ jogadores cantam juntos)
 */
export function playChoirFanfare(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.04, t0 + 0.22);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.085, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.4);
    });
  } catch {
    // ignore
  }
}

/**
 * 22. Revelação teatral de máscaras / Ave Impostora (acorde de mistério -> surpresa!)
 */
export function playDisguiseReveal(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    [
      { start: 0.0, freq: 392, dur: 0.14 },
      { start: 0.13, freq: 466.16, dur: 0.14 },
      { start: 0.27, freq: 587.33, dur: 0.34 },
      { start: 0.27, freq: 783.99, dur: 0.34 },
    ].forEach((n) => {
      const t0 = now + n.start;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.11, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.02);
    });
  } catch {
    // ignore
  }
}

/**
 * 23. Efeito cômico de mola quando a carta do líder vira de ponta-cabeça (Susto do Último Lugar)
 */
export function playPrankFlip(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.34);
    lfo.frequency.value = 22;
    lfoGain.gain.value = 35;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.38);
    lfo.stop(now + 0.38);
  } catch {
    // ignore
  }
}

/**
 * 24. Brilho suave de "banho de flor" quando flores limpam a mancha de tomate
 */
export function playCleanseSparkle(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    [880, 1174.66, 1396.91, 1760].forEach((freq, idx) => {
      const t0 = now + idx * 0.04;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.08, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    });
  } catch {
    // ignore
  }
}
