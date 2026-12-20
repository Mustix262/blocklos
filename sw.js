/*
 * Service Worker: speichert alle Dateien für den Offline-Betrieb.
 * Bei Änderungen an der App VERSION erhöhen und neue Dateien in FILES eintragen.
 */
const VERSION = 'blocklos-v6';
const FILES = [
  './',
  './index.html',
  './impressum.html',
  './datenschutz.html',
  './style.css',
  './manifest.webmanifest',
  './js/app.js',
  './js/core.js',
  './js/storage.js',
  './games/index.js',
  './games/wizard.js',
  './games/skyjo.js',
  './games/custom.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' = am Browser-Cache vorbei direkt vom Server laden, damit nie alte und neue
  // Dateien gemischt im Offline-Speicher landen.
  const fresh = FILES.map((f) => new Request(f, { cache: 'reload' }));
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(fresh)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Erst aus dem Speicher antworten (schnell, offline), im Hintergrund aktualisieren.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const update = fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }))
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);
      if (cached) {
        event.waitUntil(update);
        return cached;
      }
      const res = await update;
      if (res) return res;
      if (req.mode === 'navigate') return cache.match('./index.html');
      return Response.error();
    })
  );
});
