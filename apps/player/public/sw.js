/*
 * Keeps the player itself on the TV, so that it also starts without a network.
 * Media files are not handled here: they are in IndexedDB.
 *
 * This file is served as it is, so it must use syntax that old TV browsers know.
 */
const CACHE = 'player-v1';
const PAGE = '/';
const NETWORK_TIMEOUT_MS = 5000;

/** Stores a page after its scripts and styles, so that a stored page is always complete. */
async function storePage(response) {
  const html = await response.clone().text();
  const assets = [];
  const pattern = /(?:src|href)="(\/assets\/[^"]+)"/g;
  for (let match = pattern.exec(html); match; match = pattern.exec(html)) assets.push(match[1]);

  const cache = await caches.open(CACHE);
  for (const asset of assets) {
    if (!(await cache.match(asset))) await cache.add(asset);
  }
  await cache.put(PAGE, response);
  for (const request of await cache.keys()) {
    const { pathname } = new URL(request.url);
    if (pathname !== PAGE && assets.indexOf(pathname) === -1) await cache.delete(request);
  }
}

function fetchPage() {
  return new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error('timeout')), NETWORK_TIMEOUT_MS);
    fetch(PAGE, { cache: 'no-store' }).then((response) => {
      const isPage = (response.headers.get('content-type') || '').indexOf('text/html') === 0;
      if (response.ok && !response.redirected && isPage) resolve(response);
      else reject(new Error('unexpected answer'));
    }, reject);
  });
}

async function openPage(event) {
  try {
    const response = await fetchPage();
    event.waitUntil(storePage(response.clone()).catch(() => {}));
    return response;
  } catch (error) {
    return (await caches.match(PAGE)) || fetch(event.request);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(fetchPage().then(storePage).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(openPage(event));
  } else if (url.pathname.indexOf('/assets/') === 0) {
    event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
  }
});
