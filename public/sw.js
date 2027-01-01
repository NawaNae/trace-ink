const CACHE_NAME = 'trace-ink-v5';
const CORE_ASSETS = ['./', './index.html', './manifest.webmanifest', './favicon.svg', './icon-192.png', './icon-512.png', './nawa-hub.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isNav = req.mode === 'navigate' || req.destination === 'document';
  const fetchReq = isNav ? new Request(req, { cache: 'no-cache' }) : req;

  event.respondWith(
    fetch(fetchReq)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          if (isNav) {
            const textClone = res.clone();
            const cacheClone = res.clone();
            textClone
              .text()
              .then((html) => {
                // Never cache unbuilt dev index.html if a branch deploy ever slips through
                if (!html.includes('/src/main.tsx')) {
                  return caches.open(CACHE_NAME).then((cache) => cache.put(req, cacheClone));
                }
              })
              .catch(() => {});
          } else {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
