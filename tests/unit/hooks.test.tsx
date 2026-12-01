import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useRoundTimer } from '../../src/hooks/useRoundTimer';
import {
  applyThemePalette,
  getStoredThemePalette,
  setThemePalette,
  useThemePalette,
} from '../../src/hooks/useThemePalette';

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe('Hooks — useRoundTimer e useThemePalette', () => {
  it('useRoundTimer lida com null, data inválida, contagem regressiva, visibilitychange e expiração', () => {
    vi.useFakeTimers();

    const { result, rerender } = renderHook(
      ({ endsAt, total }) => useRoundTimer(endsAt, total),
      { initialProps: { endsAt: null as string | null, total: 30 } }
    );
    expect(result.current.secondsLeft).toBe(30);
    expect(result.current.isExpired).toBe(false);

    // Data inválida
    rerender({ endsAt: 'invalid-date', total: 20 });
    expect(result.current.secondsLeft).toBe(20);

    // Data futura (5s) -> urgente -> expira
    const endsAt = new Date(Date.now() + 5000).toISOString();
    rerender({ endsAt, total: 30 });
    expect(result.current.isUrgent).toBe(true);

    act(() => {
      vi.advanceTimersByTime(600);
      document.dispatchEvent(new Event('visibilitychange'));
    });

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(result.current.isExpired).toBe(true);
    expect(result.current.secondsLeft).toBe(0);
  });

  it('useThemePalette persiste tema, alterna com toggleTheme, atualiza meta theme-color e trata erros de storage', () => {
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);

    setThemePalette('pink');
    expect(getStoredThemePalette()).toBe('pink');
    expect(meta.getAttribute('content')).toBe('#FDF4F7');

    const { result } = renderHook(() => useThemePalette());
    expect(result.current.theme).toBe('pink');

    act(() => {
      result.current.toggleTheme();
    });
    expect(result.current.theme).toBe('green');

    act(() => {
      result.current.selectTheme('night');
    });
    expect(result.current.theme).toBe('night');

    // Simula erro de localStorage
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(getStoredThemePalette()).toBe('blue');
    spy.mockRestore();

    applyThemePalette('blue');
    document.head.removeChild(meta);
  });
});
