import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

export function registerPwaServiceWorker(isProd: boolean = import.meta.env.PROD): void {
  if (!isProd || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // ignora silenciosamente se bloqueado por modo privado ou navegador sem suporte
    });
  });
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

registerPwaServiceWorker();
