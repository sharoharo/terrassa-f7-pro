import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { setTimeout, clearTimeout };

import { SidelineStore } from '../src/state/store.js';
import { StorageAdapter } from '../src/services/storageAdapter.js';
import { VoiceCommands } from '../src/services/voiceCommands.js';

function createMemoryStorage() {
  const real = new StorageAdapter();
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
    buildExportBundle: real.buildExportBundle.bind(real),
    parseImportBundle: real.parseImportBundle.bind(real),
    buildPlayersExportJSON: real.buildPlayersExportJSON.bind(real),
    parsePlayersImportJSON: real.parsePlayersImportJSON.bind(real),
    buildRivalExportJSON: real.buildRivalExportJSON.bind(real),
    parseRivalImportJSON: real.parseRivalImportJSON.bind(real),
  };
}

test('D1: resetMatch limpia TEST y OFICIAL tras archivar conservando players y audio', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.loadTestSimulation90();
  store.setVoiceMode('all');
  const savedPlayerName = store.state.match.players[0].name;
  store.addGoal({ partId: 'part1', team: 'away' });
  store.state.match.tacticBoard.vectors.push({ id: 'v1', type: 'line', start: { x: 0.2, y: 0.2 }, end: { x: 0.5, y: 0.5 } });
  await store.archiveCurrentMatch();
  await store.resetMatch({ keepRival: false });

  assert.equal(store.state.match.testMode, false);
  assert.equal(store.state.match.score.team, 0);
  assert.equal(store.state.match.score.rival, 0);
  assert.equal(store.state.match.clock.elapsedSec, 0);
  assert.equal(store.state.match.tacticBoard.vectors.length, 0);
  assert.equal(store.state.telemetry.length, 0);
  assert.equal(store.state.match.players[0].name, savedPlayerName);
  assert.equal(store.state.voice.mode, 'all');
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('D3 + D13: reverseVector invierte curva sin perder punta y duplicateVector desplaza visiblemente', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  const created = store.addVector({
    type: 'curve',
    start: { x: 0.2, y: 0.3 },
    control: { x: 0.35, y: 0.2 },
    end: { x: 0.6, y: 0.7 },
    color: '#facc15',
    width: 3,
    arrowHead: true,
  });
  const id = created?.id || created;
  store.reverseVector(id);
  let v = store.getActiveBoard().vectors.find((x) => x.id === id);
  assert.deepEqual(v.start, { x: 0.6, y: 0.7 });
  assert.deepEqual(v.end, { x: 0.2, y: 0.3 });
  assert.equal(v.arrowStart, false);
  assert.equal(v.arrowHead, true);

  store.duplicateVector(id);
  assert.equal(store.getActiveBoard().vectors.length, 2);
  const copy = store.getActiveBoard().vectors[1];
  assert.ok(Math.hypot(copy.start.x - v.start.x, copy.start.y - v.start.y) >= 0.05);
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('D5: exportBundleJSON incluye plantilla, rival, partido, histórico, ajustes y telemetría', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.loadTestSimulation90();
  await store.archiveCurrentMatch();
  const raw = await store.exportBundleJSON();
  const parsed = JSON.parse(raw);
  assert.equal(parsed.schema, 'terrassa-f7-pro/v2');
  assert.ok(Array.isArray(parsed.players) && parsed.players.length > 0);
  assert.ok(parsed.rival && parsed.rival.name === 'TEST-F7');
  assert.ok(parsed.match && parsed.match.testMode === true);
  assert.ok(Array.isArray(parsed.matchHistory) && parsed.matchHistory.length === 1);
  assert.ok(parsed.settings && parsed.settings.voice && parsed.settings.overlays);
  assert.ok(Array.isArray(parsed.matchTelemetry));
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('D6: VoiceCommands.cancel() solo notifica una vez por gesto activo', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  let count = 0;
  const vc = new VoiceCommands({ store, onToast: (m) => { if (m === 'Voz cancelada') count += 1; } });
  vc.recognition = { abort: () => {} };
  vc._cancelled = false;
  vc.cancel();
  vc.cancel();
  vc.cancel();
  assert.equal(count, 1);
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('D7: undo() revierte tarjeta azul (player.status) y pendingSubs como última acción real', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.loadTestSimulation90();
  const tok = store.getActiveBoard().homeTokens.find((t) => t.playerId);
  assert.ok(tok);
  const pid = tok.playerId;
  assert.equal(store.getPlayerById(pid).status, 'available');

  store.setPlayerStatus(pid, 'blue_card', tok.id);
  assert.equal(store.getPlayerById(pid).status, 'blue_card');
  assert.ok(store.state.ui.blueCardPrompt);

  assert.equal(store.undo(), true);
  assert.equal(store.getPlayerById(pid).status, 'available');
  assert.equal(store.state.ui.blueCardPrompt, null);
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('D10: actualizar primaryPos a una posición que estaba en secondaryPos limpia secondaryPos y sube matriz', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  const p = store.state.match.players.find((x) => Array.isArray(x.secondaryPos) && x.secondaryPos.length > 0);
  assert.ok(p);
  const targetPos = p.secondaryPos[0];
  store.updatePlayer(p.id, { primaryPos: targetPos });
  const updated = store.getPlayerById(p.id);
  assert.equal(updated.primaryPos, targetPos);
  assert.equal(updated.primarySlot, targetPos);
  assert.equal(updated.secondaryPos.includes(targetPos), false);
  assert.ok(store.state.match.matrix[p.id][targetPos] >= 9);
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('D16 + D17: setModeByBadge sincroniza clock.period y hasUnsavedMatchChanges detecta actividad', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  assert.equal(store.hasUnsavedMatchChanges(), false);
  store.setModeByBadge('2', { resetClock: true });
  assert.equal(store.state.mode, 'part2');
  assert.equal(store.state.match.clock.period, 2);
  store.addGoal({ partId: 'part2', team: 'home' });
  assert.equal(store.hasUnsavedMatchChanges(), true);
  if (store.persistTimer) clearTimeout(store.persistTimer);
});
