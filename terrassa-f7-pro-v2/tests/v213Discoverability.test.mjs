import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

globalThis.window = { setTimeout, clearTimeout };

import { SidelineStore } from '../src/state/store.js';
import { renderGestureGuideModal, GESTURE_GUIDE_CARDS } from '../src/modes/gestureGuideModal.js';
import { renderLeftRail, renderRightRail, renderLeftEdgeHandle, renderRightEdgeHandle } from '../src/hud/sideRails.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { renderConfigView } from '../src/modes/configView.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function createMemoryStorage() {
  const db = { match: null, players: [], playbook: [], telemetry: [], meta: {} };
  return {
    db,
    init: async () => 'memory',
    saveMatch: async (m) => { db.match = m; return m; },
    loadActiveMatch: async () => db.match,
    savePlayers: async (p) => { db.players = p; },
    loadPlayers: async () => db.players,
    addTelemetryEvent: async (e) => { db.telemetry.push(e); },
    loadTelemetry: async (mid) => db.telemetry.filter((x) => !mid || x.matchId === mid),
    clearTelemetry: async (mid) => { db.telemetry = mid ? db.telemetry.filter((x) => x.matchId !== mid) : []; },
    savePlaybook: async (pb) => { db.playbook = pb; },
    loadPlaybook: async () => db.playbook,
    setMeta: async (k, v) => { db.meta[k] = v; },
    getMeta: async (k) => db.meta[k] ?? null,
    clearAll: async () => { db.match = null; db.players = []; db.playbook = []; db.telemetry = []; db.meta = {}; },
  };
}

test('v2.13: mini-guía de gestos (3 tarjetas) se abre una sola vez, persiste vista y oculta tiradores', async () => {
  const storage = createMemoryStorage();
  const store = new SidelineStore(storage);
  await store.hydrate();

  assert.equal(GESTURE_GUIDE_CARDS.length, 3);
  assert.equal(store.state.ui.gestureGuideOpen, false);

  // Primera visita abre tarjeta 0
  assert.equal(store.maybeShowGestureGuideOnFirstVisit(), true);
  assert.equal(store.state.ui.gestureGuideOpen, true);
  assert.equal(store.state.ui.gestureGuideStep, 0);

  const guideEl = { innerHTML: '', hidden: true };
  renderGestureGuideModal(guideEl, store);
  assert.equal(guideEl.hidden, false);
  assert.ok(guideEl.innerHTML.includes('Desliza desde los bordes'));
  assert.ok(guideEl.innerHTML.includes('data-ux-rail-labels'), 'tarjeta 1 ofrece toggle directo de etiquetas');

  // Mientras la guía está abierta, los tiradores laterales se ocultan
  const leftHandle = { innerHTML: '' };
  const rightHandle = { innerHTML: '' };
  renderLeftEdgeHandle(leftHandle, store);
  renderRightEdgeHandle(rightHandle, store);
  assert.equal(leftHandle.innerHTML, '');
  assert.equal(rightHandle.innerHTML, '');

  // Navegación tarjeta 2 y tarjeta 3
  store.setGestureGuideStep(1);
  renderGestureGuideModal(guideEl, store);
  assert.ok(guideEl.innerHTML.includes('Doble toque para acciones rápidas'));

  store.setGestureGuideStep(2);
  renderGestureGuideModal(guideEl, store);
  assert.ok(guideEl.innerHTML.includes('Arrastra del banquillo al jugador'));
  assert.ok(guideEl.innerHTML.includes('¡Entendido!'));

  // Cerrar marca gestureGuideSeen y persiste en IndexedDB meta
  store.closeGestureGuide({ markSeen: true });
  assert.equal(store.state.ui.gestureGuideOpen, false);
  assert.equal(store.state.ui.gestureGuideSeen, true);
  renderGestureGuideModal(guideEl, store);
  assert.equal(guideEl.hidden, true);

  // Segunda sesión hidratada desde el mismo storage NO vuelve a abrir automáticamente la guía
  const store2 = new SidelineStore(storage);
  await store2.hydrate();
  assert.equal(store2.state.ui.gestureGuideSeen, true);
  assert.equal(store2.maybeShowGestureGuideOnFirstVisit(), false);

  // Pero el usuario puede reabrirla manualmente en cualquier momento
  store2.openGestureGuide(0);
  assert.equal(store2.state.ui.gestureGuideOpen, true);

  if (store.persistTimer) clearTimeout(store.persistTimer);
  if (store2.persistTimer) clearTimeout(store2.persistTimer);
});

