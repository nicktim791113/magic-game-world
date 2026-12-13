/* === Magic Fruit Splash Breaker - Service Worker === */
/* 改版時記得把 CACHE_VERSION 升號，強制更新快取。 */
const CACHE_PREFIX = `magic-game-world:fruit-breaker:${self.registration.scope}:`;
const CACHE_VERSION = `${CACHE_PREFIX}1`;
const PRECACHE = [
  './',
  './index.html',
  './style.css',
  './manifest.json',
  './js/game.js',
  './js/editor.js',
  './js/shop.js',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  const cache = caches.open(CACHE_VERSION);
  const update = cache.then(async (current) => {
    const response = await fetch(request);
    if (response.status === 200 && response.type === 'basic') {
      await current.put(request, response.clone()).catch(() => {});
    }
    return response;
  });
  event.waitUntil(update.catch(() => {}));
  event.respondWith(cache.then(async (current) => {
    const cached = await current.match(request);
    if (cached) return cached;
    try {
      return await update;
    } catch (error) {
      const fallback = request.mode === 'navigate' && await current.match('./index.html');
      return fallback || Response.error();
    }
  }));
});
