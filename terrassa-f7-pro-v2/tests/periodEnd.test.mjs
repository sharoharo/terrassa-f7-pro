import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { setTimeout, clearTimeout };

import { SidelineStore } from '../src/state/store.js';
import { getSoftCooldownMultiplier } from '../src/services/tacticalMetrics.js';
import { suggestBlueCardReplacement } from '../src/engines/lineupEngine.js';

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

test('arranque limpio sin ruido histórico', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  assert.equal(store.state.match.score.team, 0);
  assert.equal(store.state.match.score.rival, 0);
  assert.equal(store.state.match.tacticBoard.vectors.length, 0);
  assert.equal(store.state.match.rival.threats.length, 0);
  assert.equal(store.state.telemetry.length, 0);
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('duración configurable y aviso único de fin de parte (periodEndAnnounced)', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.loadTestSimulation90();
  assert.equal(store.getPeriodDurationSec(), 90);
  assert.equal(store.state.match.testMode, true);
  assert.equal(store.state.mode, 'part1');

  store.startPeriod(1);
  store.state.match.clock.elapsedSec = 91;
  const first = store.checkPeriodEndAnnouncement();
  const second = store.checkPeriodEndAnnouncement();
  assert.ok(first && first.period === 1);
  assert.equal(second, null);

  store.setPeriodDuration(600, { testMode: false });
  assert.equal(store.getPeriodDurationSec(), 600);
  assert.equal(store.state.match.testMode, false);
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('prioridad estricta de relevos y cooldown adaptativo +50%', async () => {
  const store = new SidelineStore(createMemoryStorage());
  const players = [
    { id: 'a', name: 'A', dorsal: 9, available: true, status: 'available', primaryPos: 'DC', secondaryPos: [], skills: { ritmo: 2, gol: 2, defensa: 2, pase: 2, unoVsUno: 2, balonParado: 2 } },
    { id: 'b', name: 'B', dorsal: 10, available: true, status: 'available', primaryPos: 'EI', secondaryPos: ['DC'], skills: { ritmo: 5, gol: 5, defensa: 3, pase: 4, unoVsUno: 5, balonParado: 4 } },
  ];
  const rep = suggestBlueCardReplacement({
    lockedPlayerId: 'x', slot: 'DC', benchIds: ['a', 'b'], players, matrix: {},
    history: { playedCounts: { a: 2, b: 0 } }, rules: { minPeriodsPerPlayer: 2 },
  });
  assert.equal(rep.suggestedPlayer.id, 'b');

  store.recordTelemetry({ trigger: 'final_window', suggestionId: 's1', priority: 'soft', outcome: 'dismissed' });
  store.recordTelemetry({ trigger: 'multi_threat', suggestionId: 's2', priority: 'soft', outcome: 'dismissed' });
  store.recordTelemetry({ trigger: 'final_window', suggestionId: 's3', priority: 'soft', outcome: 'applied' });
  assert.equal(getSoftCooldownMultiplier(store.state.telemetry, 1), 1.5);
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('pre-aviso único (preEndWarningSec) y autoPauseOnPeriodEnd=false', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.loadTestSimulation90();
  store.setPreEndWarningSec(15);
  store.setAutoPauseOnPeriodEnd(false);

  store.startPeriod(1);
  // 70s elapsed -> 20s remaining (>15s) -> no pre-warning yet
  store.state.match.clock.elapsedSec = 70;
  store.state.match.clock.lastTickAt = Date.now();
  assert.equal(store.checkPreEndWarning(), null);

  // 78s elapsed -> 12s remaining (<=15s) -> fires ONCE
  store.state.match.clock.elapsedSec = 78;
  store.state.match.clock.lastTickAt = Date.now();
  const pre1 = store.checkPreEndWarning();
  const pre2 = store.checkPreEndWarning();
  assert.ok(pre1 && pre1.period === 1 && pre1.remainingSec <= 15);
  assert.equal(pre2, null);

  // At 91s with autoPauseOnPeriodEnd=false: fires once, clock keeps running
  store.state.match.clock.elapsedSec = 91;
  store.state.match.clock.lastTickAt = Date.now();
  const ended = store.checkPeriodEndAnnouncement();
  assert.ok(ended && ended.autoPaused === false);
  assert.equal(store.state.match.clock.running, true);
  assert.equal(store.checkPeriodEndAnnouncement(), null);

  // Short period (<45s) skips pre-end warning
  store.setPeriodDuration(30, { testMode: true });
  store.startPeriod(2);
  store.state.match.clock.elapsedSec = 20;
  store.state.match.clock.lastTickAt = Date.now();
  assert.equal(store.checkPreEndWarning(), null);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

