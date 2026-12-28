import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { setTimeout, clearTimeout };

import { buildPart1VideoPayload, getVideoTiming } from '../src/utils/lineupVideo.js';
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

test('vídeo Parte 1: valida si hay 7 titulares, ordena P→DC y calcula duración total', () => {
  const store = new SidelineStore(createMemoryStorage());
  store.autoGenerateAllParts();

  const p = buildPart1VideoPayload(store, { motto: '¡A por todas!', showBench: true });
  assert.equal(p.ok, true);
  assert.equal(p.count, 7);
  assert.equal(p.missingCount, 0);
  assert.equal(p.starters[0].slot, 'P', 'El portero debe presentarse primero');
  assert.equal(p.starters[6].slot, 'DC', 'El delantero debe presentarse como remate final');
  assert.equal(p.motto, '¡A por todas!');

  const timing = getVideoTiming(p.starters.length, true);
  assert.ok(timing.totalSec > 13 && timing.totalSec < 18);

  // Incomplete P1 lineup -> ok=false with exact missingCount
  store.state.match.parts.part1.homeTokens[6].playerId = null;
  const incomplete = buildPart1VideoPayload(store);
  assert.equal(incomplete.ok, false);
  assert.equal(incomplete.count, 6);
  assert.equal(incomplete.missingCount, 1);
});
