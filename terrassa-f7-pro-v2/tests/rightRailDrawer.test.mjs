import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { setTimeout, clearTimeout };

import { SidelineStore } from '../src/state/store.js';
import { renderRightRail, renderRightEdgeHandle } from '../src/hud/sideRails.js';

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

test('v2.9: panel derecho arranca oculto, alterna estado y se colapsa al abrir cajones/config', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  assert.equal(store.state.ui.rightRailOpen, false);
  assert.equal(store.setRightRailOpen(true), true);
  assert.equal(store.state.ui.rightRailOpen, true);

  store.setDrawer('playbook');
  assert.equal(store.state.ui.rightRailOpen, false);
  assert.equal(store.state.ui.activeDrawer, 'playbook');

  store.setDrawer(null);
  store.toggleRightRail();
  assert.equal(store.state.ui.rightRailOpen, true);

  store.setMode('config');
  assert.equal(store.state.ui.rightRailOpen, false);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.9: botones Asistente, Jugadas y Jugadores usan iconos SVG diferenciados sin texto truncable', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  const right = { innerHTML: '', setAttribute() {} };
  renderRightRail(right, store);

  assert.doesNotMatch(right.innerHTML, /ASSISTANT/);
  ['drawer:assistant', 'drawer:playbook', 'drawer:players'].forEach((act) => {
    const rx = new RegExp(`<button[^>]*data-action="${act}"[^>]*>([\\s\\S]*?)</button>`);
    const m = right.innerHTML.match(rx);
    assert.ok(m, `Falta botón ${act}`);
    assert.match(m[0], /is-icon-only/);
    assert.match(m[0], /aria-label="[^"]+"/);
    assert.match(m[0], /title="[^"]+"/);
    assert.match(m[1], /<svg/);
    assert.doesNotMatch(m[1], /rail-vlabel/);
  });

  // Zero duplicate data-action between rightRail and edge handle
  const handle = { innerHTML: '' };
  renderRightEdgeHandle(handle, store);
  assert.match(handle.innerHTML, /data-action="railRight:open"/);
  assert.doesNotMatch(right.innerHTML, /data-action="railRight:open"/);
  assert.match(right.innerHTML, /data-action="railRight:close"/);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.9: tirador derecho muestra indicador crítico discreto ante tarjeta azul o fin de parte', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  const handle = { innerHTML: '' };

  // Tarjeta azul activa (blueCardPrompt)
  store.state.ui.blueCardPrompt = { playerId: 'p1', slot: 'DI' };
  renderRightEdgeHandle(handle, store);
  assert.match(handle.innerHTML, /is-critical/);
  assert.match(handle.innerHTML, /edge-critical-dot/);
  assert.equal(store.state.ui.rightRailOpen, false); // never forces open

  // Con cajón modal abierto o modo config, el tirador se oculta para cero solapes
  store.setDrawer('assistant');
  renderRightEdgeHandle(handle, store);
  assert.equal(handle.innerHTML, '');

  store.setDrawer(null);
  store.state.ui.blueCardPrompt = null;
  store.state.match.periodDurationSec = 90;
  store.state.match.clock = { period: 1, elapsedSec: 95, running: true, lastTickAt: Date.now() };
  renderRightEdgeHandle(handle, store);
  assert.match(handle.innerHTML, /is-critical/);
  assert.match(handle.innerHTML, /Fin (de )?[Pp]arte/i);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});
