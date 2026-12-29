import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import {
  APP_VERSION,
  F7_POSITIONS,
  F7_POSITION_LABELS,
  FORMATIONS,
  RIVAL_FORMATION_IDS,
  buildRivalPositions,
  createSeedPlayers,
} from '../src/data/defaults.js';
import {
  POSITION_KEY_SKILL,
  generateLineup,
  suggestBlueCardReplacement,
} from '../src/engines/lineupEngine.js';
import {
  RIVAL_FORM_COUNTERS,
  computeStrategyRecommendation,
} from '../src/engines/strategyEngine.js';
import { normalizeVoiceText } from '../src/services/voiceNormalizer.js';
import { findPlayerByNameOrDorsal } from '../src/state/slices/playersSlice.js';
import { SidelineStore } from '../src/state/store.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { renderTopBar } from '../src/hud/topBar.js';
import { renderConfigView } from '../src/modes/configView.js';

function createMemoryStorage(initialPlayers = []) {
  const db = {
    match: null,
    players: initialPlayers,
    playbook: [],
    telemetry: [],
    meta: {},
  };
  return {
    db,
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
  return { hidden: false, className: '', innerHTML: '', dataset: {} };
}

test('v2.21: catálogo oficial de 10 posiciones F7, POSITION_KEY_SKILL y corrección D10 en secondaryPos', async () => {
  assert.deepEqual(F7_POSITIONS, ['P', 'DD', 'DI', 'C', 'BD', 'BI', 'MC', 'ED', 'EI', 'DC']);
  for (const pos of F7_POSITIONS) {
    assert.ok(F7_POSITION_LABELS[pos], `falta etiqueta para ${pos}`);
    assert.ok(Array.isArray(POSITION_KEY_SKILL[pos]) && POSITION_KEY_SKILL[pos].length === 2, `falta POSITION_KEY_SKILL para ${pos}`);
  }

  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  // Corrección D10: añadir o quitar una posición secundaria NUNCA reemplaza a otra existente
  const mael = store.getPlayerById('p_mael');
  assert.deepEqual(mael.secondaryPos, ['C', 'DI']);
  store.togglePlayerSecondaryPos('p_mael', 'BD');
  assert.deepEqual(store.getPlayerById('p_mael').secondaryPos, ['C', 'DI', 'BD']);
  store.togglePlayerSecondaryPos('p_mael', 'MC');
  assert.deepEqual(store.getPlayerById('p_mael').secondaryPos, ['C', 'DI', 'BD', 'MC']);
  store.togglePlayerSecondaryPos('p_mael', 'DI');
  assert.deepEqual(store.getPlayerById('p_mael').secondaryPos, ['C', 'BD', 'MC']);

  // En el editor de jugadores aparecen las 10 posiciones y el botón Restaurar plantilla base
  store.state.ui.editingPlayerId = 'p_mael';
  store.setDrawer('players');
  const drawerEl = fakeContainer();
  renderDrawer(drawerEl, store);
  for (const pos of ['BD', 'BI', 'MC']) {
    assert.ok(drawerEl.innerHTML.includes(`>${pos}`), `editor debe listar ${pos}`);
  }
  assert.ok(drawerEl.innerHTML.includes('data-action="players:restoreSeed"'));
  assert.ok(drawerEl.innerHTML.includes('Restaurar plantilla base'));

  // Ajustes -> Plantilla también lista las 10 columnas y el botón Restaurar plantilla base
  store.setMode('config');
  store.state.ui.configTab = 'squad';
  const cfgEl = fakeContainer();
  renderConfigView(cfgEl, store);
  for (const pos of ['BD', 'BI', 'MC']) {
    assert.ok(cfgEl.innerHTML.includes(`data-matrix-slot="${pos}"`), `matriz debe incluir ${pos}`);
  }
  assert.ok(cfgEl.innerHTML.includes('data-action="players:restoreSeed"'));

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.21: esquemas 1-2-1-2 y 3-1-2 en selectores propio/rival, coordenadas verticales y strategyEngine', async () => {
  assert.ok(FORMATIONS['1-2-1-2'], 'falta esquema 1-2-1-2');
  assert.ok(FORMATIONS['3-1-2'], 'falta esquema 3-1-2');
  assert.ok(RIVAL_FORMATION_IDS.includes('1-2-1-2'));
  assert.ok(RIVAL_FORMATION_IDS.includes('3-1-2'));

  const slots1212 = FORMATIONS['1-2-1-2'].positions.map((p) => p.slot);
  assert.deepEqual([...slots1212].sort(), ['C', 'DD', 'DI', 'ED', 'EI', 'MC', 'P']);

  const slots312 = FORMATIONS['3-1-2'].positions.map((p) => p.slot);
  assert.deepEqual([...slots312].sort(), ['C', 'DD', 'DI', 'ED', 'EI', 'MC', 'P']);

  for (const fid of ['1-2-1-2', '3-1-2']) {
    for (const pos of FORMATIONS[fid].positions) {
      assert.ok(pos.x > 0 && pos.x < 0.55 && pos.y > 0.1 && pos.y < 0.9, `coordenadas inválidas en ${fid} ${pos.slot}`);
    }
    const rivalToks = buildRivalPositions(fid, false);
    assert.equal(rivalToks.length, 7);
    assert.ok(rivalToks.some((t) => t.slot === 'MC'));
    assert.ok(RIVAL_FORM_COUNTERS[fid], `falta RIVAL_FORM_COUNTERS para ${fid}`);
  }

  // Recomendación táctica contra 1-2-1-2 y 3-1-2
  const recVs1212 = computeStrategyRecommendation({
    scores: { home: 0, away: 0 },
    mode: 'part1',
    rival: { formation: '1-2-1-2', style: { block: 'mid', buildUp: 'short', transitions: 'controlled' }, threats: [] },
  });
  assert.equal(recVs1212.recommendedFormation, '3-1-2');

  const recVs312 = computeStrategyRecommendation({
    scores: { home: 0, away: 0 },
    mode: 'part1',
    rival: { formation: '3-1-2', style: { block: 'mid', buildUp: 'short', transitions: 'controlled' }, threats: [] },
  });
  assert.equal(recVs312.recommendedFormation, '1-2-1-2');

  // TopBar incluye ambos esquemas en selectores propio y rival
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  const topEl = fakeContainer();
  renderTopBar(topEl, store);
  assert.ok(topEl.innerHTML.includes('value="1-2-1-2"'));
  assert.ok(topEl.innerHTML.includes('value="3-1-2"'));

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.21: plantilla semilla Terrassa FC S12C (10 jugadores), sin sobrescritura silenciosa y prioridad por índice en secondaryPos[]', async () => {
  const { players, matrix } = createSeedPlayers();
  assert.equal(players.length, 10);

  const expected = [
    { id: 'p_akon',   dorsal: 25, name: 'Akon',   primaryPos: 'P',  secondaryPos: [] },
    { id: 'p_mael',   dorsal: 4,  name: 'Mael',   primaryPos: 'DD', secondaryPos: ['C', 'DI'] },
    { id: 'p_pepe',   dorsal: 3,  name: 'Pepe',   primaryPos: 'DD', secondaryPos: ['C', 'DI'], aliases: ['cristian'] },
    { id: 'p_dani',   dorsal: 18, name: 'Dani',   primaryPos: 'DI', secondaryPos: ['BI', 'MC', 'C', 'BD'] },
    { id: 'p_enzo',   dorsal: 7,  name: 'Enzo',   primaryPos: 'BD', secondaryPos: ['ED', 'MC', 'DC', 'EI', 'DI', 'DD'] },
    { id: 'p_montes', dorsal: 5,  name: 'Montes', primaryPos: 'MC', secondaryPos: ['DC', 'BD', 'BI'] },
    { id: 'p_jairo',  dorsal: 10, name: 'Jairo',  primaryPos: 'DC', secondaryPos: ['ED', 'EI', 'BD', 'BI', 'DD', 'DI'] },
    { id: 'p_fructu', dorsal: 9,  name: 'Fructu', primaryPos: 'EI', secondaryPos: ['ED', 'BI', 'BD'] },
    { id: 'p_luc',    dorsal: 14, name: 'Luc',    primaryPos: 'DC', secondaryPos: ['ED', 'EI', 'BD', 'BI'] },
    { id: 'p_nelson', dorsal: 11, name: 'Nelson', primaryPos: 'DC', secondaryPos: ['ED', 'EI', 'BD', 'BI'] },
  ];

  expected.forEach((spec, idx) => {
    const p = players[idx];
    assert.equal(p.id, spec.id);
    assert.equal(p.dorsal, spec.dorsal);
    assert.equal(p.name, spec.name);
    assert.equal(p.primaryPos, spec.primaryPos);
    assert.deepEqual(p.secondaryPos, spec.secondaryPos);
    if (spec.aliases) assert.deepEqual(p.aliases, spec.aliases);
  });

  // Orden de secondaryPos[] en lineupEngine: índice 0 gana a índice 2 aunque el segundo tenga mayores skills
  const testSquad = [
    { id: 'gk', name: 'Akon', dorsal: 25, isGK: true, available: true, status: 'available', primaryPos: 'P', secondaryPos: [], skills: { ritmo: 3, gol: 1, defensa: 4, pase: 4, unoVsUno: 2, balonParado: 3 } },
    { id: 'firstSec', name: 'Prioridad0', dorsal: 1, available: true, status: 'available', primaryPos: 'DD', secondaryPos: ['MC', 'C'], skills: { ritmo: 2, gol: 2, defensa: 2, pase: 2, unoVsUno: 2, balonParado: 2 } },
    { id: 'lateSec', name: 'Prioridad2', dorsal: 2, available: true, status: 'available', primaryPos: 'DI', secondaryPos: ['BI', 'C', 'MC'], skills: { ritmo: 5, gol: 5, defensa: 5, pase: 5, unoVsUno: 5, balonParado: 5 } },
    { id: 'd1', name: 'D1', dorsal: 3, available: true, status: 'available', primaryPos: 'C', secondaryPos: [], skills: { ritmo: 3, gol: 2, defensa: 4, pase: 3, unoVsUno: 3, balonParado: 3 } },
    { id: 'd2', name: 'D2', dorsal: 4, available: true, status: 'available', primaryPos: 'DD', secondaryPos: [], skills: { ritmo: 3, gol: 2, defensa: 4, pase: 3, unoVsUno: 3, balonParado: 3 } },
    { id: 'd3', name: 'D3', dorsal: 5, available: true, status: 'available', primaryPos: 'DI', secondaryPos: [], skills: { ritmo: 3, gol: 2, defensa: 4, pase: 3, unoVsUno: 3, balonParado: 3 } },
    { id: 'e1', name: 'E1', dorsal: 6, available: true, status: 'available', primaryPos: 'ED', secondaryPos: [], skills: { ritmo: 4, gol: 3, defensa: 2, pase: 3, unoVsUno: 4, balonParado: 3 } },
    { id: 'e2', name: 'E2', dorsal: 7, available: true, status: 'available', primaryPos: 'EI', secondaryPos: [], skills: { ritmo: 4, gol: 3, defensa: 2, pase: 3, unoVsUno: 4, balonParado: 3 } },
  ];

  const lineup = generateLineup({
    players: testSquad,
    matrix: {},
    formation: '3-1-2',
    periodIndex: 0,
    rules: { minPeriodsPerPlayer: 2, periodCount: 4 },
  });
  assert.equal(lineup.starters.MC, 'firstSec', 'índice 0 en secondaryPos[] debe tener prioridad antes que skills');

  const sub = suggestBlueCardReplacement({
    lockedPlayerId: 'd1',
    slot: 'MC',
    benchIds: ['firstSec', 'lateSec'],
    players: testSquad,
    matrix: {},
    rules: { minPeriodsPerPlayer: 2, periodCount: 4 },
  });
  assert.equal(sub.suggestedPlayer?.id, 'firstSec', 'relevo también respeta orden de secondaryPos[]');

  // Arranque limpio con jugadores ya guardados en IndexedDB NO los sobrescribe en silencio
  const customSaved = [
    { id: 'custom_1', name: 'Personalizado', dorsal: 99, primaryPos: 'P', secondaryPos: [], skills: { ritmo: 3, gol: 3, defensa: 3, pase: 3, unoVsUno: 3, balonParado: 3 } },
  ];
  const storeSaved = new SidelineStore(createMemoryStorage(customSaved));
  await storeSaved.hydrate();
  assert.equal(storeSaved.state.match.players.length, 1);
  assert.equal(storeSaved.state.match.players[0].name, 'Personalizado');

  // Botón explícito Restaurar plantilla base sí restaura los 10 de Terrassa FC S12C sin contaminar stats
  const restoredCount = await storeSaved.restoreSeedPlayers();
  assert.equal(restoredCount, 10);
  assert.equal(storeSaved.state.match.players[0].name, 'Akon');
  assert.equal(storeSaved.state.match.players[0].dorsal, 25);
  assert.equal(storeSaved.state.match.score.events.length, 0);

  // Matriz generada cubre las 10 posiciones
  assert.equal(Object.keys(matrix.p_enzo).length, 10);

  if (storeSaved.persistTimer) clearTimeout(storeSaved.persistTimer);
});

test('v2.21: voiceNormalizer reconoce cristian como alias de Pepe (#3) y esquemas 1-2-1-2 y 3-1-2 + sw.js v2.21', () => {
  assert.equal(normalizeVoiceText('entra cristian por el cuatro'), 'entra pepe por 4');
  assert.equal(normalizeVoiceText('tarjeta azul para Cristián'), 'tarjeta azul para pepe');
  assert.equal(normalizeVoiceText('nuestro esquema uno dos uno dos'), 'nuestro esquema 1-2-1-2');
  assert.equal(normalizeVoiceText('esquema rival tres uno dos'), 'esquema rival 3-1-2');
  assert.equal(normalizeVoiceText('portero el veinticinco'), 'portero 25');

  const { players } = createSeedPlayers();
  const foundByAlias = findPlayerByNameOrDorsal({ players }, 'cristian');
  assert.equal(foundByAlias?.id, 'p_pepe');
  assert.equal(foundByAlias?.dorsal, 3);
  const foundByNormalized = findPlayerByNameOrDorsal({ players }, 'pepe');
  assert.equal(foundByNormalized?.id, 'p_pepe');

  assert.equal(APP_VERSION, 'v2.21');
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-v2\.21-/);
});
