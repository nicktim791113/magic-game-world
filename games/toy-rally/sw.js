const scope = new URL(self.registration.scope);
const prefix = 'magic-game-world:toy-rally:' + scope.pathname + ':';
const name = prefix + 'v7';
const files = [
  './', './index.html', './style.css', './manifest.webmanifest',
  './js/main.js', './js/race.js', './js/scene.js', './js/rooms.js', './js/kart.js', './js/sound.js', './js/garage.js', './js/friends.js',
  './js/home-link.js', './lib/three.module.min.js', './art/noto-tc-900.woff2',
  './art/rally.webp', './art/lounge.webp', './art/kitchen.webp', './art/bedroom.webp',
  './art/icon-192.png', './art/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(name);
    await cache.addAll(files.map(file => new Request(new URL(file,scope), {cache:'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== name).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(name);
    return (await cache.match(request, {ignoreSearch:true})) || fetch(request);
  })());
});
