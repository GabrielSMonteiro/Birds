// Motor de áudio procedural leve usando Web Audio API
// Sem arquivos externos .mp3 e com proteção segura antes da primeira interação do usuário

import type { BirdId } from '../components/birds/BirdAvatar';

export const BIRD_CALL_LABELS: Record<BirdId, string> = {
  'bem-te-vi': 'Bem-te-vi!',
  galo: 'Cocoricó!',
  pombo: 'Pruuu!',
  coruja: 'Hu-huu!',
  patinho: 'Quack!',
  pinguim: 'Noot!',
  calopsita: 'Fiu-fiu!',
  arara: 'Kráá!',
  tucano: 'Croc-croc!',
  flamingo: 'Honk!',
  'beija-flor': 'Tzip-tzip!',
  pardal: 'Piu-piu!',
  papagaio: 'Loro!',
  'pica-pau': 'Toc-toc-toc!',
  pavao: 'Piii-ó!',
  corvo: 'Crá-crá!',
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
 * 8. Canto exclusivo procedural de cada um dos 12 pássaros (Web Audio API pura)
 */
export function playBirdCall(birdId: BirdId): void {
  const ctx = canPlay();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    switch (birdId) {
      case 'bem-te-vi': {
        // Assobio melódico em 3 notas ("bem-te-víí!") com glissando final agudo
        const notes = [
          { start: 0.0, dur: 0.095, f0: 1520, f1: 1640, peak: 0.12 },
          { start: 0.12, dur: 0.09, f0: 1360, f1: 1440, peak: 0.11 },
          { start: 0.24, dur: 0.26, f0: 1750, f1: 2680, peak: 0.13 },
        ];
        notes.forEach((n, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          const t0 = now + n.start;
          osc.frequency.setValueAtTime(n.f0, t0);
          osc.frequency.exponentialRampToValueAtTime(n.f1, t0 + n.dur * (idx === 2 ? 0.65 : 1));
          if (idx === 2) {
            osc.frequency.exponentialRampToValueAtTime(2420, t0 + n.dur);
          }
          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(n.peak, t0 + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + n.dur + 0.02);
        });
        break;
      }

      case 'galo': {
        // "Co-co-ri-cóóó!" em 4 notas subindo e sustentando o agudo com vibrato
        const steps = [
          { start: 0.0, dur: 0.075, f0: 510, f1: 540, vibrato: false },
          { start: 0.095, dur: 0.075, f0: 660, f1: 700, vibrato: false },
          { start: 0.19, dur: 0.085, f0: 840, f1: 900, vibrato: false },
          { start: 0.29, dur: 0.42, f0: 1120, f1: 940, vibrato: true },
        ];
        steps.forEach((s) => {
          const t0 = now + s.start;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(s.f0, t0);
          osc.frequency.exponentialRampToValueAtTime(s.f1, t0 + s.dur);

          if (s.vibrato) {
            const lfo = ctx.createOscillator();
            const lfoGain = ctx.createGain();
            lfo.frequency.value = 24;
            lfoGain.gain.value = 34;
            lfo.connect(lfoGain);
            lfoGain.connect(osc.frequency);
            lfo.start(t0);
            lfo.stop(t0 + s.dur + 0.02);
          }

          filter.type = 'bandpass';
          filter.frequency.value = 1450;
          filter.Q.value = 2.4;

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.14, t0 + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + s.dur);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + s.dur + 0.02);
        });
        break;
      }

      case 'pombo': {
        // Arrulho grave vibrado ("pru-pru-pruuu") com modulação de amplitude
        const coos = [
          { start: 0.0, dur: 0.13, f0: 430, f1: 385 },
          { start: 0.16, dur: 0.13, f0: 455, f1: 395 },
          { start: 0.32, dur: 0.3, f0: 465, f1: 350 },
        ];
        coos.forEach((c) => {
          const t0 = now + c.start;
          const osc = ctx.createOscillator();
          const amGain = ctx.createGain();
          const outGain = ctx.createGain();
          const lfo = ctx.createOscillator();
          const lfoDepth = ctx.createGain();

          osc.type = 'sine';
          osc.frequency.setValueAtTime(c.f0, t0);
          osc.frequency.exponentialRampToValueAtTime(c.f1, t0 + c.dur);

          amGain.gain.value = 0.7;
          lfo.type = 'sine';
          lfo.frequency.value = 28;
          lfoDepth.gain.value = 0.3;
          lfo.connect(lfoDepth);
          lfoDepth.connect(amGain.gain);

          outGain.gain.setValueAtTime(0.001, t0);
          outGain.gain.linearRampToValueAtTime(0.15, t0 + 0.02);
          outGain.gain.exponentialRampToValueAtTime(0.001, t0 + c.dur);

          osc.connect(amGain);
          amGain.connect(outGain);
          outGain.connect(ctx.destination);
          osc.start(t0);
          lfo.start(t0);
          osc.stop(t0 + c.dur + 0.02);
          lfo.stop(t0 + c.dur + 0.02);
        });
        break;
      }

      case 'coruja': {
        // Piado oco tipo flauta grave em 2 tempos ("hu... huuuu")
        const hoots = [
          { start: 0.0, dur: 0.16, f0: 365, f1: 335 },
          { start: 0.25, dur: 0.4, f0: 355, f1: 295 },
        ];
        hoots.forEach((h) => {
          const t0 = now + h.start;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(h.f0, t0);
          osc.frequency.exponentialRampToValueAtTime(h.f1, t0 + h.dur);

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.15, t0 + 0.035);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + h.dur);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + h.dur + 0.02);
        });
        break;
      }

      case 'patinho': {
        // Dois "quack-quack" nasais com sawtooth + filtro bandpass varrendo frequência
        [0.0, 0.19].forEach((offset, idx) => {
          const t0 = now + offset;
          const dur = idx === 0 ? 0.14 : 0.17;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(245, t0);
          osc.frequency.exponentialRampToValueAtTime(175, t0 + dur);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1450, t0);
          filter.frequency.exponentialRampToValueAtTime(620, t0 + dur);
          filter.Q.value = 4.2;

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.18, t0 + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + dur + 0.02);
        });
        break;
      }

      case 'pinguim': {
        // Buzina fofa/esganiçada ("noot-noot!")
        [
          { start: 0.0, dur: 0.13, f0: 490, f1: 580, f2: 470 },
          { start: 0.17, dur: 0.18, f0: 540, f1: 660, f2: 510 },
        ].forEach((n) => {
          const t0 = now + n.start;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          osc.type = 'square';
          osc.frequency.setValueAtTime(n.f0, t0);
          osc.frequency.exponentialRampToValueAtTime(n.f1, t0 + n.dur * 0.45);
          osc.frequency.exponentialRampToValueAtTime(n.f2, t0 + n.dur);

          filter.type = 'bandpass';
          filter.frequency.value = 1180;
          filter.Q.value = 3.2;

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.13, t0 + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.dur);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + n.dur + 0.02);
        });
        break;
      }

      case 'calopsita': {
        // Assobio alegre em trinado rápido ("fiu-fiuu!")
        const osc1 = ctx.createOscillator();
        const g1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(1650, now);
        osc1.frequency.exponentialRampToValueAtTime(2480, now + 0.13);
        g1.gain.setValueAtTime(0.001, now);
        g1.gain.linearRampToValueAtTime(0.12, now + 0.015);
        g1.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc1.connect(g1);
        g1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.15);

        const t2 = now + 0.18;
        const osc2 = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const g2 = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(1550, t2);
        osc2.frequency.exponentialRampToValueAtTime(2720, t2 + 0.12);
        osc2.frequency.exponentialRampToValueAtTime(2150, t2 + 0.28);

        lfo.frequency.value = 30;
        lfoGain.gain.value = 85;
        lfo.connect(lfoGain);
        lfoGain.connect(osc2.frequency);

        g2.gain.setValueAtTime(0.001, t2);
        g2.gain.linearRampToValueAtTime(0.12, t2 + 0.015);
        g2.gain.exponentialRampToValueAtTime(0.001, t2 + 0.29);

        osc2.connect(g2);
        g2.connect(ctx.destination);
        osc2.start(t2);
        lfo.start(t2);
        osc2.stop(t2 + 0.31);
        lfo.stop(t2 + 0.31);
        break;
      }

      case 'arara': {
        // Grasnado tropical áspero ("kráá-kráá!") com leve ruído filtrado
        [0.0, 0.22].forEach((offset) => {
          const t0 = now + offset;
          const dur = 0.18;
          const oscA = ctx.createOscillator();
          const oscB = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          oscA.type = 'sawtooth';
          oscB.type = 'sawtooth';
          oscA.frequency.setValueAtTime(610, t0);
          oscA.frequency.exponentialRampToValueAtTime(460, t0 + dur);
          oscB.frequency.setValueAtTime(675, t0);
          oscB.frequency.exponentialRampToValueAtTime(510, t0 + dur);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1750, t0);
          filter.Q.value = 2.0;

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.1, t0 + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

          oscA.connect(filter);
          oscB.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          oscA.start(t0);
          oscB.start(t0);
          oscA.stop(t0 + dur + 0.02);
          oscB.stop(t0 + dur + 0.02);

          // Textura áspera de ruído filtrado
          const noise = ctx.createBufferSource();
          noise.buffer = createNoiseBuffer(ctx, dur);
          const nFilter = ctx.createBiquadFilter();
          nFilter.type = 'bandpass';
          nFilter.frequency.value = 1900;
          nFilter.Q.value = 2.6;
          const nGain = ctx.createGain();
          nGain.gain.setValueAtTime(0.055, t0);
          nGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
          noise.connect(nFilter);
          nFilter.connect(nGain);
          nGain.connect(ctx.destination);
          noise.start(t0);
          noise.stop(t0 + dur + 0.01);
        });
        break;
      }

      case 'tucano': {
        // Estalo amadeirado ritmado ("croc-croc-croc")
        [0.0, 0.11, 0.22].forEach((offset, idx) => {
          const t0 = now + offset;
          const freq = idx === 1 ? 920 : 780;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t0);
          osc.frequency.exponentialRampToValueAtTime(260, t0 + 0.055);

          gain.gain.setValueAtTime(0.16, t0);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.06);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.07);

          const noise = ctx.createBufferSource();
          noise.buffer = createNoiseBuffer(ctx, 0.04);
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.value = freq * 1.4;
          filter.Q.value = 5.0;
          const nGain = ctx.createGain();
          nGain.gain.setValueAtTime(0.09, t0);
          nGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.04);
          noise.connect(filter);
          filter.connect(nGain);
          nGain.connect(ctx.destination);
          noise.start(t0);
          noise.stop(t0 + 0.045);
        });
        break;
      }

      case 'flamingo': {
        // Grasnado nasal duplo estilo ganso suave ("honk-honk!")
        [0.0, 0.2].forEach((offset, idx) => {
          const t0 = now + offset;
          const dur = idx === 0 ? 0.15 : 0.18;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(idx === 0 ? 330 : 355, t0);
          osc.frequency.exponentialRampToValueAtTime(280, t0 + dur);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(880, t0);
          filter.Q.value = 4.6;

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.16, t0 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + dur + 0.02);
        });
        break;
      }

      case 'beija-flor': {
        // "Tzip-tzip-tzip" super agudo e rapidinho + leve zumbido de asa
        [0.0, 0.08, 0.16].forEach((offset) => {
          const t0 = now + offset;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(3100, t0);
          osc.frequency.exponentialRampToValueAtTime(4250, t0 + 0.025);
          osc.frequency.exponentialRampToValueAtTime(2850, t0 + 0.055);

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.09, t0 + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.06);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.065);
        });

        // Zumbido delicado de asas
        const hum = ctx.createOscillator();
        const humAm = ctx.createGain();
        const humOut = ctx.createGain();
        const lfo = ctx.createOscillator();
        const lfoDepth = ctx.createGain();
        hum.type = 'triangle';
        hum.frequency.value = 148;
        humAm.gain.value = 0.6;
        lfo.frequency.value = 38;
        lfoDepth.gain.value = 0.4;
        lfo.connect(lfoDepth);
        lfoDepth.connect(humAm.gain);

        humOut.gain.setValueAtTime(0.001, now);
        humOut.gain.linearRampToValueAtTime(0.045, now + 0.04);
        humOut.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

        hum.connect(humAm);
        humAm.connect(humOut);
        humOut.connect(ctx.destination);
        hum.start(now);
        lfo.start(now);
        hum.stop(now + 0.3);
        lfo.stop(now + 0.3);
        break;
      }

      case 'papagaio': {
        // Som alegre em 2 sílabas moduladas ("Lo-ro!")
        [
          { start: 0.0, dur: 0.14, f0: 680, f1: 1020, f2: 860 },
          { start: 0.17, dur: 0.2, f0: 760, f1: 1240, f2: 920 },
        ].forEach((s) => {
          const t0 = now + s.start;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(s.f0, t0);
          osc.frequency.exponentialRampToValueAtTime(s.f1, t0 + s.dur * 0.45);
          osc.frequency.exponentialRampToValueAtTime(s.f2, t0 + s.dur);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1400, t0);
          filter.frequency.exponentialRampToValueAtTime(1950, t0 + s.dur * 0.5);
          filter.Q.value = 3.2;

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.14, t0 + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + s.dur);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + s.dur + 0.02);
        });
        break;
      }

      case 'pica-pau': {
        // Sequência rápida de batidas amadeiradas na árvore ("Toc-toc-toc!")
        [0.0, 0.068, 0.136, 0.204, 0.272].forEach((offset, idx) => {
          const t0 = now + offset;
          const baseFreq = idx % 2 === 0 ? 1120 : 980;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(baseFreq, t0);
          osc.frequency.exponentialRampToValueAtTime(340, t0 + 0.036);

          gain.gain.setValueAtTime(0.16, t0);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.042);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.048);

          const noise = ctx.createBufferSource();
          noise.buffer = createNoiseBuffer(ctx, 0.025);
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.value = baseFreq * 1.5;
          filter.Q.value = 4.5;
          const nGain = ctx.createGain();
          nGain.gain.setValueAtTime(0.1, t0);
          nGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.025);
          noise.connect(filter);
          filter.connect(nGain);
          nGain.connect(ctx.destination);
          noise.start(t0);
          noise.stop(t0 + 0.03);
        });
        break;
      }

      case 'pavao': {
        // Chamado agudo e teatral descendente ("Piii-ó!") com vibrato expressivo
        const dur = 0.44;
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1680, now);
        osc.frequency.exponentialRampToValueAtTime(1920, now + 0.12);
        osc.frequency.exponentialRampToValueAtTime(760, now + dur);

        lfo.frequency.value = 18;
        lfoGain.gain.value = 42;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(2100, now);
        filter.frequency.exponentialRampToValueAtTime(1050, now + dur);
        filter.Q.value = 3.0;

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        lfo.start(now);
        osc.stop(now + dur + 0.02);
        lfo.stop(now + dur + 0.02);
        break;
      }

      case 'corvo': {
        // Grasnado grave e rouco duplo ("Crá-crá!")
        [0.0, 0.24].forEach((offset, idx) => {
          const t0 = now + offset;
          const dur = idx === 0 ? 0.18 : 0.22;
          const oscA = ctx.createOscillator();
          const oscB = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          oscA.type = 'sawtooth';
          oscB.type = 'sawtooth';
          oscA.frequency.setValueAtTime(320, t0);
          oscA.frequency.exponentialRampToValueAtTime(235, t0 + dur);
          oscB.frequency.setValueAtTime(352, t0);
          oscB.frequency.exponentialRampToValueAtTime(258, t0 + dur);

          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(940, t0);
          filter.Q.value = 2.1;

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.13, t0 + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

          oscA.connect(filter);
          oscB.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          oscA.start(t0);
          oscB.start(t0);
          oscA.stop(t0 + dur + 0.02);
          oscB.stop(t0 + dur + 0.02);

          const noise = ctx.createBufferSource();
          noise.buffer = createNoiseBuffer(ctx, dur);
          const nFilter = ctx.createBiquadFilter();
          nFilter.type = 'bandpass';
          nFilter.frequency.value = 1150;
          nFilter.Q.value = 2.4;
          const nGain = ctx.createGain();
          nGain.gain.setValueAtTime(0.065, t0);
          nGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
          noise.connect(nFilter);
          nFilter.connect(nGain);
          nGain.connect(ctx.destination);
          noise.start(t0);
          noise.stop(t0 + dur + 0.01);
        });
        break;
      }

      case 'pardal':
      default: {
        // "Piu-piu!" cristalino e curto
        [0.0, 0.12].forEach((offset, idx) => {
          const t0 = now + offset;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          const base = idx === 0 ? 2280 : 2460;
          osc.frequency.setValueAtTime(base, t0);
          osc.frequency.exponentialRampToValueAtTime(base + 920, t0 + 0.04);
          osc.frequency.exponentialRampToValueAtTime(base + 220, t0 + 0.09);

          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.linearRampToValueAtTime(0.11, t0 + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.095);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.11);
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
 * 14. Acorde dramático curto com sopro de vento ao abrir uma Rodada Especial
 */
export function playSpecialRoundAlert(): void {
  const ctx = canPlay();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;

    // Brisa rápida de abertura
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

    // Acorde ascendente brilhante (D5 - F#5 - A5 - D6)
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
