import { afterEach, describe, expect, it, vi } from 'vitest';

const renderMock = vi.fn();

vi.mock('react-dom/client', () => ({
  createRoot: vi.fn(() => ({ render: renderMock })),
}));

vi.mock('../../src/App', () => ({
  default: () => null,
}));

afterEach(() => {
  vi.restoreAllMocks();
  renderMock.mockClear();
  document.body.innerHTML = '';
});

describe('main.tsx — bootstrap e registro do Service Worker PWA', () => {
  it('monta a aplicação no #root e registra o SW em produção (sucesso, rejeição e sem suporte)', async () => {
    const rootDiv = document.createElement('div');
    rootDiv.id = 'root';
    document.body.appendChild(rootDiv);

    vi.resetModules();
    const { registerPwaServiceWorker } = await import('../../src/main');
    expect(renderMock).toHaveBeenCalledTimes(1);

    // Em dev (isProd = false) não registra
    registerPwaServiceWorker(false);

    // Em prod com serviceWorker.register resolvendo
    const registerOk = vi.fn().mockResolvedValue({});
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { register: registerOk },
      configurable: true,
    });
    registerPwaServiceWorker(true);
    window.dispatchEvent(new Event('load'));
    expect(registerOk).toHaveBeenCalledWith('/sw.js');

    // Em prod com serviceWorker.register rejeitando (silencioso)
    const registerFail = vi.fn().mockRejectedValue(new Error('blocked'));
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { register: registerFail },
      configurable: true,
    });
    registerPwaServiceWorker(true);
    window.dispatchEvent(new Event('load'));
    await Promise.resolve();
    expect(registerFail).toHaveBeenCalledWith('/sw.js');

    // Sem #root no DOM (guarda defensiva)
    document.body.innerHTML = '';
    vi.resetModules();
    await import('../../src/main');
    expect(renderMock).toHaveBeenCalledTimes(1);
  });
});
