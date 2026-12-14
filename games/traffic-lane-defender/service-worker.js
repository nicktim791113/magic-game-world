const CACHE_PREFIX = `magic-game-world:traffic-lane-defender:${self.registration.scope}:`;
const CACHE_NAME = `${CACHE_PREFIX}5-bay`;

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/tailwind.css',
  './assets/arcade.css',
  './assets/game.js',
  './assets/traffic.js',
  './assets/audio.js',
  './assets/display.js',
  './assets/scenery.js',
  './assets/bay.webp',
  './assets/noto-tc-900.woff2',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/cars/blue-bus.png',
  './assets/cars/cement-mixer.png',
  './assets/cars/dump-truck.png',
  './assets/cars/mobile-crane.png',
  './assets/cars/orange-van.png',
  './assets/cars/purple-hatchback.png',
  './assets/cars/red-sedan.png',
  './assets/cars/road-roller.png',
  './assets/cars/tow-truck.png',
  './assets/cars/yellow-taxi.png',
  './assets/music/toy-car-battle.mp3',
  './assets/sounds/blue-bus.wav',
  './assets/sounds/cement-mixer.wav',
  './assets/sounds/dump-truck.wav',
  './assets/sounds/mobile-crane.wav',
  './assets/sounds/orange-van.wav',
  './assets/sounds/purple-hatchback.wav',
  './assets/sounds/red-sedan.wav',
  './assets/sounds/road-roller.wav',
  './assets/sounds/tow-truck.wav',
  './assets/sounds/vehicle-sounds-credits.json',
  './assets/sounds/vehicle-sounds.json',
  './assets/sounds/yellow-taxi.wav'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, './index.html'));
    return;
  }

  event.respondWith(cacheFirst(request));
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;

  const response = await fetch(request);
  await cacheResponse(cache, request, response);
  return response;
}

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    await cacheResponse(cache, request, response);
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const fallback = await cache.match(fallbackUrl);
    return fallback || Response.error();
  }
}

async function cacheResponse(cache, request, response) {
  if (!response.ok) return;
  await cache.put(request, response.clone()).catch(() => {});
}
