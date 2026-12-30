import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import { APP_VERSION } from '../src/data/defaults.js';
import { SidelineStore } from '../src/state/store.js';
import { renderPitchCornerActions } from '../src/hud/pitchCornerActions.js';
import { renderQuickUndoPill } from '../src/hud/quickUndoPill.js';
import { renderBottomDocks } from '../src/hud/bottomDocks.js';

function createMemoryStorage() {
  const db = { match: null, players: [], playbook: [], telemetry: [], meta: {} };
  return {
    init: async () => 'memory',
    saveMatch: async (m) => { db.match = structuredClone(m); return db.match; },
    loadActiveMatch: async () => (db.match ? structuredClone(db.match) : null),
    savePlayers: async (p) => { db.players = structuredClone(p); },
    loadPlayers: async () => structuredClone(db.players),
    addTelemetryEvent: async (e) => { db.telemetry.push(e); },
    loadTelemetry: async (mid) => db.telemetry.filter((x) => !mid || x.matchId === mid),
    clearTelemetry: async (mid) => { db.telemetry = mid ? db.telemetry.filter((x) => x.matchId !== mid) : []; },
    savePlaybook: async (pb) => { db.playbook = structuredClone(pb); },
    loadPlaybook: async () => structuredClone(db.playbook),
    setMeta: async (k, v) => { db.meta[k] = v; },
    getMeta: async (k) => db.meta[k] ?? null,
    clearAll: async () => { db.match = null; db.players = []; db.playbook = []; db.telemetry = []; db.meta = {}; },
  };
}

function fakeContainer() {
  return { hidden: true, className: '', innerHTML: '' };
}

test('v2.25: esquinas superiores del campo muestran Bloquear (ámbar al activar) y Limpiar con recuperación vía Deshacer', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  const cornerEl = fakeContainer();
  const undoEl = fakeContainer();

  // Estado inicial desbloqueado y sin trazos
  renderPitchCornerActions(cornerEl, store);
  assert.equal(cornerEl.hidden, false);
  assert.ok(cornerEl.innerHTML.includes('data-action="quick:lock"'));
  assert.ok(cornerEl.innerHTML.includes('data-action="quick:clear"'));
  assert.ok(cornerEl.innerHTML.includes('aria-label="Bloquear pizarra y pantalla"'));
  assert.ok(cornerEl.innerHTML.includes('aria-label="Limpiar trazos y anotaciones"'));
  assert.ok(!cornerEl.innerHTML.includes('is-locked'));

  // Añadir 1 vector y 1 zona -> contador aparece y clearAnnotations limpia ambos en 1 paso recuperable con Undo
  store.addVector({ type: 'line', color: '#ffffff', dash: false, start: { x: 0.2, y: 0.3 }, end: { x: 0.5, y: 0.6 } });
  store.addZone({ x0: 0.4, y0: 0.2, x1: 0.6, y1: 0.5, shape: 'rect', label: '2×1' });

  renderPitchCornerActions(cornerEl, store);
  assert.ok(cornerEl.innerHTML.includes('has-items'));
  assert.ok(cornerEl.innerHTML.includes('>2<'));

  const cleared = store.clearAnnotations();
  assert.equal(cleared, 2);
  assert.equal(store.getActiveBoard().vectors.length, 0);
  assert.equal(store.getActiveBoard().zones.length, 0);
  assert.equal(store.canUndo(), true);

  // El chip Deshacer está visible y restaura tanto trazos como zonas
  renderQuickUndoPill(undoEl, store);
  assert.equal(undoEl.hidden, false);
  assert.ok(undoEl.innerHTML.includes('Deshacer'));

  store.undo();
  assert.equal(store.getActiveBoard().vectors.length, 1);
  assert.equal(store.getActiveBoard().zones.length, 1);

  // Activar bloqueo -> resalta en ámbar (is-locked), aria-pressed="true" y deshabilita limpiar
  store.toggleScreenLocked();
  renderPitchCornerActions(cornerEl, store);
  assert.ok(cornerEl.innerHTML.includes('pitch-corner-lock is-locked'));
  assert.ok(cornerEl.innerHTML.includes('aria-pressed="true"'));
  assert.ok(cornerEl.innerHTML.includes('aria-label="Desbloquear pizarra y pantalla"'));
  assert.ok(cornerEl.innerHTML.includes('disabled'));

  // Se oculta limpiamente en modo Explicación o con cajón abierto
  store.setDrawer('players');
  renderPitchCornerActions(cornerEl, store);
  assert.equal(cornerEl.hidden, true);
  assert.equal(cornerEl.innerHTML, '');

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.25: toggle rápido de Volumen/Voz junto al micrófono muestra Activo / Alertas / Silencio, versión v2.25 y sw.js actualizado', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  const bottomEl = fakeContainer();

  // Estado Alertas
  store.setVoiceMode('alerts');
  renderBottomDocks(bottomEl, store);
  assert.ok(bottomEl.innerHTML.includes('data-action="voice:quickCycle"'));
  assert.ok(bottomEl.innerHTML.includes('is-voice-alerts'));
  assert.ok(bottomEl.innerHTML.includes('>Alertas<'));

  // Estado Activo (all)
  store.setVoiceMode('all');
  renderBottomDocks(bottomEl, store);
  assert.ok(bottomEl.innerHTML.includes('is-voice-all'));
  assert.ok(bottomEl.innerHTML.includes('>Activo<'));
  assert.ok(bottomEl.innerHTML.includes('aria-pressed="true"'));

  // Estado Silencio (off)
  store.setVoiceMode('off');
  renderBottomDocks(bottomEl, store);
  assert.ok(bottomEl.innerHTML.includes('is-voice-off'));
  assert.ok(bottomEl.innerHTML.includes('>Silencio<'));
  assert.ok(bottomEl.innerHTML.includes('aria-pressed="false"'));

  // Versión y caché PWA
  assert.match(APP_VERSION, /^(?:v2\.(2[5-9]|[3-9]\d)|v[3-9]\.\d+)$/);
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(2[5-9]|[3-9]\d)|v[3-9]\.\d+)-/);
  assert.ok(swText.includes("'../src/hud/pitchCornerActions.js'"));

  if (store.persistTimer) clearTimeout(store.persistTimer);
});
