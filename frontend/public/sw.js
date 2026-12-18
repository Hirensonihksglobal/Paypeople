const SHELL_CACHE = 'paypeople-shell-v1';
const ASSET_CACHE = 'paypeople-assets-v1';
const API_CACHE = 'paypeople-api-v1';

const SHELL_URLS = ['/', '/index.html', '/login', '/session-expired', '/paypeople-logo.png', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_URLS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const validCaches = new Set([SHELL_CACHE, ASSET_CACHE, API_CACHE]);
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (!validCaches.has(key)) {
            return caches.delete(key);
          }
          return null;
        })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'CLEAR_API_CACHE') {
    caches.delete(API_CACHE).catch(() => {});
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isSameOrigin = url.origin === self.location.origin;

  // 1. SPA HTML Navigations: Network-first, fall back seamlessly to cached index.html offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put('/index.html', clone)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cachedShell = await caches.match('/index.html');
          if (cachedShell) return cachedShell;
          const rootShell = await caches.match('/');
          return (
            rootShell ||
            new Response('<!doctype html><html><body><h2>Paypeople is offline</h2><p>Please check your connection and retry.</p></body></html>', {
              status: 503,
              headers: { 'Content-Type': 'text/html' },
            })
          );
        })
    );
    return;
  }

  // 2. Read-only API GET responses (never cache auth or health checks)
  if (url.pathname.startsWith('/api/v1/')) {
    if (url.pathname.startsWith('/api/v1/auth/')) {
      return;
    }
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.status === 200) {
            const clone = response.clone();
            caches.open(API_CACHE).then((cache) => cache.put(request, clone)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) {
            const headers = new Headers(cached.headers);
            headers.set('X-Paypeople-Offline-Cache', 'true');
            return new Response(cached.body, {
              status: cached.status,
              statusText: cached.statusText,
              headers,
            });
          }
          return new Response(
            JSON.stringify({
              success: false,
              error: {
                code: 'OFFLINE_UNAVAILABLE',
                message: 'You are offline and this data is not cached yet.',
              },
            }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json' },
            }
          );
        })
    );
    return;
  }

  // 3. Static JS/CSS/Image/Font assets: Cache-first with background revalidation
  if (
    isSameOrigin &&
    (url.pathname.startsWith('/assets/') ||
      /\.(js|css|png|jpg|jpeg|svg|webp|woff2|ico)$/i.test(url.pathname))
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const clone = response.clone();
              caches.open(ASSET_CACHE).then((cache) => cache.put(request, clone)).catch(() => {});
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});
