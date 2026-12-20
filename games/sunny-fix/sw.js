const scope = new URL(self.registration.scope);
const prefix = `magic-game-world:sunny-fix:${scope.pathname}:`;
const cacheName = prefix + 'v8';
const files = [
  './', './index.html', './style.css', './manifest.webmanifest',
  './game.js', './levels.js', './scenes.js', './window.js', './audio.js', './tools.js',
  './art/icon-192.png', './art/icon-512.png',
  './art/cat.webp', './art/items.webp', './art/view.webp', './art/frame.webp',
  './art/room1.webp', './art/room2.webp', './art/room3.webp',
  './art/dirty1.webp', './art/dirty2.webp', './art/dirty3.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(files.map(file => new Request(new URL(file, scope), { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const stale = names.filter(name => name.startsWith(prefix) && name !== cacheName);
    await Promise.all(stale.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(request, { ignoreSearch: true })) ?? fetch(request);
  })());
});
