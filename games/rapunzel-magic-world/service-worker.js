const SCOPE = new URL(self.registration.scope);
const CACHE_PREFIX = `magic-game-world:rapunzel-magic-world:${SCOPE.pathname}:`;
const CACHE_NAME = `${CACHE_PREFIX}v1`;

const APP_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/images/backgrounds/bg-balloon.jpg',
  './assets/images/backgrounds/bg-lantern.jpg',
  './assets/images/backgrounds/bg-fruit.jpg',
  './assets/images/backgrounds/bg-animal.jpg',
  './assets/images/backgrounds/bg-vehicle.jpg',
  './assets/images/backgrounds/bg-machine.jpg',
  './assets/images/backgrounds/bg-alphabet.jpg',
  './assets/images/backgrounds/bg-balloon-wide.jpg',
  './assets/images/backgrounds/bg-lantern-wide.jpg',
  './assets/images/backgrounds/bg-fruit-wide.jpg',
  './assets/images/backgrounds/bg-animal-wide.jpg',
  './assets/images/backgrounds/bg-vehicle-wide.jpg',
  './assets/images/backgrounds/bg-machine-wide.jpg',
  './assets/images/backgrounds/bg-alphabet-wide.jpg',
  './assets/audio/the-glade-at-dawn.mp3',
  './assets/audio/where-the-sunbeams-hide.mp3',
  './assets/audio/abc-song.mp3',
  './assets/audio/sfx/balloon-pop.ogg',
  './assets/audio/sfx/animal-cat.mp3',
  './assets/audio/sfx/animal-cow.mp3',
  './assets/audio/sfx/animal-dog.mp3',
  './assets/audio/sfx/animal-duck.mp3',
  './assets/audio/sfx/animal-elephant.mp3',
  './assets/audio/sfx/animal-frog.mp3',
  './assets/audio/sfx/animal-lion.mp3',
  './assets/audio/sfx/animal-monkey.mp3',
  './assets/audio/sfx/animal-pig.mp3',
  './assets/audio/sfx/animal-sheep.mp3',
  './assets/audio/sfx/vehicle-ambulance.mp3',
  './assets/audio/sfx/vehicle-bike.mp3',
  './assets/audio/sfx/vehicle-bus.mp3',
  './assets/audio/sfx/vehicle-car.mp3',
  './assets/audio/sfx/vehicle-firetruck.mp3',
  './assets/audio/sfx/vehicle-helicopter.mp3',
  './assets/audio/sfx/vehicle-plane.mp3',
  './assets/audio/sfx/vehicle-police.mp3',
  './assets/audio/sfx/vehicle-rocket.mp3',
  './assets/audio/sfx/vehicle-train.mp3',
  './assets/audio/sfx/machine-excavator.mp3',
  './assets/audio/sfx/machine-bulldozer.mp3',
  './assets/audio/sfx/machine-dumptruck.mp3',
  './assets/audio/sfx/machine-crane.mp3',
  './assets/audio/sfx/machine-mixer.mp3',
  './assets/audio/sfx/machine-forklift.mp3',
  './assets/audio/sfx/machine-roller.mp3',
  './assets/audio/sfx/machine-loader.mp3',
  './assets/audio/sfx/machine-tractor.mp3',
  './assets/audio/sfx/machine-towtruck.mp3',
  './assets/images/items/lantern-red.png',
  './assets/images/items/lantern-orange.png',
  './assets/images/items/lantern-gold.png',
  './assets/images/items/lantern-pink.png',
  './assets/images/items/lantern-green.png',
  './assets/images/items/lantern-blue.png',
  './assets/images/items/machine-excavator.png',
  './assets/images/items/machine-bulldozer.png',
  './assets/images/items/machine-dumptruck.png',
  './assets/images/items/machine-crane.png',
  './assets/images/items/machine-mixer.png',
  './assets/images/items/machine-forklift.png',
  './assets/images/items/machine-roller.png',
  './assets/images/items/machine-loader.png',
  './assets/images/items/machine-tractor.png',
  './assets/images/items/machine-towtruck.png',
  './assets/images/items/animal-cat.png',
  './assets/images/items/animal-cow.png',
  './assets/images/items/animal-dog.png',
  './assets/images/items/animal-duck.png',
  './assets/images/items/animal-elephant.png',
  './assets/images/items/animal-frog.png',
  './assets/images/items/animal-lion.png',
  './assets/images/items/animal-monkey.png',
  './assets/images/items/animal-pig.png',
  './assets/images/items/animal-sheep.png',
  './assets/images/items/balloon-blue.png',
  './assets/images/items/balloon-purple.png',
  './assets/images/items/balloon-red.png',
  './assets/images/items/fruit-apple.png',
  './assets/images/items/fruit-apple-half-left.png',
  './assets/images/items/fruit-apple-half-right.png',
  './assets/images/items/fruit-banana.png',
  './assets/images/items/fruit-banana-half-left.png',
  './assets/images/items/fruit-banana-half-right.png',
  './assets/images/items/fruit-cherry.png',
  './assets/images/items/fruit-cherry-half-left.png',
  './assets/images/items/fruit-cherry-half-right.png',
  './assets/images/items/fruit-grapes.png',
  './assets/images/items/fruit-grapes-half-left.png',
  './assets/images/items/fruit-grapes-half-right.png',
  './assets/images/items/fruit-orange.png',
  './assets/images/items/fruit-orange-half-left.png',
  './assets/images/items/fruit-orange-half-right.png',
  './assets/images/items/fruit-peach.png',
  './assets/images/items/fruit-peach-half-left.png',
  './assets/images/items/fruit-peach-half-right.png',
  './assets/images/items/fruit-pear.png',
  './assets/images/items/fruit-pear-half-left.png',
  './assets/images/items/fruit-pear-half-right.png',
  './assets/images/items/fruit-pineapple.png',
  './assets/images/items/fruit-pineapple-half-left.png',
  './assets/images/items/fruit-pineapple-half-right.png',
  './assets/images/items/fruit-strawberry.png',
  './assets/images/items/fruit-strawberry-half-left.png',
  './assets/images/items/fruit-strawberry-half-right.png',
  './assets/images/items/fruit-watermelon.png',
  './assets/images/items/fruit-watermelon-half-left.png',
  './assets/images/items/fruit-watermelon-half-right.png',
  './assets/images/items/vehicle-ambulance.png',
  './assets/images/items/vehicle-bike.png',
  './assets/images/items/vehicle-bus.png',
  './assets/images/items/vehicle-car.png',
  './assets/images/items/vehicle-firetruck.png',
  './assets/images/items/vehicle-helicopter.png',
  './assets/images/items/vehicle-plane.png',
  './assets/images/items/vehicle-police.png',
  './assets/images/items/vehicle-rocket.png',
  './assets/images/items/vehicle-train.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;

  // Range requests (audio/video streaming) MUST be left to the browser. A service
  // worker that answers a Range request via respondWith() — even with a correctly
  // synthesized 206 — breaks the <audio> byte-range state machine in Chrome and
  // Safari, so the element stalls at readyState 0 and never plays a sound. Returning
  // here (no respondWith) lets the request go straight to the network natively.
  // This is why background music + the ABC tune were silent.
  if (request.headers.has('range')) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const response = await fetch(request);
          if (response.ok) await cache.put(request, response.clone()).catch(() => {});
          return response;
        } catch {
          return (await cache.match(request)) || (await cache.match('./index.html')) || Response.error();
        }
      })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone()).catch(() => {});
      return response;
    })
  );
});
