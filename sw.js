/*
 * Service Worker: speichert alle Dateien für den Offline-Betrieb.
 * Bei JEDER Änderung an der App VERSION erhöhen (sonst kommt sie auf den Handys nicht an)
 * und neue Dateien in FILES eintragen (test/offline.test.js prüft, ob eine fehlt).
 */
const VERSION = 'blocklos-v10';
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
  './fonts/gabarito.woff2',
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

// Nur eigene alte Versionen löschen: Unter derselben Adresse können noch andere Projekte liegen.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('blocklos-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Immer aus dem Speicher dieser Version antworten (schnell, offline) und dort nie einzelne Dateien
// austauschen: Eine neue Version kommt nur als Ganzes, sonst passen alte und neue Dateien nicht zusammen.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) return cached;
      try {
        return await fetch(req);
      } catch (e) {
        return (req.mode === 'navigate' && await cache.match('./index.html')) || Response.error();
      }
    })
  );
});
