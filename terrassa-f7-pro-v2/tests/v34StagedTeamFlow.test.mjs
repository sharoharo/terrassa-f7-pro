import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

globalThis.window = { setTimeout, clearTimeout };

import { APP_VERSION, createSeedTeam } from '../src/data/defaults.js';
import { DB_VERSION, StorageAdapter } from '../src/services/storageAdapter.js';
import { SidelineStore } from '../src/state/store.js';
import {
  TRAINING_DRILLS,
  TRAINING_SESSION_TEMPLATES,
  resolveTrainingForTeam,
} from '../src/engines/trainingEngine.js';
import { renderStageScreens } from '../src/modes/stageScreens.js';
import { renderTopBar } from '../src/hud/topBar.js';
import { renderBottomDocks } from '../src/hud/bottomDocks.js';
import { renderLeftRail, renderRightRail } from '../src/hud/sideRails.js';
import { renderTrainingTimerPill } from '../src/hud/trainingTimerPill.js';

function createFullMemoryStorageV4() {
  const db = {
    teams: {},
    matches: {},
    players: [],
    playbook: [],
    telemetry: [],
    trainingTemplates: {},
    training: {},
    meta: {},
  };
  return {
    db,
    init: async () => 'memory-v4',
    saveTeam: async (t) => {
      db.teams[t.id] = structuredClone(t);
      return db.teams[t.id];
    },
    getTeam: async (id) => (db.teams[id] ? structuredClone(db.teams[id]) : null),
    listTeams: async () => Object.values(db.teams).map((t) => structuredClone(t)),
    deleteTeam: async (id) => { delete db.teams[id]; },

    saveMatch: async (m) => {
      db.matches[m.id] = structuredClone(m);
      db.meta.activeMatchId = m.id;
      if (m.team_id) {
        db.meta.activeMatchByTeam = { ...(db.meta.activeMatchByTeam || {}), [m.team_id]: m.id };
      }
      return db.matches[m.id];
    },
    getMatch: async (id) => (db.matches[id] ? structuredClone(db.matches[id]) : null),
    loadActiveMatch: async () => {
      const id = db.meta.activeMatchId;
      return id && db.matches[id] ? structuredClone(db.matches[id]) : null;
    },
    loadActiveMatchForTeam: async (teamId) => {
      const id = db.meta.activeMatchByTeam?.[teamId];
      if (id && db.matches[id]?.team_id === teamId) return structuredClone(db.matches[id]);
      const found = Object.values(db.matches).find((m) => m.team_id === teamId);
      return found ? structuredClone(found) : null;
    },
    listMatches: async ({ includeTests = true, teamId = null } = {}) => {
      let arr = Object.values(db.matches).map((m) => structuredClone(m));
      if (teamId) arr = arr.filter((m) => m.team_id === teamId);
      if (!includeTests) arr = arr.filter((m) => !(m.testMode || m.isTestMatch));
      return arr;
    },
    listMatchesByTeam: async (teamId, { includeTests = true } = {}) => {
      let arr = Object.values(db.matches)
        .filter((m) => m.team_id === teamId)
        .map((m) => structuredClone(m));
      if (!includeTests) arr = arr.filter((m) => !(m.testMode || m.isTestMatch));
      return arr;
    },
    deleteMatch: async (id) => { delete db.matches[id]; },
    clearMatchOnly: async (id) => {
      delete db.matches[id];
      db.telemetry = db.telemetry.filter((x) => x.matchId !== id);
    },
    deleteMatchesByTeam: async (teamId) => {
      Object.keys(db.matches).forEach((id) => {
        if (db.matches[id]?.team_id === teamId) delete db.matches[id];
      });
      if (db.meta.activeMatchByTeam) delete db.meta.activeMatchByTeam[teamId];
    },

    savePlayers: async (p) => { db.players = structuredClone(p); },
    loadPlayers: async () => structuredClone(db.players),
    addTelemetryEvent: async (e) => { db.telemetry.push(structuredClone(e)); },
    loadTelemetry: async (mid) => db.telemetry.filter((x) => !mid || x.matchId === mid),
    clearTelemetry: async (mid) => { db.telemetry = mid ? db.telemetry.filter((x) => x.matchId !== mid) : []; },
    savePlaybook: async (pb) => { db.playbook = structuredClone(pb); },
    loadPlaybook: async () => structuredClone(db.playbook),

    saveTrainingTemplate: async (tpl) => {
      db.trainingTemplates[tpl.id] = structuredClone(tpl);
      return db.trainingTemplates[tpl.id];
    },
    getTrainingTemplate: async (id) => (db.trainingTemplates[id] ? structuredClone(db.trainingTemplates[id]) : null),
    listTrainingTemplates: async () => Object.values(db.trainingTemplates).map((t) => structuredClone(t)),
    deleteTrainingTemplate: async (id) => { delete db.trainingTemplates[id]; },

    setTrainingItem: async (k, v) => { db.training[k] = structuredClone(v); },
    getTrainingItem: async (k) => (Object.prototype.hasOwnProperty.call(db.training, k) ? structuredClone(db.training[k]) : null),
    loadAllTraining: async () => structuredClone(db.training),
    clearTraining: async () => { db.training = {}; },

    setMeta: async (k, v) => { db.meta[k] = structuredClone(v); },
    getMeta: async (k) => (Object.prototype.hasOwnProperty.call(db.meta, k) ? structuredClone(db.meta[k]) : null),
    clearAll: async () => {
      db.teams = {};
      db.matches = {};
      db.players = [];
      db.playbook = [];
      db.telemetry = [];
      db.trainingTemplates = {};
      db.training = {};
      db.meta = {};
    },
  };
}

