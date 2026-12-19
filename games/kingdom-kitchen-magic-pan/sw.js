const SCOPE = new URL(self.registration.scope);
const CACHE_PREFIX = `magic-game-world:kingdom-kitchen-magic-pan:${SCOPE.pathname}:`;
const CACHE_NAME = `${CACHE_PREFIX}v10`;

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./assets/icons/apple-touch-icon.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/maskable-icon-512.png",
  "./assets/sounds/royal_garden.mp3",
  "./assets/sounds/chef_tw.mp3",
  "./assets/game/foley.js",
  "./assets/game/rinse.js",
  "./assets/game/prep.js",
  "./assets/royal/face-apple.webp",
  "./assets/royal/face-banana.webp",
  "./assets/royal/face-carrot.webp",
  "./assets/royal/face-mushroom.webp",
  "./assets/royal/face-strawberry.webp",
  "./assets/royal/face-tomato.webp",
  "./assets/game/sound.js",
  "./assets/game/motion.js",
  "./assets/game/layout.js",
  "./assets/game/render.js",
  "./assets/game/game.js",
  "./assets/royal/bare-orange.webp",
  "./assets/royal/bare-strawberry.webp",
  "./assets/royal/top-strawberry.webp",
  "./assets/royal/peel-orange.webp",
  "./assets/royal/peel-banana.webp",
  "./assets/royal/apple.webp",
  "./assets/royal/banana-peeled.webp",
  "./assets/royal/banana.webp",
  "./assets/royal/basin.webp",
  "./assets/royal/bear.webp",
  "./assets/royal/board.webp",
  "./assets/royal/bowl.webp",
  "./assets/royal/brand.webp",
  "./assets/royal/carrot.webp",
  "./assets/royal/corn.webp",
  "./assets/royal/cob-0.webp",
  "./assets/royal/cob-1.webp",
  "./assets/royal/cob-2.webp",
  "./assets/royal/cob-3.webp",
  "./assets/royal/cut-apple.webp",
  "./assets/royal/cut-banana.webp",
  "./assets/royal/cut-carrot.webp",
  "./assets/royal/cut-corn.webp",
  "./assets/royal/cut-mushroom.webp",
  "./assets/royal/cut-orange.webp",
  "./assets/royal/cut-strawberry.webp",
  "./assets/royal/cut-tomato.webp",
  "./assets/royal/dish-apple.webp",
  "./assets/royal/dish-banana.webp",
  "./assets/royal/dish-carrot.webp",
  "./assets/royal/dish-corn.webp",
  "./assets/royal/dish-orange.webp",
  "./assets/royal/dish-strawberry.webp",
  "./assets/royal/jug.webp",
  "./assets/royal/knight.webp",
  "./assets/royal/mushroom.webp",
  "./assets/royal/orange.webp",
  "./assets/royal/pot.webp",
  "./assets/royal/prince.webp",
  "./assets/royal/princess.webp",
  "./assets/royal/room.webp",
  "./assets/royal/spoon.webp",
  "./assets/royal/strawberry.webp",
  "./assets/royal/tomato.webp",
  "./assets/royal/wink.webp",
  "./assets/royal/wizard.webp",
  "./assets/royal/wow.webp",
  "./assets/royal/yum.webp"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // Pages can still have fresh HTTP cache entries from the previous release.
      .then((cache) => cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => Promise.all(
        cacheNames
          .filter((cacheName) => cacheName.startsWith(CACHE_PREFIX) && cacheName !== CACHE_NAME)
          .map((cacheName) => caches.delete(cacheName))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== SCOPE.origin || !requestUrl.pathname.startsWith(SCOPE.pathname)) return;

  if (event.request.mode === "navigate") {
    event.respondWith(networkFirstPage(event.request));
    return;
  }

  event.respondWith(cacheFirst(event.request));
});

async function networkFirstPage(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request, { cache: "no-cache" });
    if (response.ok) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cachedPage = await cache.match(request, { ignoreSearch: true });
    return cachedPage || (await cache.match("./index.html")) || Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cachedResponse = await cache.match(request, { ignoreSearch: true });
  if (cachedResponse) return cachedResponse;

  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
  }
  return response;
}
