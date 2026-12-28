import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { setTimeout, clearTimeout };

import { createPitchMetrics, renderPitchSVG } from '../src/pitch/renderer.js';
import { pickBestSpanishVoice } from '../src/services/voiceCoach.js';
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

test('limpiar pizarra deja solo jugadores locales y es 100% reversible con Deshacer', () => {
  const store = new SidelineStore(createMemoryStorage());
  const board = store.getActiveBoard();

  store.addVector({ type: 'line', start: { x: 0.2, y: 0.2 }, end: { x: 0.6, y: 0.6 }, color: '#facc15' });
  store.addZone({ x0: 0.5, y0: 0.2, x1: 0.8, y1: 0.6, label: '2×1' });
  board.extraItems.push({ id: 'cone_1', type: 'cone', x: 0.4, y: 0.4 });
  store.state.overlays.lanes = true;
  store.state.overlays.press = true;
  store.state.overlays.block = true;
  store.state.overlays.roles = true;
  store.state.overlays.activeMoment = 'ATA';
  store.state.ui.rivalVisible = true;
  store.state.ui.rivalHidden = false;
  store.state.ui.activePlaybookId = 'play_abp_cor_01';

  store.clearBoardToLocalOnly();

  assert.equal(board.vectors.length, 0);
  assert.equal(board.zones.length, 0);
  assert.equal(board.extraItems.length, 0);
  assert.equal(store.state.overlays.lanes, false);
  assert.equal(store.state.overlays.press, false);
  assert.equal(store.state.overlays.block, false);
  assert.equal(store.state.overlays.roles, false);
  assert.equal(store.state.overlays.activeMoment, null);
  assert.equal(store.state.ui.activePlaybookId, null);
  assert.equal(store.state.ui.rivalVisible, false);
  assert.equal(store.state.ui.teamVisible, true);
  assert.ok(board.homeTokens.length === 7);

  // Undo restores vectors, zones, overlays, and rival visibility cleanly
  assert.equal(store.undo(), true);
  assert.equal(board.vectors.length, 1);
  assert.equal(board.zones.length, 1);
  assert.equal(board.extraItems.length, 1);
  assert.equal(store.state.overlays.lanes, true);
  assert.equal(store.state.overlays.activeMoment, 'ATA');
  assert.equal(store.state.ui.rivalVisible, true);
});

test('campo base SVG no dibuja líneas verticales discontinuas (tramlines)', () => {
  const container = { innerHTML: '' };
  const metrics = createPitchMetrics(360, 640);
  renderPitchSVG(container, metrics);
  assert.ok(!container.innerHTML.includes('Tramlines'), 'No debe contener tramlines');
  assert.ok(!container.innerHTML.includes('stroke-dasharray="5 6"'), 'No debe dibujar líneas verticales discontinuas');
});

test('pickBestSpanishVoice prioriza voces naturales/mejoradas sobre voces compactas', () => {
  const voices = [
    { voiceURI: 'compact', name: 'Spanish compact', lang: 'es-ES', localService: true },
    { voiceURI: 'std', name: 'es-ES Standard', lang: 'es-ES', localService: true },
    { voiceURI: 'nat', name: 'Microsoft Alvaro Online (Natural)', lang: 'es-ES', localService: false },
    { voiceURI: 'en', name: 'English US Natural', lang: 'en-US', localService: false },
  ];
  assert.equal(pickBestSpanishVoice(voices)?.voiceURI, 'nat');
  assert.equal(pickBestSpanishVoice(voices, 'std')?.voiceURI, 'std');
});