function fakeContainer() {
  return { hidden: true, className: '', innerHTML: '', dataset: {}, setAttribute() {}, querySelector: () => null };
}

function extractActions(html) {
  const out = [];
  const rx = /data-action="([^"]+)"/g;
  let m;
  while ((m = rx.exec(html))) out.push(m[1]);
  return out;
}

test('v3.4 (1): Arranque siembra Terrassa FC S12C (T26-27) con alias pepe/cristian, posiciones ordenadas y skills 1-5; borrar todos muestra Crear equipo', async () => {
  const storage = createFullMemoryStorageV4();
  const store = new SidelineStore(storage);
  await store.hydrate();

  assert.equal(store.state.teams.length, 1);
  const seed = store.getActiveTeam();
  assert.equal(seed.name, 'Terrassa FC S12C');
  assert.equal(seed.season, 'T26-27');
  assert.equal(seed.players.length, 10);

  const christian = seed.players.find((p) => p.id === 'p_pepe');
  assert.ok(christian);
  assert.equal(christian.name, 'Christian');
  assert.deepEqual(christian.aliases, ['pepe', 'cristian']);
  assert.equal(christian.primaryPos, 'ED');
  assert.deepEqual(christian.secondaryPos, ['DD']);
  assert.deepEqual(christian.skills, { ritmo: 5, gol: 2, defensa: 5, pase: 4, unoVsUno: 3, balonParado: 3 });

  const jairo = seed.players.find((p) => p.id === 'p_jairo');
  assert.equal(jairo.primaryPos, 'EI');
  assert.deepEqual(jairo.secondaryPos, ['DC', 'ED']);

  // Arranque con equipos existentes muestra Selector de equipo (con editar y crear)
  assert.equal(store.resolveStartupStage(), 'team-select');
  const stageEl = fakeContainer();
  renderStageScreens(stageEl, store);
  assert.equal(stageEl.hidden, false);
  assert.ok(stageEl.innerHTML.includes('Terrassa FC S12C'));
  assert.ok(stageEl.innerHTML.includes('T26-27'));
  assert.ok(stageEl.innerHTML.includes('data-action="team:create"'));
  assert.ok(stageEl.innerHTML.includes(`data-action="team:edit:${seed.id}"`));

  // Editar equipo actual y guardar
  store.openTeamEditor(seed.id);
  store.updateTeamEditorDraft({ name: 'Terrassa FC S12C Pro' });
  const editRes = await store.saveTeamEditor();
  assert.equal(editRes.ok, true);
  assert.equal(store.getActiveTeam().name, 'Terrassa FC S12C Pro');
  assert.equal(store.getNavStage(), 'team-hub');

  // Borrar todos los equipos -> muestra pantalla Crear equipo y NO resiembra automáticamente tras recargar
  await store.deleteTeam(seed.id);
  assert.equal(store.state.teams.length, 0);
  assert.equal(store.getNavStage(), 'team-editor');
  assert.equal(store.state.ui.teamEditor?.required, true);
  renderStageScreens(stageEl, store);
  assert.ok(stageEl.innerHTML.includes('Crear equipo'));

  const reloaded = new SidelineStore(storage);
  await reloaded.hydrate();
  assert.equal(reloaded.state.teams.length, 0);
  assert.equal(reloaded.resolveStartupStage(), 'team-editor');
  assert.equal(reloaded.state.ui.teamEditor?.required, true);

  if (store.persistTimer) clearTimeout(store.persistTimer);
  if (reloaded.persistTimer) clearTimeout(reloaded.persistTimer);
});

