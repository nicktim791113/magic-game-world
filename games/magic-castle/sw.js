/* ============================================================
   魔法小皇宮 — Service Worker
   策略：預先快取九個遊戲的頁面與素材，之後用 stale-while-revalidate。
   ============================================================ */
const SCOPE = new URL(self.registration.scope);
const CACHE_PREFIX = `magic-game-world:magic-castle:${SCOPE.pathname}:`;
const CACHE = `${CACHE_PREFIX}v2`;

const ASSETS = [
  "./",
  "./index.html",
  "./dressup.html",
  "./memory.html",
  "./match.html",
  "./maze.html",
  "./cards.html",
  "./tictactoe.html",
  "./math.html",
  "./archery.html",
  "./race.html",
  "./css/style.css",
  "./js/common.js",
  "./js/dressup.js",
  "./js/memory.js",
  "./js/match.js",
  "./js/maze.js",
  "./js/cards.js",
  "./js/tictactoe.js",
  "./js/math.js",
  "./js/archery.js",
  "./js/race.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-192.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./assets/img/a-bear.png",
  "./assets/img/a-bee.png",
  "./assets/img/a-bird.png",
  "./assets/img/a-cat.png",
  "./assets/img/a-cow.png",
  "./assets/img/a-dog.png",
  "./assets/img/a-duck.png",
  "./assets/img/a-elephant.png",
  "./assets/img/a-fox.png",
  "./assets/img/a-giraffe.png",
  "./assets/img/a-horse.png",
  "./assets/img/a-koala.png",
  "./assets/img/a-monkey.png",
  "./assets/img/a-mouse.png",
  "./assets/img/a-panda.png",
  "./assets/img/a-pig.png",
  "./assets/img/a-rabbit.png",
  "./assets/img/a-rooster.png",
  "./assets/img/a-sheep.png",
  "./assets/img/a-squirrel.png",
  "./assets/img/a-tiger.png",
  "./assets/img/a-turtle.png",
  "./assets/img/f-bear.png",
  "./assets/img/f-bee.png",
  "./assets/img/f-bird.png",
  "./assets/img/f-cat.png",
  "./assets/img/f-cow.png",
  "./assets/img/f-dog.png",
  "./assets/img/f-duck.png",
  "./assets/img/f-elephant.png",
  "./assets/img/f-fox.png",
  "./assets/img/f-giraffe.png",
  "./assets/img/f-horse.png",
  "./assets/img/f-koala.png",
  "./assets/img/f-monkey.png",
  "./assets/img/f-mouse.png",
  "./assets/img/f-panda.png",
  "./assets/img/f-pig.png",
  "./assets/img/f-rabbit.png",
  "./assets/img/f-squirrel.png",
  "./assets/img/f-tiger.png",
  "./assets/img/f-turtle.png",
  "./assets/img/m-apple.png",
  "./assets/img/m-banana.png",
  "./assets/img/m-butterfly.png",
  "./assets/img/m-cat.png",
  "./assets/img/m-chick.png",
  "./assets/img/m-dog.png",
  "./assets/img/m-fish.png",
  "./assets/img/m-fox.png",
  "./assets/img/m-frog.png",
  "./assets/img/m-grapes.png",
  "./assets/img/m-koala.png",
  "./assets/img/m-lion.png",
  "./assets/img/m-monkey.png",
  "./assets/img/m-panda.png",
  "./assets/img/m-rabbit.png",
  "./assets/img/m-rainbow.png",
  "./assets/img/m-star.png",
  "./assets/img/m-strawberry.png",
  "./assets/img/m-tiger.png",
  "./assets/img/m-unicorn.png",
  "./assets/img/obj-apple.png",
  "./assets/img/obj-butterfly.png",
  "./assets/img/obj-duck.png",
  "./assets/img/obj-fish.png",
  "./assets/img/obj-flower.png",
  "./assets/img/obj-star.png",
  "./assets/img/scene-garden.png",
  "./assets/img/scene-night.png",
  "./assets/img/scene-ocean.png",
  "./assets/img/scene-orchard.png",
  "./assets/img/scene-pond.png",
  "./assets/img/scene-sky.png",
  "./assets/sound/cat.wav",
  "./assets/sound/dog.mp3",
  "./assets/sound/cow.mp3",
  "./assets/sound/duck.mp3",
  "./assets/sound/rooster.mp3",
  "./assets/sound/pig.mp3",
  "./assets/sound/sheep.mp3",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;

  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(req).then((cached) => {
        const network = fetch(req)
          .then((res) => {
            if (res && res.status === 200 && res.type === "basic") {
              cache.put(req, res.clone());
            }
            return res;
          })
          .catch(async () => {
            if (cached) return cached;
            if (req.mode === "navigate") return (await cache.match("./index.html")) || Response.error();
            return Response.error();
          });
        // 先回快取（離線可玩），同時背景更新
        return cached || network;
      })
    )
  );
});