test('v2.13: modo Icono + texto en paneles laterales persiste en uxPrefs y aparece en Ayuda (?) y Ajustes + sw.js', async () => {
  const storage = createMemoryStorage();
  const store = new SidelineStore(storage);
  await store.hydrate();

  const left = { innerHTML: '', setAttribute() {} };
  const right = { innerHTML: '', setAttribute() {} };

  // Por defecto: modo compacto solo-icono (sin rail-btn-label)
  renderLeftRail(left, store);
  renderRightRail(right, store);
  assert.equal(left.innerHTML.includes('rail-btn-label'), false);
  assert.equal(right.innerHTML.includes('rail-btn-label'), false);

  // Activar etiquetas en paneles
  store.setShowRailLabels(true);
  renderLeftRail(left, store);
  renderRightRail(right, store);
  assert.ok(left.innerHTML.includes('rail-left-stack has-labels'));
  assert.ok(left.innerHTML.includes('<span class="rail-btn-label">Flecha</span>'));
  assert.ok(left.innerHTML.includes('<span class="rail-btn-label">Notas</span>'));
  assert.ok(right.innerHTML.includes('rail-right-stack has-labels'));
  assert.ok(right.innerHTML.includes('<span class="rail-btn-label">Asistente</span>'));
  assert.ok(right.innerHTML.includes('<span class="rail-btn-label">Jugadas</span>'));
  assert.ok(right.innerHTML.includes('<span class="rail-btn-label">Jugadores</span>'));
  assert.ok(right.innerHTML.includes('<span class="rail-btn-label">Limpiar</span>'));

  // Persiste al rehidratar
  const store2 = new SidelineStore(storage);
  await store2.hydrate();
  assert.equal(store2.state.ui.showRailLabels, true);

  // Accesible desde cajón Ayuda (?) y desde Ajustes
  store.setDrawer('voiceHelp');
  const drawerEl = { innerHTML: '' };
  renderDrawer(drawerEl, store);
  assert.ok(drawerEl.innerHTML.includes('data-action="guide:open"'), 'cajón ? permite reabrir guía de gestos');
  assert.ok(drawerEl.innerHTML.includes('data-ux-rail-labels'), 'cajón ? incluye toggle de texto en paneles');

  store.setMode('config');
  const cfgEl = { innerHTML: '', hidden: true };
  renderConfigView(cfgEl, store);
  assert.ok(cfgEl.innerHTML.includes('data-action="guide:open"'), 'Ajustes permite reabrir guía de gestos');
  assert.ok(cfgEl.innerHTML.includes('data-ux-rail-labels'), 'Ajustes incluye toggle de texto en paneles');

  // Service worker precachea gestureGuideModal.js con caché v2.13+
  const swText = fs.readFileSync(path.join(__dirname, '../public/sw.js'), 'utf8');
  assert.ok(swText.includes("'../src/modes/gestureGuideModal.js'"), 'sw.js cachea gestureGuideModal.js');
  assert.match(swText, /terrassa-f7-pro-(?:v2\.(1[3-9]|[2-9]\d)|v[3-9]\.\d+)-shell-v\d+/, 'sw.js actualiza CACHE_NAME a v2.13+');

  if (store.persistTimer) clearTimeout(store.persistTimer);
  if (store2.persistTimer) clearTimeout(store2.persistTimer);
});
