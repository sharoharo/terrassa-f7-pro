import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { setTimeout, clearTimeout };

import { suggestPeriod4BalanceSubs } from '../src/engines/lineupEngine.js';
import { evaluateMatchAutomations } from '../src/services/matchAutomations.js';
import { checkQuarterTimeAnnouncement, getQuarterCheckpoints, resetClock } from '../src/state/slices/clockSlice.js';
import { SidelineStore } from '../src/state/store.js';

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

test('v2.7: avisos cada ¼ de parte en 20 min disparan 5, 10 y 15 min una sola vez cada uno', () => {
  const cps = getQuarterCheckpoints(1200);
  assert.deepEqual(cps.map((c) => c.label), ['5 min', '10 min', '15 min']);

  const match = {
    periodDurationSec: 1200,
    periodEndAnnounced: false,
    announcedQuarters: [],
    clock: { period: 1, elapsedSec: 299, running: true, lastTickAt: Date.now() },
  };
  assert.equal(checkQuarterTimeAnnouncement(match, true), null);

  match.clock.elapsedSec = 300;
  const q1 = checkQuarterTimeAnnouncement(match, true);
  assert.equal(q1.label, 'Parte 1: 5 min');
  assert.equal(q1.speech, 'Parte 1: 5 minutos.');
  // Single-fire guard
  assert.equal(checkQuarterTimeAnnouncement(match, true), null);

  // Disabled guard
  match.clock.elapsedSec = 600;
  assert.equal(checkQuarterTimeAnnouncement(match, false), null);

  // Unlocked late at 15 min -> announces ONLY latest checkpoint (15 min), never spams 10 min
  match.clock.elapsedSec = 900;
  const q3 = checkQuarterTimeAnnouncement(match, true);
  assert.equal(q3.label, 'Parte 1: 15 min');
  assert.equal(checkQuarterTimeAnnouncement(match, true), null);

  // Reset clears announced quarters
  resetClock(match);
  assert.deepEqual(match.announcedQuarters, []);
});

test('v2.7: ventana de cambios en Parte 4 equilibra minutos protegiendo al portero natural y admite Undo', () => {
  const store = new SidelineStore(createMemoryStorage());
  const players = store.state.match.players;
  const gk = players.find((p) => p.primaryPos === 'P');
  const outfield = players.filter((p) => p.id !== gk.id);
  const parts = store.state.match.parts;

  // Give the first 6 outfielders P1, P2, P3 and P4 (4 parts), leaving remaining bench players with 0 parts!
  ['part1', 'part2', 'part3', 'part4'].forEach((pid) => {
    const pTokens = parts[pid].homeTokens;
    pTokens.forEach((tok, idx) => {
      tok.playerId = tok.slot === 'P' ? gk.id : outfield[idx % 6].id;
    });
  });

  const plan = suggestPeriod4BalanceSubs({
    part: parts.part4,
    allParts: parts,
    players,
    matrix: store.state.match.matrix,
    rules: store.state.match.competitionRules,
    maxSubs: 2,
  });
  assert.ok(plan.pairs.length >= 1, 'Debe sugerir al menos 1 cambio para equilibrar');
  assert.ok(plan.pairs.every((pr) => pr.outPlayerId !== gk.id), 'No debe sacar al portero natural');
  assert.ok(plan.pairs.every((pr) => pr.inParts < pr.outParts));

  // Automation fires at 50% of Part 4 (450 s of 900 s)
  store.state.mode = 'part4';
  store.state.match.clock = { period: 4, elapsedSec: 460, running: true, lastTickAt: Date.now() };
  store.state.match.periodDurationSec = 900;
  store.state.match.p4SubWindowEnabled = true;
  store.state.match.p4SubWindowFraction = 0.5;

  const autos = evaluateMatchAutomations({
    match: store.state.match,
    mode: 'part4',
    liveElapsedSec: 460,
  });
  const winSug = autos.find((a) => a.trigger === 'p4_sub_window');
  assert.ok(winSug, 'Debe activar la sugerencia p4_sub_window al 50% de la Parte 4');

  const firstPair = winSug.balancePairs[0];
  assert.equal(store.applySuggestion(winSug), true);
  assert.ok(parts.part4.homeTokens.some((t) => t.playerId === firstPair.inPlayerId));

  // Reversible with Undo!
  assert.equal(store.undo(), true);
  assert.ok(parts.part4.homeTokens.some((t) => t.playerId === firstPair.outPlayerId));
});
