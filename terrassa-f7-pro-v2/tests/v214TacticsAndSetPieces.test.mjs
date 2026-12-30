import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import {
  ABP_SCENE_TEMPLATES,
  SEED_RIVAL_META,
  createSeedPlaybook,
  mergeMissingSeedPlays,
  mirrorStepHorizontally,
  resolvePlayToLineup,
} from '../src/engines/playbookEngine.js';
import { SidelineStore } from '../src/state/store.js';
import { renderPlayEditorBar } from '../src/hud/playEditorBar.js';
import { renderBottomDocks } from '../src/hud/bottomDocks.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { APP_VERSION } from '../src/data/defaults.js';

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

function fakeContainer() {
  return { hidden: false, className: '', innerHTML: '' };
}

test('v2.14: biblioteca semilla incluye las 6 jugadas v2.14 ABP/tácticas y metadatos rival (catálogo 26)', () => {
  const seeds = createSeedPlaybook();
  assert.equal(seeds.length, 26);

  const newIds = [
    'play_abp_cen_01',
    'play_abp_ban_01',
    'play_abp_fal_02',
    'play_def_cor_01',
    'play_sal_pue_03',
    'play_def_ult_04',
  ];
  for (const id of newIds) {
    const play = seeds.find((p) => p.id === id);
    assert.ok(play, `falta jugada nueva ${id}`);
    assert.ok(play.steps.length >= 2, `${id} debe tener al menos 2 pasos`);
    assert.equal(play.steps[0].roles.length, 7, `${id} debe definir 7 roles`);
    assert.ok(SEED_RIVAL_META[id], `falta SEED_RIVAL_META para ${id}`);
  }

  // Simulate an older v2.13 library with only the first 12 plays (one edited)
  const oldTwelve = seeds.slice(0, 12).map((p, idx) =>
    idx === 0 ? { ...p, title: 'Mi córner personalizado' } : p
  );
  const upgraded = mergeMissingSeedPlays(oldTwelve);
  assert.equal(upgraded.length, 26);
  assert.equal(upgraded.find((p) => p.id === seeds[0].id).title, 'Mi córner personalizado');
  for (const id of newIds) {
    assert.ok(upgraded.some((p) => p.id === id), `mergeMissingSeedPlays debe inyectar ${id}`);
  }
});

