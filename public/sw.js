// Service Worker leve do Segue o Bando
// - Cache-first apenas para ilustrações estáticas (/art/*.webp e ícones PWA)
// - Network-first para navegação HTML (sempre entrega novas versões sem travar)
// - Ignora completamente chamadas externas (Supabase, Realtime, Google Fonts, etc.)

const ART_CACHE = 'segue-o-bando-art-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(ART_CACHE).then((cache) =>
      cache.addAll(['/pwa-192.png', '/art/bem-te-vi.webp']).catch(() => undefined)
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('segue-o-bando-') && k !== ART_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Só intercepta recursos do mesmo domínio
  if (url.origin !== self.location.origin) return;

  // Cache-first para artes em aquarela e ícones PWA
  if (
    url.pathname.startsWith('/art/') ||
    url.pathname === '/pwa-192.png' ||
    url.pathname === '/pwa-512.png' ||
    url.pathname === '/apple-touch-icon.png'
  ) {
    event.respondWith(
      caches.open(ART_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok) {
          cache.put(request, response.clone()).catch(() => undefined);
        }
        return response;
      })
    );
    return;
  }

  // Para o restante (HTML/JS/CSS), deixa a rede responder normalmente
});
