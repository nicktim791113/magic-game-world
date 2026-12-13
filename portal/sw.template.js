const scope = new URL(self.registration.scope);
const prefix = `magic-game-world:portal:${scope.pathname}:`;
const cacheName = prefix + /*WORLD_VERSION*/;
const files = /*WORLD_FILES*/;
const owned = new Set(files.map((file) => new URL(file, scope).pathname));
const gamePath = new URL('./games/', scope).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(files.map((file) => new Request(new URL(file, scope), { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(prefix) && key !== cacheName).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin) return;

  if (owned.has(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(request, { ignoreSearch: true })) ?? fetch(request);
    })());
  } else if (request.mode === 'navigate' && url.pathname.startsWith(gamePath)) {
    // On the first visit, the game's more specific worker is not registered yet.
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(cacheName);
      const fallback = await cache.match(new URL('./offline.html', scope));
      if (!fallback) return Response.error();
      const html = (await fallback.text()).replaceAll('href="./', `href="${scope.pathname}`);
      return new Response(html, {
        status: 503,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }));
  }
});
