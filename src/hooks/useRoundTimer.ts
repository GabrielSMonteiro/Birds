import { useEffect, useState } from 'react';

export interface RoundTimerState {
  secondsLeft: number;
  progress: number; // 0 a 100
  isUrgent: boolean;
  isExpired: boolean;
}

function computeTimerState(endsAt: string | null, totalSeconds: number): RoundTimerState {
  const safeTotal = Math.max(1, totalSeconds);

  if (!endsAt) {
    return {
      secondsLeft: safeTotal,
      progress: 100,
      isUrgent: safeTotal <= 10,
      isExpired: false,
    };
  }

  const endMs = new Date(endsAt).getTime();
  if (Number.isNaN(endMs)) {
    return {
      secondsLeft: safeTotal,
      progress: 100,
      isUrgent: safeTotal <= 10,
      isExpired: false,
    };
  }

  const remainingMs = Math.max(0, endMs - Date.now());
  const secondsLeft = Math.ceil(remainingMs / 1000);
  const progress = Math.min(100, Math.max(0, (remainingMs / (safeTotal * 1000)) * 100));

  return {
    secondsLeft,
    progress,
    isUrgent: secondsLeft <= 10,
    isExpired: remainingMs <= 0,
  };
}

/**
 * Cronômetro sincronizado via timestamp `endsAt` do servidor/banco.
 * Recalcula a cada 200ms usando `Date.now()` para não dessincronizar quando a aba fica em segundo plano.
 */
export function useRoundTimer(
  endsAt: string | null,
  totalSeconds: number
): RoundTimerState {
  const [state, setState] = useState<RoundTimerState>(() =>
    computeTimerState(endsAt, totalSeconds)
  );

  useEffect(() => {
    const update = () => {
      setState(computeTimerState(endsAt, totalSeconds));
    };

    update();
    if (!endsAt) return;

    const intervalId = window.setInterval(update, 200);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        update();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [endsAt, totalSeconds]);

  return state;
}