test('v2.14: espejo horizontal invierte geometría, posiciones DD↔DI / ED↔EI, se conserva entre pasos y soporta pizarra libre con Undo', async () => {
  const sampleStep = {
    label: 'Paso 1',
    ball: { x: 0.94, y: 0.92 },
    roles: [
      { role: 'LANZADOR_ABP', slot: 'ED', x: 0.96, y: 0.95 },
      { role: 'COBERTURA', slot: 'DI', x: 0.45, y: 0.2 },
    ],
    awayTokens: [{ id: 'a1', number: 9, slot: 'DD', x: 0.85, y: 0.8 }],
    vectors: [
      {
        type: 'curve',
        start: { x: 0.95, y: 0.94 },
        control: { x: 0.9, y: 0.72 },
        end: { x: 0.88, y: 0.42 },
      },
      {
        type: 'freehand',
        points: [{ x: 0.5, y: 0.1 }, { x: 0.6, y: 0.25 }],
      },
    ],
    zones: [{ x0: 0.8, y0: 0.7, x1: 0.95, y1: 0.95, label: '2×1' }],
  };

  const mirrored = mirrorStepHorizontally(sampleStep);
  assert.ok(Math.abs(mirrored.ball.y - 0.08) < 1e-6);
  assert.equal(mirrored.roles[0].slot, 'EI');
  assert.ok(Math.abs(mirrored.roles[0].y - 0.05) < 1e-6);
  assert.equal(mirrored.roles[1].slot, 'DD');
  assert.ok(Math.abs(mirrored.roles[1].y - 0.8) < 1e-6);
  assert.equal(mirrored.awayTokens[0].slot, 'DI');
  assert.ok(Math.abs(mirrored.awayTokens[0].y - 0.2) < 1e-6);
  assert.ok(Math.abs(mirrored.vectors[0].control.y - 0.28) < 1e-6);
  assert.ok(Math.abs(mirrored.vectors[1].points[0].y - 0.9) < 1e-6);
  assert.ok(Math.abs(mirrored.zones[0].y0 - 0.05) < 1e-6);
  assert.ok(Math.abs(mirrored.zones[0].y1 - 0.3) < 1e-6);

  // Store active play mirror persists across step navigation and resets when switching play
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.applyPlayToActiveBoard('play_abp_cor_01', 0);
  const origBallY = store.getActiveBoard().ball.y;
  assert.equal(store.state.ui.activePlayMirrored, false);

  store.toggleActivePlayMirror();
  assert.equal(store.state.ui.activePlayMirrored, true);
  assert.ok(Math.abs(store.getActiveBoard().ball.y - (1 - origBallY)) < 0.02);

  // Next step keeps mirror active
  store.nextPlayStep();
  assert.equal(store.state.ui.activeStepIndex, 1);
  assert.equal(store.state.ui.activePlayMirrored, true);

  // Switching to a different play resets mirror to false
  store.applyPlayToActiveBoard('play_abp_fal_02', 0);
  assert.equal(store.state.ui.activePlayMirrored, false);

  // Custom board (no active play) mirrors and supports Undo
  store.state.ui.activePlaybookId = null;
  const b0 = store.getActiveBoard();
  const beforeBallY = b0.ball.y;
  const beforeFirstHomeY = b0.homeTokens[1].y;
  store.toggleActivePlayMirror();
  assert.ok(Math.abs(store.getActiveBoard().ball.y - (1 - beforeBallY)) < 0.02);
  assert.ok(Math.abs(store.getActiveBoard().homeTokens[1].y - (1 - beforeFirstHomeY)) < 0.02);
  assert.equal(store.undo(), true);
  assert.ok(Math.abs(store.getActiveBoard().ball.y - beforeBallY) < 0.02);

  // resolvePlayToLineup with mirrored flag directly
  const play = store.state.playbook.find((p) => p.id === 'play_abp_cor_01');
  const starters = store.getActiveBoard().homeTokens.map((t) => t.playerId);
  const normalRes = resolvePlayToLineup(play, starters, store.state.match.players, {}, null, { mirrored: false });
  const mirrorRes = resolvePlayToLineup(play, starters, store.state.match.players, {}, null, { mirrored: true });
  assert.ok(Math.abs(mirrorRes.ball.y - (1 - normalRes.ball.y)) < 1e-6);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.14: playEditorBar y Modo Explicación muestran controles de reproducción, espejo y ficha Quién hace qué', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.applyPlayToActiveBoard('play_abp_ban_01', 0);

  // Playback state toggles
  assert.equal(store.state.ui.playAnimLoop, false);
  assert.equal(store.state.ui.playAnimSpeed, 1);
  assert.equal(store.togglePlayAnimLoop(), true);
  assert.equal(store.togglePlayAnimSpeed(), 0.7);
  assert.equal(store.togglePlayAnimSpeed(), 1);
  store.setPlayAnimPlaying(true);

  const barEl = fakeContainer();
  renderPlayEditorBar(barEl, store);
  assert.equal(barEl.hidden, false);
  assert.ok(barEl.innerHTML.includes('data-action="play:toggleAnim"'));
  assert.ok(barEl.innerHTML.includes('data-action="play:toggleLoop"'));
  assert.ok(barEl.innerHTML.includes('data-action="play:toggleSpeed"'));
  assert.ok(barEl.innerHTML.includes('data-action="play:mirror"'));
  assert.ok(barEl.innerHTML.includes('data-action="play:toggleRolesCard"'));
  assert.ok(!barEl.innerHTML.includes('pe-roles-card'));

  // Expand "Quién hace qué" role sheet
  store.toggleActivePlayRolesCard(true);
  renderPlayEditorBar(barEl, store);
  assert.ok(barEl.className.includes('has-roles-open'));
  assert.ok(barEl.innerHTML.includes('pe-roles-card'));
  assert.ok(barEl.innerHTML.includes('pe-roles-cue'));
  assert.ok(barEl.innerHTML.includes('data-action="play:toggleLock:play_abp_ban_01:'));

  // Explain Mode dock also exposes Play/Stop and Mirror
  store.toggleExplainMode(true);
  const dockEl = fakeContainer();
  renderBottomDocks(dockEl, store);
  assert.ok(dockEl.innerHTML.includes('data-action="play:toggleAnim"'));
  assert.ok(dockEl.innerHTML.includes('data-action="play:mirror"'));

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.14: escenarios rápidos ABP (6 plantillas) se muestran en Playbook, colocan 7 vs 7 con portero y soportan Undo', async () => {
  assert.equal(ABP_SCENE_TEMPLATES.length, 6);

  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  // Playbook drawer renders all 6 ABP quick scene buttons and updated 26-examples button
  store.setDrawer('playbook');
  const drawerEl = fakeContainer();
  renderDrawer(drawerEl, store);
  assert.ok(drawerEl.innerHTML.includes('Restaurar 26 ejemplos'));
  for (const tpl of ABP_SCENE_TEMPLATES) {
    assert.ok(drawerEl.innerHTML.includes(`data-action="abp:scene:${tpl.id}"`), `falta botón ${tpl.id}`);
  }

  // Add a vector before applying scene to verify cleanup + undo
  store.addVector({ type: 'line', start: { x: 0.2, y: 0.2 }, end: { x: 0.5, y: 0.5 } });
  const prevBall = { ...store.getActiveBoard().ball };
  const prevStarters = store.getActiveBoard().homeTokens.map((t) => t.playerId);

  const applied = store.applyAbpSceneTemplate('corner_right');
  assert.ok(applied && applied.id === 'corner_right');
  const board = store.getActiveBoard();
  assert.equal(board.homeTokens.length, 7);
  assert.equal(board.awayTokens.length, 7);
  assert.equal(board.vectors.length, 0);
  assert.equal(store.state.ui.rivalVisible, true);
  assert.ok(Math.abs(board.ball.x - 0.98) < 0.02);
  assert.ok(Math.abs(board.ball.y - 0.96) < 0.02);
  // Preserves current 7 starters and puts GK in 'P'
  const newStarters = board.homeTokens.map((t) => t.playerId);
  assert.deepEqual([...newStarters].sort(), [...prevStarters].sort());
  const gkToken = board.homeTokens.find((t) => t.slot === 'P');
  assert.ok(gkToken, 'debe mantener un portero en P');

  // Mirrored preset places corner on left side
  store.applyAbpSceneTemplate('corner_right', { mirrored: true });
  assert.ok(Math.abs(store.getActiveBoard().ball.y - 0.04) < 0.02);

  // Undo twice returns to pre-scene state with vector & ball restored
  assert.equal(store.undo(), true);
  assert.equal(store.undo(), true);
  assert.equal(store.getActiveBoard().vectors.length, 1);
  assert.ok(Math.abs(store.getActiveBoard().ball.x - prevBall.x) < 1e-6);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.14: versión v2.14+, Service Worker actualizado y resetAll limpia estado de reproducción/espejo', async () => {
  assert.match(APP_VERSION, /^(?:v2\.(1[4-9]|[2-9]\d)|v[3-9]\.\d+)$/);
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(1[4-9]|[2-9]\d)|v[3-9]\.\d+)-/);

  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.applyPlayToActiveBoard('play_abp_cor_01', 0);
  store.toggleActivePlayMirror();
  store.toggleActivePlayRolesCard(true);
  store.togglePlayAnimLoop();
  store.togglePlayAnimSpeed();
  store.setPlayAnimPlaying(true);

  await store.resetAll();
  assert.equal(store.state.ui.activePlayMirrored, false);
  assert.equal(store.state.ui.activePlayRolesCardOpen, false);
  assert.equal(store.state.ui.playAnimPlaying, false);
  assert.equal(store.state.ui.playAnimLoop, false);
  assert.equal(store.state.ui.playAnimSpeed, 1);
  assert.equal(store.state.playbook.length, 26);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});