test('v3.4 (2 & 4): Hub del Equipo (Entreno + Partido + Cambiar equipo) y Flujo Partido estrictamente aislado por teamId', async () => {
  const storage = createFullMemoryStorageV4();
  const store = new SidelineStore(storage);
  await store.hydrate();
  const teamA = store.getActiveTeam();

  // Hub del Equipo con 2 tarjetas principales y botón discreto Cambiar equipo
  store.openTeamHub();
  const stageEl = fakeContainer();
  renderStageScreens(stageEl, store);
  assert.ok(stageEl.innerHTML.includes('data-action="nav:trainingMenu"'));
  assert.ok(stageEl.innerHTML.includes('data-action="nav:matchMenu"'));
  assert.ok(stageEl.innerHTML.includes('data-action="nav:teamSelect"'));
  assert.ok(stageEl.innerHTML.includes('Cambiar equipo'));

  // Crear partido nuevo para Team A usando su roster
  await store.openMatchMenu();
  store.openNewMatchSetup();
  renderStageScreens(stageEl, store);
  assert.ok(stageEl.innerHTML.includes('Partido nuevo'));
  assert.ok(stageEl.innerHTML.includes('Christian'));

  store.updateMatchCreateDraft({
    presetId: 'torneo',
    periodCount: 2,
    periodDurationSec: 720,
    rivalName: 'Sabadell B',
  });
  const matchA = await store.createAndStartMatchFromDraft();
  assert.ok(matchA);
  assert.equal(matchA.team_id, teamA.id);
  assert.equal(matchA.periodCount, 2);
  assert.equal(matchA.periodDurationSec, 720);
  assert.equal(matchA.rival.name, 'Sabadell B');
  assert.equal(store.getNavStage(), 'match-exec');
  assert.equal(store.getAppMode(), 'match');

  // Seguimiento de partido dedicado: sin ENTRENO · S1/4, sin conos de práctica, sin botón cruzado Entreno
  const topMatch = fakeContainer();
  renderTopBar(topMatch, store);
  assert.ok(topMatch.innerHTML.includes('topbar-score-bar'));
  assert.ok(topMatch.innerHTML.includes('Sabadell B'));
  assert.equal(topMatch.innerHTML.includes('ENTRENO'), false);
  assert.equal(topMatch.innerHTML.includes('topbar-training-btn'), false);
  assert.equal(store.getActiveBoard().extraItems.length, 0);

  const pillMatch = fakeContainer();
  renderTrainingTimerPill(pillMatch, store);
  assert.equal(pillMatch.hidden, true);
  assert.equal(pillMatch.innerHTML, '');

  // Crear un segundo equipo (Team B) y crear un partido distinto -> aislamiento estricto por teamId
  store.openTeamEditor(null);
  store.updateTeamEditorDraft({ name: 'Rubí F7 Alevín', shortName: 'RUBI', season: 'T26-27', color: '#0284c7' });
  const resB = await store.saveTeamEditor();
  assert.equal(resB.ok, true);
  const teamB = resB.team;

  await store.openMatchMenu();
  assert.equal(store.state.teamMatches.length, 0, 'Team B no debe ver partidos de Team A');
  renderStageScreens(stageEl, store);
  assert.equal(stageEl.innerHTML.includes('Sabadell B'), false, 'Lista de partidos de Team B no filtra partidos de Team A');

  store.openNewMatchSetup();
  store.updateMatchCreateDraft({ rivalName: 'Matadepera C', periodCount: 4, periodDurationSec: 900 });
  const matchB = await store.createAndStartMatchFromDraft();
  assert.equal(matchB.team_id, teamB.id);

  // Volver a Team A y verificar que SOLO aparecen partidos de Team A
  await store.selectTeam(teamA.id, { goToHub: false });
  await store.openMatchMenu();
  assert.equal(store.state.teamMatches.some((m) => m.id === matchA.id), true);
  assert.equal(store.state.teamMatches.some((m) => m.id === matchB.id), false);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v3.4 (3): Flujo Entreno — resolveTrainingForTeam sin mutar plantilla base + Ejecutor dedicado ejercicio a ejercicio sin HUD de partido', async () => {
  const teamA = createSeedTeam('team_a');
  const teamB = {
    id: 'team_b',
    name: 'CE Sabadell S12',
    shortName: 'SABADELL',
    color: '#0284c7',
    players: [
      { id: 'b_gk', name: 'Marc', dorsal: 1, primaryPos: 'P', secondaryPos: [], available: true },
      { id: 'b_di', name: 'Pol', dorsal: 3, primaryPos: 'DI', secondaryPos: ['C'], available: true },
      { id: 'b_c',  name: 'Nil', dorsal: 4, primaryPos: 'C', secondaryPos: ['DD'], available: true },
      { id: 'b_dd', name: 'Pau', dorsal: 2, primaryPos: 'DD', secondaryPos: ['ED'], available: true },
      { id: 'b_mc', name: 'Iker', dorsal: 6, primaryPos: 'MC', secondaryPos: ['C'], available: true },
      { id: 'b_ei', name: 'Biel', dorsal: 11, primaryPos: 'EI', secondaryPos: ['DC'], available: true },
      { id: 'b_ed', name: 'Arnau', dorsal: 7, primaryPos: 'ED', secondaryPos: ['DC'], available: true },
      { id: 'b_dc', name: 'Jan', dorsal: 9, primaryPos: 'DC', secondaryPos: ['EI'], available: true },
    ],
  };

  // Plantilla congelada en profundidad para demostrar 0 mutación
  const baseTemplate = Object.freeze({
    id: 'tpl_custom_01',
    name: 'Salida y Transición',
    date: '2027-01-15',
    reusable: true,
    drillIds: Object.freeze(['drill_sal_4v3', 'drill_pos_4v4', 'drill_fin_1v1']),
    drillConfigs: Object.freeze({ drill_sal_4v3: Object.freeze({ series: 4, workSec: 180, restSec: 45 }) }),
  });
  const baseDrillSnapshot = JSON.stringify(TRAINING_DRILLS.find((d) => d.id === 'drill_sal_4v3'));

  const resolvedA = resolveTrainingForTeam(baseTemplate, teamA);
  const resolvedB = resolveTrainingForTeam(baseTemplate, teamB);

  assert.equal(resolvedA.teamId, 'team_a');
  assert.equal(resolvedB.teamId, 'team_b');
  assert.equal(resolvedA.drills.length, 3);
  assert.equal(resolvedB.drills.length, 3);
  assert.equal(resolvedA.drills[0].series, 4);

  // Portero de Team A es Akon; portero de Team B es Marc (y copia de coaching adaptada sin mutar plantilla base)
  const gkA = resolvedA.drills[0].assignments.find((a) => a.slot === 'P');
  const gkB = resolvedB.drills[0].assignments.find((a) => a.slot === 'P');
  assert.equal(gkA.playerName, 'Akon');
  assert.equal(gkB.playerName, 'Marc');
  assert.ok(resolvedB.drills[0].coachingPoints.some((pt) => pt.includes('Marc')));
  assert.equal(JSON.stringify(TRAINING_DRILLS.find((d) => d.id === 'drill_sal_4v3')), baseDrillSnapshot, 'TRAINING_DRILLS intacto');

  // Probar flujo completo en SidelineStore (submenú Entreno + guardar plantilla + Ejecutor ejercicio a ejercicio)
  const storage = createFullMemoryStorageV4();
  const store = new SidelineStore(storage);
  await store.hydrate();

  store.openTrainingMenu();
  const stageEl = fakeContainer();
  renderStageScreens(stageEl, store);
  assert.ok(stageEl.innerHTML.includes('Entreno nuevo'));
  assert.ok(stageEl.innerHTML.includes('Entreno existente'));
  assert.ok(stageEl.innerHTML.includes(TRAINING_SESSION_TEMPLATES[0].label));

  // Guardar sesión como plantilla reutilizable
  store.state.ui.trainingSessionIds = ['drill_sal_4v3', 'drill_pos_4v4', 'drill_fin_1v1'];
  const saved = store.saveCurrentTrainingSession({ asNew: true, name: 'Mi Entreno Reutilizable', date: '2027-01-16' });
  assert.ok(storage.db.trainingTemplates[saved.id], 'Guardada en store trainingTemplates');

  // Lanzar en Ejecutor de entreno y avanzar/retroceder ejercicio a ejercicio
  const step0 = store.launchTrainingForActiveTeam(saved, { startIndex: 0, autoStart: false });
  assert.equal(store.getNavStage(), 'training-exec');
  assert.equal(store.getAppMode(), 'training');
  assert.equal(step0.drillIndex, 0);
  assert.equal(step0.totalDrills, 3);

  const topTrain = fakeContainer();
  const bottomTrain = fakeContainer();
  const leftTrain = fakeContainer();
  const rightTrain = fakeContainer();
  renderTopBar(topTrain, store);
  renderBottomDocks(bottomTrain, store);
  renderLeftRail(leftTrain, store);
  renderRightRail(rightTrain, store);

  assert.ok(topTrain.innerHTML.includes('Ej.1/3'));
  assert.ok(topTrain.innerHTML.includes('S1/'));
  assert.equal(topTrain.innerHTML.includes('0-0'), false, 'Sin marcador 0-0 en Ejecutor de entreno');
  assert.equal(topTrain.innerHTML.includes('match-progress-bar'), false, 'Sin P1-P4 en Ejecutor de entreno');
  assert.equal(bottomTrain.innerHTML.includes('/2p'), false, 'Sin 2/2p en Ejecutor de entreno');
  assert.equal(bottomTrain.innerHTML.includes('BANQUILLO'), false, 'Sin HUD de banquillo en Ejecutor de entreno');
  assert.ok(bottomTrain.innerHTML.includes('data-action="training:prevDrill"'));
  assert.ok(bottomTrain.innerHTML.includes('data-action="training:nextDrill"'));

  // Cero data-action duplicados en Ejecutor de entreno
  const trActions = [
    ...extractActions(topTrain.innerHTML),
    ...extractActions(leftTrain.innerHTML),
    ...extractActions(rightTrain.innerHTML),
    ...extractActions(bottomTrain.innerHTML),
  ];
  assert.equal(new Set(trActions).size, trActions.length, `Acciones duplicadas en Ejecutor: ${trActions.join(', ')}`);

  // Avance y retroceso ejercicio a ejercicio
  const step1 = store.nextTrainingSessionDrill();
  assert.equal(step1.drillIndex, 1);
  assert.equal(step1.drillId, 'drill_pos_4v4');
  const back0 = store.prevTrainingSessionDrill();
  assert.equal(back0.drillIndex, 0);
  assert.equal(back0.drillId, 'drill_sal_4v3');

  if (store.persistTimer) clearTimeout(store.persistTimer);
  if (store.trainingPersistTimer) clearTimeout(store.trainingPersistTimer);
});

