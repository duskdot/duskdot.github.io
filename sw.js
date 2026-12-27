// Keeps nano habits opening without a connection. Only the built site (GitHub
// Pages) registers it; the dev server never does. The build fills in VERSION and
// ASSETS: every file is stamped ?v=<hash>, so a new deploy is a new cache.
const VERSION = 'dev';
const ASSETS = [];
const CACHE = `nano-habits-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(['./', ...ASSETS])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('nano-habits-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') {
    // the page: fresh when online (so a deploy shows up), the saved one when not
    event.respondWith(fetch(request).then((res) => {
      const copy = res.clone();
      if (res.ok) caches.open(CACHE).then((cache) => cache.put('./', copy));
      return res;
    }).catch(() => caches.match('./')));
    return;
  }
  // stamped files never change, so the saved copy is always right
  event.respondWith(caches.match(request).then((hit) => hit || fetch(request)));
});
