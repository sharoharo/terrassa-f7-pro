import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { setTimeout, clearTimeout };

import { SidelineStore } from '../src/state/store.js';
import { renderLeftRail, renderLeftEdgeHandle, renderRightRail, renderRightEdgeHandle } from '../src/hud/sideRails.js';

function createMemoryStorage() {
  const db = { match: null, players: [], playbook: [], telemetry: [], meta: {} };
  return {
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

test('panel izquierdo arranca oculto, es mutuamente excluyente con derecho y se colapsa en modales/config', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  assert.equal(store.state.ui.leftRailOpen, false);
  assert.equal(store.state.ui.rightRailOpen, false);

  store.setLeftRailOpen(true);
  assert.equal(store.state.ui.leftRailOpen, true);
  assert.equal(store.state.ui.rightRailOpen, false);

  // Abrir derecho cierra izquierdo
  store.setRightRailOpen(true);
  assert.equal(store.state.ui.rightRailOpen, true);
  assert.equal(store.state.ui.leftRailOpen, false);

  // Abrir izquierdo cierra derecho
  store.setLeftRailOpen(true);
  assert.equal(store.state.ui.leftRailOpen, true);
  assert.equal(store.state.ui.rightRailOpen, false);

  // Abrir cajón modal colapsa ambos
  store.setDrawer('playbook');
  assert.equal(store.state.ui.leftRailOpen, false);
  assert.equal(store.state.ui.rightRailOpen, false);

  store.setDrawer(null);
  store.setLeftRailOpen(true);
  store.setMode('config');
  assert.equal(store.state.ui.leftRailOpen, false);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('tirador izquierdo muestra indicador discreto de dibujo o bloqueo y no duplica data-action', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  const left = { innerHTML: '', setAttribute() {} };
  const leftHandle = { innerHTML: '' };
  const right = { innerHTML: '', setAttribute() {} };
  const rightHandle = { innerHTML: '' };

  renderLeftRail(left, store);
  renderLeftEdgeHandle(leftHandle, store);
  renderRightRail(right, store);
  renderRightEdgeHandle(rightHandle, store);

  assert.match(left.innerHTML, /data-action="railLeft:close"/);
  assert.match(leftHandle.innerHTML, /data-action="railLeft:open"/);
  assert.doesNotMatch(left.innerHTML, /data-action="railLeft:open"/);
  assert.doesNotMatch(right.innerHTML, /data-action="railLeft:/);
  assert.doesNotMatch(rightHandle.innerHTML, /data-action="railLeft:/);

  // Herramienta de dibujo activa → punto ámbar
  store.setTool('curve');
  renderLeftEdgeHandle(leftHandle, store);
  assert.match(leftHandle.innerHTML, /is-drawing/);
  assert.match(leftHandle.innerHTML, /edge-alert-dot is-left/);

  // Pantalla bloqueada → punto rojo
  store.state.ui.screenLocked = true;
  renderLeftEdgeHandle(leftHandle, store);
  assert.match(leftHandle.innerHTML, /is-locked/);
  assert.match(leftHandle.innerHTML, /edge-critical-dot is-left/);

  // En modo config o con cajón abierto se oculta
  store.setDrawer('players');
  renderLeftEdgeHandle(leftHandle, store);
  assert.equal(leftHandle.innerHTML, '');

  if (store.persistTimer) clearTimeout(store.persistTimer);
});