test('v4.1 (5): sw.js actualizado, StorageAdapter DB v4 con fallback y documentación del esquema IndexedDB', async () => {
  assert.equal(DB_VERSION, 4);
  assert.equal(APP_VERSION, 'v4.1');

  const swText = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.ok(swText.includes("CACHE_NAME = 'terrassa-f7-pro-v4.1-shell-v1'"));
  assert.ok(swText.includes("'../src/modes/stageScreens.js'"));

  const docText = fs.readFileSync(new URL('../docs/indexeddb-schema.md', import.meta.url), 'utf8');
  assert.ok(docText.includes('`teams`'));
  assert.ok(docText.includes('`matches`'));
  assert.ok(docText.includes('`trainingTemplates`'));
  assert.ok(docText.includes('by_team_id'));

  // Verificar StorageAdapter real sobre localStorage fallback (teams + matches por teamId + trainingTemplates)
  const memLS = new Map();
  globalThis.localStorage = {
    getItem: (k) => (memLS.has(k) ? memLS.get(k) : null),
    setItem: (k, v) => memLS.set(k, String(v)),
    removeItem: (k) => memLS.delete(k),
  };
  try {
    const adapter = new StorageAdapter();
    await adapter.init();
    const tA = createSeedTeam('team_alpha');
    const tB = createSeedTeam('team_beta');
    await adapter.saveTeam(tA);
    await adapter.saveTeam(tB);
    const listed = await adapter.listTeams();
    assert.equal(listed.length, 2);

    await adapter.saveMatch({ id: 'm_a1', team_id: 'team_alpha', score: { team: 1, rival: 0 } });
    await adapter.saveMatch({ id: 'm_b1', team_id: 'team_beta', score: { team: 2, rival: 2 } });
    assert.equal((await adapter.listMatchesByTeam('team_alpha')).length, 1);
    assert.equal((await adapter.listMatchesByTeam('team_beta')).length, 1);

    await adapter.saveTrainingTemplate({ id: 'tpl_1', name: 'Plantilla Test', drillIds: ['drill_ron_4v2'] });
    assert.equal((await adapter.listTrainingTemplates()).length, 1);
  } finally {
    delete globalThis.localStorage;
  }
});
