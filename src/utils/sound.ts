// Motor de áudio procedural leve usando Web Audio API
// Sem arquivos externos .mp3 e com proteção segura antes da primeira interação do usuário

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
