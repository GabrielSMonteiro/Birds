import { isSoundMuted, subscribeSoundMute } from './sound';

export type AmbientMood = 'calm' | 'answering' | 'urgent';

const AMBIENT_STORAGE_KEY = 'segue_o_bando_ambient_music';
const AMBIENT_EVENT = 'segue-o-bando-ambient-change';

// Escala pentatônica maior suave (C4, D4, E4, G4, A4, C5, D5, E5)
const PENTATONIC_CALM = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
const PENTATONIC_PULSE = [261.63, 329.63, 392.0, 440.0, 523.25];

let ambientCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let stepTimer: number | null = null;
let isRunning = false;
let currentMood: AmbientMood = 'calm';
let stepIndex = 0;

export function isAmbientEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(AMBIENT_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAmbientEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AMBIENT_STORAGE_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
  if (!enabled) {
    stopAmbientAudio();
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AMBIENT_EVENT));
  }
}

export function toggleAmbientEnabled(): boolean {
  const next = !isAmbientEnabled();
  setAmbientEnabled(next);
  return next;
}

export function subscribeAmbientChange(listener: (enabled: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener(isAmbientEnabled());
  window.addEventListener(AMBIENT_EVENT, handler);
  return () => window.removeEventListener(AMBIENT_EVENT, handler);
}

function getAmbientContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!ambientCtx || ambientCtx.state === 'closed') {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      ambientCtx = new Ctx();
      masterGain = ambientCtx.createGain();
      masterGain.gain.value = 0.001;
      masterGain.connect(ambientCtx.destination);
    }
    if (ambientCtx.state === 'suspended') {
      ambientCtx.resume().catch(() => undefined);
    }
    return ambientCtx;
  } catch {
    return null;
  }
}

function playKalimbaNote(ctx: AudioContext, dest: AudioNode, freq: number, volume: number, dur: number): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const gain = ctx.createGain();
  const overGain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);

  overtone.type = 'triangle';
  overtone.frequency.setValueAtTime(freq * 2, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  overGain.gain.setValueAtTime(0.0001, now);
  overGain.gain.linearRampToValueAtTime(volume * 0.22, now + 0.01);
  overGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.45);

  osc.connect(gain);
  overtone.connect(overGain);
  overGain.connect(gain);
  gain.connect(dest);

  osc.start(now);
  overtone.start(now);
  osc.stop(now + dur + 0.03);
  overtone.stop(now + dur + 0.03);
}

function playSoftWoodPulse(ctx: AudioContext, dest: AudioNode, accent: boolean): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(accent ? 540 : 390, now);
  osc.frequency.exponentialRampToValueAtTime(accent ? 210 : 170, now + 0.045);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(accent ? 0.038 : 0.022, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(now);
  osc.stop(now + 0.065);
}

function playDistantBirdChirp(ctx: AudioContext, dest: AudioNode): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  const base = 1850 + Math.random() * 450;
  osc.frequency.setValueAtTime(base, now);
  osc.frequency.exponentialRampToValueAtTime(base * 1.24, now + 0.07);
  osc.frequency.exponentialRampToValueAtTime(base * 1.05, now + 0.16);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.014, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(now);
  osc.stop(now + 0.2);
}

function scheduleNextStep(): void {
  if (!isRunning) return;
  if (isSoundMuted() || !isAmbientEnabled()) {
    stopAmbientAudio();
    return;
  }

  const ctx = getAmbientContext();
  if (!ctx || !masterGain) return;

  try {
    if (ctx.state === 'running') {
      masterGain.gain.setTargetAtTime(1.0, ctx.currentTime, 0.12);

      if (currentMood === 'calm') {
        // Melodia kalimba orgânica e bem esparsa
        const idx = (stepIndex * 3 + Math.floor(Math.random() * 2)) % PENTATONIC_CALM.length;
        playKalimbaNote(ctx, masterGain, PENTATONIC_CALM[idx], 0.03, 0.95);
        if (stepIndex % 7 === 4) {
          playDistantBirdChirp(ctx, masterGain);
        }
      } else if (currentMood === 'answering') {
        // Pulso leve de madeira + nota suave a cada 2 batidas
        const accent = stepIndex % 4 === 0;
        playSoftWoodPulse(ctx, masterGain, accent);
        if (stepIndex % 2 === 0) {
          const idx = Math.floor(stepIndex / 2) % PENTATONIC_PULSE.length;
          playKalimbaNote(ctx, masterGain, PENTATONIC_PULSE[idx], 0.026, 0.55);
        }
      } else {
        // Urgent (últimos 10s): pulso mais rápido com leve tensão ascendente
        const accent = stepIndex % 2 === 0;
        playSoftWoodPulse(ctx, masterGain, accent);
        if (accent) {
          const note = stepIndex % 4 === 0 ? 523.25 : 587.33;
          playKalimbaNote(ctx, masterGain, note, 0.028, 0.28);
        }
      }
      stepIndex += 1;
    }
  } catch {
    // ignore Web Audio errors
  }

  const delayMs =
    currentMood === 'urgent'
      ? 290
      : currentMood === 'answering'
      ? 520
      : 980 + Math.floor(Math.random() * 420);

  stepTimer = window.setTimeout(scheduleNextStep, delayMs);
}

export function startAmbientAudio(mood: AmbientMood = 'calm'): void {
  currentMood = mood;
  if (typeof window === 'undefined' || isSoundMuted() || !isAmbientEnabled()) return;

  const ctx = getAmbientContext();
  if (!ctx) return;

  if (!isRunning) {
    isRunning = true;
    stepIndex = 0;
    scheduleNextStep();
  }
}

export function setAmbientMood(mood: AmbientMood): void {
  if (currentMood === mood) return;
  currentMood = mood;
  if (isRunning && stepTimer !== null) {
    window.clearTimeout(stepTimer);
    stepTimer = window.setTimeout(scheduleNextStep, 120);
  }
}

export function stopAmbientAudio(): void {
  isRunning = false;
  if (stepTimer !== null) {
    window.clearTimeout(stepTimer);
    stepTimer = null;
  }
  if (ambientCtx && masterGain && ambientCtx.state === 'running') {
    try {
      masterGain.gain.setTargetAtTime(0.0001, ambientCtx.currentTime, 0.08);
    } catch {
      // ignore
    }
  }
}

if (typeof window !== 'undefined') {
  subscribeSoundMute((muted) => {
    if (muted) {
      stopAmbientAudio();
    } else if (isAmbientEnabled() && isRunning) {
      scheduleNextStep();
    }
  });
}
