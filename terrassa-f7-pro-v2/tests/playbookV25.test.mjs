import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { setTimeout, clearTimeout };

import { createSeedPlaybook, mergeMissingSeedPlays, resolvePlayToLineup } from '../src/engines/playbookEngine.js';
import { createPitchMetrics } from '../src/pitch/renderer.js';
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

test('v2.5: biblioteca semilla incluye 18 jugadas multi-paso cubriendo las 6 fases', () => {
  const seeds = createSeedPlaybook();
  assert.equal(seeds.length, 18);
  const phases = new Set(seeds.map((p) => p.phase));
  ['ABP', 'SAL', 'ATA', 'T-OF', 'DEF', 'T-DF'].forEach((ph) => {
    assert.ok(phases.has(ph), `falta fase ${ph}`);
  });
  seeds.forEach((p) => {
    assert.ok(p.steps.length >= 2, `${p.code} debería tener >= 2 pasos`);
    assert.ok(p.steps[0].roles.length === 7, `${p.code} debería definir 7 roles`);
  });
});

test('v2.5: resolvePlayToLineup adapta roles usando skills reales y explica motivo', () => {
  const play = createSeedPlaybook()[0]; // ABP-COR-01-CORTO
  const players = [
    { id: 'gk', name: 'Portero', dorsal: 1, isGK: true, primaryPos: 'P', secondaryPos: [], skills: { ritmo: 2, gol: 1, defensa: 5, pase: 3, unoVsUno: 2, balonParado: 2 } },
    { id: 'abp', name: 'Especialista', dorsal: 4, isGK: false, primaryPos: 'C', secondaryPos: [], skills: { ritmo: 3, gol: 2, defensa: 3, pase: 5, unoVsUno: 3, balonParado: 5 } },
    { id: 'fast', name: 'Velocista', dorsal: 7, isGK: false, primaryPos: 'ED', secondaryPos: [], skills: { ritmo: 5, gol: 3, defensa: 2, pase: 3, unoVsUno: 5, balonParado: 2 } },
    { id: 'g9', name: 'Goleador', dorsal: 9, isGK: false, primaryPos: 'DC', secondaryPos: [], skills: { ritmo: 4, gol: 5, defensa: 2, pase: 3, unoVsUno: 4, balonParado: 2 } },
    { id: 'def', name: 'Central', dorsal: 5, isGK: false, primaryPos: 'DI', secondaryPos: [], skills: { ritmo: 3, gol: 1, defensa: 5, pase: 3, unoVsUno: 2, balonParado: 1 } },
    { id: 'mid', name: 'Medio', dorsal: 8, isGK: false, primaryPos: 'DD', secondaryPos: [], skills: { ritmo: 3, gol: 2, defensa: 3, pase: 4, unoVsUno: 3, balonParado: 3 } },
    { id: 'wng', name: 'Extremo', dorsal: 11, isGK: false, primaryPos: 'EI', secondaryPos: [], skills: { ritmo: 4, gol: 4, defensa: 2, pase: 3, unoVsUno: 4, balonParado: 2 } },
  ];
  const res = resolvePlayToLineup(play, players.map((p) => p.id), players, {});
  const keeper = res.assignments.find((a) => a.role === 'CIERRE');
  const taker = res.assignments.find((a) => a.role === 'LANZADOR_ABP');
  const striker = res.assignments.find((a) => a.role === 'REMATE_1P');
  assert.equal(keeper.playerId, 'gk');
  assert.equal(taker.playerId, 'abp');
  assert.equal(striker.playerId, 'g9');
  assert.ok(taker.reason.includes('ABP:5'));
  assert.ok(res.zones.length >= 1);
});

test('v2.5: editor multi-paso guarda, añade, elimina pasos, clona y restaura ejemplos sin perder propias', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  assert.equal(store.state.playbook.length, 18);

  const custom = store.saveCurrentBoardAsPlay({ code: 'PROP-01', title: 'Mi salida', phase: 'SAL', notes: 'Prueba' });
  store.startEditingPlay(custom.id, 0);
  store.addZone({ x0: 0.2, y0: 0.2, x1: 0.4, y1: 0.5, label: '2×1', shape: 'rect' });
  const newStepIdx = store.addPlayStep(custom.id);
  assert.equal(newStepIdx, 1);
  assert.equal(store.state.playbook.find((p) => p.id === custom.id).steps.length, 2);
  assert.equal(store.state.playbook.find((p) => p.id === custom.id).steps[1].zones.length, 1);

  store.updatePlayMeta(custom.id, { title: 'Mi salida editada', notes: 'Nueva consigna' });
  assert.equal(store.state.playbook.find((p) => p.id === custom.id).title, 'Mi salida editada');

  const clone = store.clonePlay(custom.id);
  assert.ok(clone && clone.id !== custom.id);

  store.deletePlayStep(custom.id, 1);
  assert.equal(store.state.playbook.find((p) => p.id === custom.id).steps.length, 1);

  // Restore seeds keeps custom plays intact
  store.deletePlay('play_abp_cor_01');
  store.restoreSeedPlaybook();
  assert.ok(store.state.playbook.some((p) => p.id === 'play_abp_cor_01'));
  assert.ok(store.state.playbook.some((p) => p.id === custom.id));
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.5: mergeMissingSeedPlays conserva ediciones previas y añade los nuevos ejemplos', () => {
  const editedOld = [{ id: 'play_abp_cor_01', code: 'CUSTOM-EDIT', title: 'Editada', phase: 'ABP', steps: [{ roles: [] }] }];
  const merged = mergeMissingSeedPlays(editedOld);
  assert.equal(merged.length, 18);
  assert.equal(merged.find((p) => p.id === 'play_abp_cor_01').title, 'Editada');
});

test('v2.5: pitchZoom proyecta ataque/defensa sin mutar coordenadas y zonas entran en undo/redo', async () => {
  const full = createPitchMetrics(400, 600, { pitchZoom: 'full' });
  const atk = createPitchMetrics(400, 600, { pitchZoom: 'attack' });
  const pFull = full.pitchToScreen(0.9, 0.5);
  const pAtk = atk.pitchToScreen(0.9, 0.5);
  assert.ok(Math.abs(pAtk.y - atk.originY) < Math.abs(pFull.y - full.originY) * 1.5);
  const roundtrip = atk.screenToPitch(pAtk.x, pAtk.y);
  assert.ok(Math.abs(roundtrip.x - 0.9) < 0.01);
  assert.ok(Math.abs(roundtrip.y - 0.5) < 0.01);

  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.addZone({ x0: 0.6, y0: 0.2, x1: 0.8, y1: 0.5, label: 'ESPACIO', shape: 'ellipse' });
  assert.equal(store.getActiveBoard().zones.length, 1);
  assert.equal(store.undo(), true);
  assert.equal(store.getActiveBoard().zones.length, 0);
  if (store.persistTimer) clearTimeout(store.persistTimer);
});
