// ============================================================
// Service Worker — 把遊戲資源快取起來，PWA 離線也能玩
// 改版時把 CACHE 版本號 +1，使用者打開就會抓到新檔
// ============================================================
const CACHE_PREFIX = `magic-game-world:scoop-stack:${self.registration.scope}:`;
const CACHE = `${CACHE_PREFIX}3`;
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/config.js',
  './js/audio.js',
  './js/physics.js',
  './js/dropper.js',
  './js/game.js',
  './js/render.js',
  './js/main.js',
  './assets/valley.webp',
  './assets/valley-tall.webp',
  './assets/gelato.png',
  './assets/mascot.webp',
  './assets/title.png',
  './lib/matter.min.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-512-maskable.png',
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  // Cache-first；快取沒有就抓網路，順手寫回快取
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.status === 200 && response.type === 'basic') {
        await cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch (error) {
      return Response.error();
    }
  })());
});
