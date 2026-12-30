import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { setTimeout, clearTimeout };

import { SidelineStore } from '../src/state/store.js';
import { computeMatchProgressState, renderMatchProgressBar } from '../src/hud/matchProgressBar.js';
import { renderLeftRail } from '../src/hud/sideRails.js';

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

test('matchProgressBar: vista operativa única siempre muestra la parte activa (sin MODO PIZARRA)', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  assert.equal(store.state.mode, 'part1');
  const prog = computeMatchProgressState(store);
  assert.equal(prog.activePeriod, 1);
  assert.match(prog.readout, /^P1 · 00:00 \/ 15:00$/);
  const html = renderMatchProgressBar(store);
  assert.doesNotMatch(html, /is-pizarra-mode/);
  assert.doesNotMatch(html, /MODO PIZARRA/);
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('matchProgressBar: estados completed / running / paused / pending + TEST + marcadores de eventos', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  await store.loadTestSimulation90();
  store.state.mode = 'part2';
  store.state.match.clock = { period: 2, elapsedSec: 45, running: true, lastTickAt: Date.now() };
  store.addGoal({ partId: 'part1', team: 'home', minute: 1 });
  store.addGoal({ partId: 'part2', team: 'away', minute: 1 });
  const player = store.state.match.players[2];
  store.setPlayerStatus(player.id, 'blue_card');

  const prog = computeMatchProgressState(store);
  assert.equal(prog.testMode, true);
  assert.equal(prog.segments[0].status, 'completed');
  assert.equal(prog.segments[1].status, 'running');
  assert.ok(prog.segments[1].pct >= 49 && prog.segments[1].pct <= 55);
  assert.equal(prog.segments[2].status, 'pending');
  assert.equal(prog.segments[3].status, 'pending');
  assert.match(prog.readout, /^P2 · 00:45 \/ 01:30$/);
  assert.ok(prog.segments[0].markers.some((m) => m.kind === 'goal_team'));
  assert.ok(prog.segments[1].markers.some((m) => m.kind === 'goal_rival'));
  assert.ok(prog.segments[1].markers.some((m) => m.kind === 'blue_card'));

  const htmlRunning = renderMatchProgressBar(store);
  assert.match(htmlRunning, /mp-test-pill/);
  assert.match(htmlRunning, /is-goal_team/);
  assert.match(htmlRunning, /is-goal_rival/);
  assert.match(htmlRunning, /is-blue_card/);

  // Pausada → estado paused
  store.pauseClock();
  const progPaused = computeMatchProgressState(store);
  assert.equal(progPaused.segments[1].status, 'paused');

  // Overtime sin autoPause → 100% + botón Fin parte visible
  store.state.match.autoPauseOnPeriodEnd = false;
  store.state.match.clock = { period: 2, elapsedSec: 95, running: true, lastTickAt: Date.now() };
  const progOver = computeMatchProgressState(store);
  assert.equal(progOver.overtime, true);
  assert.equal(progOver.segments[1].status, 'overtime');
  assert.equal(progOver.segments[1].pct, 100);
  const htmlOver = renderMatchProgressBar(store);
  assert.match(htmlOver, /data-action="period:end"/);
  assert.doesNotMatch(htmlOver, /id="mp-end-btn"[^>]*hidden/);

  // Revertir tarjeta azul limpia el marcador
  store.setPlayerStatus(player.id, 'available');
  const progClean = computeMatchProgressState(store);
  assert.equal(progClean.segments[1].markers.some((m) => m.kind === 'blue_card'), false);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('sideRails: botones de anotación son solo-icono con aria-label y title en español', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  const left = { innerHTML: '' };
  renderLeftRail(left, store);

  const drawToolIds = ['zone', 'freehand', 'dashed', 'curve', 'line', 'move'];
  drawToolIds.forEach((id) => {
    const rx = new RegExp(`<button[^>]*data-action="tool:${id}"[^>]*>([\\s\\S]*?)</button>`);
    const m = left.innerHTML.match(rx);
    assert.ok(m, `Falta botón tool:${id}`);
    assert.match(m[0], /is-icon-only/);
    assert.match(m[0], /aria-label="[^"]+"/);
    assert.match(m[0], /title="[^"]+"/);
    assert.doesNotMatch(m[1], /rail-vlabel/, `tool:${id} no debe tener texto visible`);
  });

  if (store.persistTimer) clearTimeout(store.persistTimer);
});
