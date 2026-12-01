import { isSoundMuted, subscribeSoundMute } from './sound';

const NARRATOR_STORAGE_KEY = 'segue_o_bando_tv_narrator';
const NARRATOR_EVENT = 'segue-o-bando-narrator-change';

let cachedVoice: SpeechSynthesisVoice | null = null;
let voicesInitialized = false;

export function isNarratorSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

export function isNarratorEnabled(): boolean {
  if (!isNarratorSupported()) return false;
  try {
    return localStorage.getItem(NARRATOR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setNarratorEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(NARRATOR_STORAGE_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
  if (!enabled) {
    stopNarrator();
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(NARRATOR_EVENT));
  }
}

export function toggleNarratorEnabled(): boolean {
  const next = !isNarratorEnabled();
  setNarratorEnabled(next);
  return next;
}

export function subscribeNarratorChange(listener: (enabled: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener(isNarratorEnabled());
  window.addEventListener(NARRATOR_EVENT, handler);
  return () => window.removeEventListener(NARRATOR_EVENT, handler);
}

function pickBestPortugueseVoice(): SpeechSynthesisVoice | null {
  if (!isNarratorSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  // Prioriza vozes naturais brasileiras (Google / Microsoft / Apple Luciana / Francisca)
  const ptBr = voices.filter((v) => /pt[-_]BR/i.test(v.lang));
  if (ptBr.length > 0) {
    const preferred = ptBr.find((v) =>
      /google|microsoft|francisca|antonio|luciana|maria|natural/i.test(v.name)
    );
    return preferred ?? ptBr[0];
  }

  const anyPt = voices.find((v) => /^pt/i.test(v.lang));
  return anyPt ?? null;
}

function ensureVoicesLoaded(): void {
  if (!isNarratorSupported() || voicesInitialized) return;
  voicesInitialized = true;
  cachedVoice = pickBestPortugueseVoice();
  try {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      cachedVoice = pickBestPortugueseVoice();
    });
  } catch {
    // Safari antigo pode não suportar addEventListener em speechSynthesis
  }
}

export function stopNarrator(): void {
  if (!isNarratorSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

/**
 * Fala um texto curto em português brasileiro no Modo Telão,
 * cancelando qualquer fala anterior para nunca encavalar.
 */
export function speakNarrator(text: string): void {
  if (!text.trim() || !isNarratorSupported()) return;
  if (!isNarratorEnabled() || isSoundMuted()) return;

  ensureVoicesLoaded();
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    utterance.lang = 'pt-BR';
    utterance.rate = 1.03;
    utterance.pitch = 1.02;
    utterance.volume = 0.95;

    const voice = cachedVoice ?? pickBestPortugueseVoice();
    if (voice) {
      cachedVoice = voice;
      utterance.voice = voice;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // ignora falhas de autoplay do navegador silenciosamente
  }
}

// Para imediatamente o narrador se o usuário ativar o Mudo geral
if (typeof window !== 'undefined') {
  subscribeSoundMute((muted) => {
    if (muted) stopNarrator();
  });
}
