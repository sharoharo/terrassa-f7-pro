import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { setTimeout, clearTimeout };

import { normalizeVoiceText } from '../src/services/voiceNormalizer.js';
import { evaluateMatchAutomations } from '../src/services/matchAutomations.js';
import { getSoftCooldownMultiplier } from '../src/services/tacticalMetrics.js';
import { WakeLockService } from '../src/services/wakeLock.js';
import { SupabaseSyncAdapter } from '../src/services/supabaseAdapter.js';
import { findPlayerByNameOrDorsal } from '../src/state/slices/playersSlice.js';
import { buildMatchArchiveReport, filterMatchHistory } from '../src/state/slices/matchHistorySlice.js';
import { SidelineStore } from '../src/state/store.js';
import { renderTopBar } from '../src/hud/topBar.js';
import { renderLeftRail, renderRightRail } from '../src/hud/sideRails.js';
import { renderBottomDocks } from '../src/hud/bottomDocks.js';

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

function extractActions(html) {
  const out = [];
  const rx = /data-action="([^"]+)"/g;
  let m;
  while ((m = rx.exec(html)) !== null) out.push(m[1]);
  return out;
}

test('voiceNormalizer convierte frases naturales de dorsales y esquemas', () => {
  assert.equal(normalizeVoiceText('entra el diez por el cuatro'), 'entra 10 por 4');
  assert.equal(normalizeVoiceText('portero el uno'), 'portero 1');
  assert.equal(normalizeVoiceText('esquema rival tres tres'), 'esquema rival 3-3');
  assert.equal(normalizeVoiceText('modo test 90s'), 'modo prueba 90 segundos');
});

test('playersSlice encuentra jugadores por aliases[] y prefijo sin tildes', () => {
  const match = {
    players: [
      { id: 'p1', name: 'Àlex Pérez', dorsal: 10, aliases: ['Alex', 'Capi'] },
      { id: 'p2', name: 'Marc Soler', dorsal: 1, aliases: ['Portero'] },
    ],
  };
  assert.equal(findPlayerByNameOrDorsal(match, 'capi')?.id, 'p1');
  assert.equal(findPlayerByNameOrDorsal(match, 'el alex')?.id, 'p1');
  assert.equal(findPlayerByNameOrDorsal(match, '1')?.id, 'p2');
});

test('matchAutomations detecta múltiples rivales con Peligro y ventana final', () => {
  const match = {
    clock: { period: 1, running: true },
    periodDurationSec: 90,
    score: { team: 0, rival: 2, events: [{ team: 'away' }, { team: 'away' }] },
    rival: {
      threats: [
        { pieceId: 'r1', tags: ['Velocidad'] },
        { pieceId: 'r2', tags: ['Gol'] },
      ],
    },
    players: [],
    parts: { part1: { homeTokens: [] } },
    competitionRules: { minPeriodsPerPlayer: 2 },
  };
  const sugs = evaluateMatchAutomations({ match, liveElapsedSec: 80, dismissedIds: new Set(), warnings: [] });
  assert.ok(sugs.length >= 1);
  assert.ok(sugs.some((s) => s.trigger === 'multi_threat'));
});

test('tacticalMetrics aplica +50% cooldown solo cuando >=60% descartadas', () => {
  const telLow = [
    { period: 1, priority: 'soft', outcome: 'applied' },
    { period: 1, priority: 'soft', outcome: 'dismissed' },
  ];
  assert.equal(getSoftCooldownMultiplier(telLow, 1), 1);

  const telHigh = [
    { period: 1, priority: 'soft', outcome: 'dismissed' },
    { period: 1, priority: 'soft', outcome: 'dismissed' },
    { period: 1, priority: 'soft', outcome: 'dismissed' },
    { period: 1, priority: 'soft', outcome: 'applied' },
  ];
  assert.equal(getSoftCooldownMultiplier(telHigh, 1), 1.5);
});

test('matchHistorySlice separa actas OFICIAL y TEST', () => {
  const official = buildMatchArchiveReport({ id: 'm1', testMode: false, parts: {}, rival: { name: 'A' }, score: { events: [] } }, []);
  const sim = buildMatchArchiveReport({ id: 'm2', testMode: true, parts: {}, rival: { name: 'B' }, score: { events: [] } }, []);
  assert.equal(filterMatchHistory([official, sim], { includeTests: false }).length, 1);
  assert.equal(filterMatchHistory([official, sim], { includeTests: true }).length, 2);
});

test('WakeLockService y SupabaseSyncAdapter fallan/duermen con elegancia sin config', async () => {
  const wl = new WakeLockService();
  assert.equal(await wl.setActive(true), false);
  const sb = new SupabaseSyncAdapter();
  assert.equal(sb.isConfigured(), false);
  assert.deepEqual(await sb.pushPlayers([]), { ok: false, skipped: true });
});

test('togglePlayerInPart asigna y desasigna jugadores en la Matriz P1-P4', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  const p = store.state.match.players[0];
  assert.ok(p);
  const first = store.togglePlayerInPart(p.id, 4);
  assert.ok(first === 'removed' || first === 'added' || first === 'full');
  if (first === 'removed') {
    assert.equal(store.togglePlayerInPart(p.id, 4), 'added');
  }
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('cero botones data-action duplicados entre topBar, rails y bottomDocks', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  const top = { innerHTML: '' };
  const left = { innerHTML: '' };
  const right = { innerHTML: '' };
  const bottom = { innerHTML: '' };
  renderTopBar(top, store);
  renderLeftRail(left, store);
  renderRightRail(right, store);
  renderBottomDocks(bottom, store);
  const all = [
    ...extractActions(top.innerHTML),
    ...extractActions(left.innerHTML),
    ...extractActions(right.innerHTML),
    ...extractActions(bottom.innerHTML),
  ];
  const seen = new Set();
  const dupes = [];
  for (const a of all) {
    if (seen.has(a)) dupes.push(a);
    seen.add(a);
  }
  assert.deepEqual(dupes, []);
  if (store.persistTimer) clearTimeout(store.persistTimer);
});
