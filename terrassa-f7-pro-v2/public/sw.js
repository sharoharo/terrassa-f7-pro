/**
 * Service Worker de Terrassa F7 Pro (Sideline Tablet v2.2).
 * Estrategia cache-first del app shell para funcionamiento 100% offline a pie de campo.
 */

const CACHE_NAME = 'terrassa-f7-pro-v2.2-shell-v2';

const APP_SHELL = [
  '../',
  '../index.html',
  './manifest.json',
  './icon.svg',
  '../src/styles/sideline.css',
  '../src/main.js',
  '../src/utils/ids.js',
  '../src/utils/exportPng.js',
  '../src/data/defaults.js',
  '../src/services/storageAdapter.js',
  '../src/services/speechTemplates.js',
  '../src/services/matchAutomations.js',
  '../src/services/voiceCoach.js',
  '../src/services/voiceCommands.js',
  '../src/engines/lineupEngine.js',
  '../src/engines/strategyEngine.js',
  '../src/engines/playbookEngine.js',
  '../src/state/store.js',
  '../src/pitch/renderer.js',
  '../src/overlays/pitchOverlay.js',
  '../src/drawings/vectorLayer.js',
  '../src/layers/tokensLayer.js',
  '../src/hud/icons.js',
  '../src/hud/topBar.js',
  '../src/hud/sideRails.js',
  '../src/hud/bottomDocks.js',
  '../src/hud/strategyPill.js',
  '../src/hud/popovers.js',
  '../src/hud/drawers.js',
  '../src/modes/partNotes.js',
  '../src/modes/configView.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(APP_SHELL.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    // External fonts: network-first with silent cache fallback
    event.respondWith(
      fetch(request)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, clone));
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // App shell: stale-while-revalidate for instant sideline launch + fresh updates
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
