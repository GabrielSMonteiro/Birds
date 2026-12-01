import { useCallback, useEffect, useState } from 'react';

export type ThemePalette = 'blue' | 'pink' | 'green' | 'night';

export const THEME_ORDER: ThemePalette[] = ['blue', 'pink', 'green', 'night'];

const THEME_STORAGE_KEY = 'segue_o_bando_theme';
const THEME_EVENT_NAME = 'segue-o-bando-theme-change';

const THEME_META_COLOR: Record<ThemePalette, string> = {
  blue: '#F4F9FD',
  pink: '#FDF4F7',
  green: '#F3FAF5',
  night: '#1C2333',
};

function isValidTheme(val: string | null): val is ThemePalette {
  return val === 'blue' || val === 'pink' || val === 'green' || val === 'night';
}

export function getStoredThemePalette(): ThemePalette {
  if (typeof window === 'undefined') return 'blue';
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return isValidTheme(saved) ? saved : 'blue';
  } catch {
    return 'blue';
  }
}

export function applyThemePalette(theme: ThemePalette): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', THEME_META_COLOR[theme]);
  }
}

export function setThemePalette(theme: ThemePalette): void {
  applyThemePalette(theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<ThemePalette>(THEME_EVENT_NAME, { detail: theme }));
  }
}

// Aplica imediatamente ao importar o módulo para evitar flash de tema
if (typeof document !== 'undefined') {
  applyThemePalette(getStoredThemePalette());
}

export function useThemePalette() {
  const [theme, setThemeState] = useState<ThemePalette>(() => getStoredThemePalette());

  useEffect(() => {
    applyThemePalette(theme);
  }, [theme]);

  useEffect(() => {
    const handler = (e: Event) => {
      const next = (e as CustomEvent<ThemePalette>).detail ?? getStoredThemePalette();
      setThemeState(next);
    };
    window.addEventListener(THEME_EVENT_NAME, handler);
    return () => window.removeEventListener(THEME_EVENT_NAME, handler);
  }, []);

  const toggleTheme = useCallback(() => {
    const idx = THEME_ORDER.indexOf(theme);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    setThemePalette(next);
    setThemeState(next);
  }, [theme]);

  const selectTheme = useCallback((next: ThemePalette) => {
    setThemePalette(next);
    setThemeState(next);
  }, []);

  return {
    theme,
    toggleTheme,
    selectTheme,
  };
}
