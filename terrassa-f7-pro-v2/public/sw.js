/**
 * Service Worker de Terrassa F7 Pro (Sideline Tablet v2.3).
 * Estrategia cache-first del app shell para funcionamiento 100% offline a pie de campo.
 */

const CACHE_NAME = 'terrassa-f7-pro-v4.1-shell-v1';

const APP_SHELL = [
  '../',
  '../index.html',
  '../algoritmos.html',
  '../manual.html',
  './manifest.json',
  './icon.svg',
  '../src/styles/sideline.css',
  '../src/main.js',
  '../src/utils/ids.js',
  '../src/utils/exportPng.js',
  '../src/utils/lineupVideo.js',
  '../src/utils/partsOverview.js',
  '../src/data/defaults.js',
  '../src/services/storageAdapter.js',
  '../src/services/wakeLock.js',
  '../src/services/supabaseAdapter.js',
  '../src/services/matchAutomations.js',
  '../src/services/tacticalMetrics.js',
  '../src/services/voiceNormalizer.js',
  '../src/services/speechTemplates.js',
  '../src/services/voiceCoach.js',
  '../src/services/voiceCommands.js',
  '../src/engines/lineupEngine.js',
  '../src/engines/strategyEngine.js',
  '../src/engines/playbookEngine.js',
  '../src/engines/playMotionEngine.js',
  '../src/engines/trainingEngine.js',
  '../src/state/slices/clockSlice.js',
  '../src/state/slices/playersSlice.js',
  '../src/state/slices/telemetrySlice.js',
  '../src/state/slices/matchHistorySlice.js',
  '../src/state/store.js',
  '../src/pitch/renderer.js',
  '../src/overlays/pitchOverlay.js',
  '../src/drawings/vectorLayer.js',
  '../src/layers/tokenGestures.js',
  '../src/layers/benchDrag.js',
  '../src/layers/tokensLayer.js',
  '../src/hud/icons.js',
  '../src/hud/matchProgressBar.js',
  '../src/hud/topBar.js',
  '../src/hud/sideRails.js',
  '../src/hud/bottomDocks.js',
  '../src/hud/strategyPill.js',
  '../src/hud/popovers.js',
  '../src/hud/playEditorBar.js',
  '../src/hud/pitchCornerActions.js',
  '../src/hud/partsQuickPopover.js',
  '../src/hud/quickUndoPill.js',
  '../src/hud/breakBanner.js',
  '../src/hud/trainingTimerPill.js',
  '../src/hud/drawers.js',
  '../src/modes/partNotes.js',
  '../src/modes/configView.js',
  '../src/modes/matchSetupWizard.js',
  '../src/modes/gestureGuideModal.js',
  '../src/modes/lineupVideoModal.js',
  '../src/modes/partsOverviewModal.js',
  '../src/modes/lockerBriefingModal.js',
  '../src/modes/trainingModal.js',
  '../src/modes/launchPickerModal.js',
  '../src/modes/stageScreens.js',
];

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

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
