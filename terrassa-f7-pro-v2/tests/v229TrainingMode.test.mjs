import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import { APP_VERSION } from '../src/data/defaults.js';
import {
  TRAINING_DRILLS,
  advanceTrainingTimerPhase,
  createTrainingTimerState,
  estimateSessionDurationMin,
  filterTrainingDrills,
  resolveDrillToPlayers,
  tickTrainingTimer,
} from '../src/engines/trainingEngine.js';
import { SidelineStore } from '../src/state/store.js';
import { buildTrainingViewData, renderTrainingModal } from '../src/modes/trainingModal.js';
import { renderTrainingTimerPill } from '../src/hud/trainingTimerPill.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { renderPartsQuickPopover } from '../src/hud/partsQuickPopover.js';
import { VoiceCommands } from '../src/services/voiceCommands.js';

function createMemoryStorage() {
  const db = { match: null, players: [], playbook: [], telemetry: [], meta: {} };
  return {
    init: async () => 'memory',
    saveMatch: async (m) => { db.match = structuredClone(m); return db.match; },
    loadActiveMatch: async () => (db.match ? structuredClone(db.match) : null),
    savePlayers: async (p) => { db.players = structuredClone(p); },
    loadPlayers: async () => structuredClone(db.players),
    addTelemetryEvent: async (e) => { db.telemetry.push(e); },
    loadTelemetry: async (mid) => db.telemetry.filter((x) => !mid || x.matchId === mid),
    clearTelemetry: async (mid) => { db.telemetry = mid ? db.telemetry.filter((x) => x.matchId !== mid) : []; },
    savePlaybook: async (pb) => { db.playbook = structuredClone(pb); },
    loadPlaybook: async () => structuredClone(db.playbook),
    setMeta: async (k, v) => { db.meta[k] = v; },
    getMeta: async (k) => db.meta[k] ?? null,
    clearAll: async () => { db.match = null; db.players = []; db.playbook = []; db.telemetry = []; db.meta = {}; },
  };
}

function fakeContainer() {
  return { hidden: true, className: '', innerHTML: '', dataset: {}, querySelector: () => null };
}

test('v2.29: catálogo de ejercicios F7 S12C, adaptación a jugadores reales y motor de cronómetro de series (trabajo -> descanso -> completado)', () => {
  assert.ok(TRAINING_DRILLS.length >= 8);
  assert.ok(filterTrainingDrills('POS').length >= 2);
  assert.ok(estimateSessionDurationMin(['drill_ron_4v2', 'drill_sal_4v3']) > 15);

  const t0 = 1_000_000;
  const timer = createTrainingTimerState({
    drillId: 'drill_ron_4v2',
    series: 2,
    workSec: 60,
    restSec: 30,
    autoStart: true,
    nowMs: t0,
  });
  assert.equal(timer.phase, 'work');
  assert.equal(timer.currentSeries, 1);

  // Al llegar a 9s restantes salta aviso de últimos 10 segundos
  const r10 = tickTrainingTimer(timer, t0 + 51_000);
  assert.equal(r10.cue?.kind, 'warn10');

  // Al completar los 60s pasa a fase descanso de 30s
  const rRest = tickTrainingTimer(timer, t0 + 60_500);
  assert.equal(rRest.cue?.kind, 'rest_start');
  assert.equal(timer.phase, 'rest');
  assert.equal(timer.remainingSec, 30);

  // Saltar fase pasa a Serie 2 trabajo
  const rS2 = advanceTrainingTimerPhase(timer, t0 + 65_000);
  assert.equal(rS2.cue?.kind, 'work_start');
  assert.equal(timer.phase, 'work');
  assert.equal(timer.currentSeries, 2);

  // Terminar Serie 2 marca ejercicio completado
  const rDone = advanceTrainingTimerPhase(timer, t0 + 125_000);
  assert.equal(rDone.cue?.kind, 'done');
  assert.equal(timer.phase, 'done');
  assert.equal(timer.running, false);
});

test('v2.29: cargar ejercicio en pizarra coloca conos/zonas/jugadores reales y salir restaura intacto el partido oficial', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.autoGenerateAllParts();

  const boardBefore = structuredClone(store.getActiveBoard());
  const homeSnapshotBefore = boardBefore.homeTokens.map((t) => `${t.slot}:${t.playerId}:${t.x.toFixed(2)}`);

  // Abrir modal, elegir Salida 4+P vs 3 y configurar 4×2m
  store.openTrainingModal('drill_sal_4v3');
  assert.equal(store.state.ui.trainingOpen, true);
  store.setTrainingConfig({ series: 4, workSec: 120, restSec: 30 });

  const modalEl = fakeContainer();
  renderTrainingModal(modalEl, store);
  assert.equal(modalEl.hidden, false);
  assert.ok(modalEl.innerHTML.includes('Modo Entrenamiento'));
  assert.ok(modalEl.innerHTML.includes('Salida de balón 4+P vs 3'));
  assert.ok(modalEl.innerHTML.includes('data-action="training:start:drill_sal_4v3"'));

  // Cargar ejercicio en campo
  const active = store.startTrainingDrillOnPitch('drill_sal_4v3', { autoStart: true });
  assert.ok(active);
  assert.equal(store.state.ui.trainingOpen, false);
  assert.equal(active.timer.totalSeries, 4);
  assert.equal(active.timer.workSec, 120);

  const liveBoard = store.getActiveBoard();
  assert.ok(liveBoard.extraItems.length >= 4, 'Debe cargar conos en el campo');
  assert.ok(liveBoard.zones.length >= 1, 'Debe cargar zona táctica del ejercicio');
  assert.ok(liveBoard.vectors.length >= 2, 'Debe cargar flechas de referencia');
  // Portero natural (Akon) asignado al slot P
  const gkToken = liveBoard.homeTokens.find((t) => t.slot === 'P');
  const gkPlayer = store.getPlayerById(gkToken.playerId);
  assert.equal(gkPlayer?.primaryPos, 'P');

  // Renderizar píldora flotante del cronómetro de series
  const pillEl = fakeContainer();
  renderTrainingTimerPill(pillEl, store);
  assert.equal(pillEl.hidden, false);
  assert.ok(pillEl.innerHTML.includes('ENTRENO · S1/4 · TRABAJO'));
  assert.ok(pillEl.innerHTML.includes('data-action="training:timerToggle"'));
  assert.ok(pillEl.innerHTML.includes('data-action="training:exit"'));

  // Salir del modo entrenamiento restaura el partido exactamente como estaba
  assert.equal(store.exitTrainingMode({ restoreBoard: true }), true);
  assert.equal(store.state.ui.trainingActive, null);
  const restored = store.getActiveBoard().homeTokens.map((t) => `${t.slot}:${t.playerId}:${t.x.toFixed(2)}`);
  assert.deepEqual(restored, homeSnapshotBefore);
  assert.equal(store.getActiveBoard().extraItems.length, boardBefore.extraItems.length);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.29: sesión del día, comandos de voz de entrenamiento, accesos UI y caché sw.js v2.29', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  // Añadir y quitar ejercicio de la sesión del día
  assert.equal(store.toggleTrainingSessionDrill('drill_pos_4v4'), true);
  const vd = buildTrainingViewData(store);
  assert.ok(vd.sessionIds.includes('drill_pos_4v4'));
  assert.equal(store.toggleTrainingSessionDrill('drill_pos_4v4'), false);

  // Comandos de voz
  const spoken = [];
  const coach = { say: (m) => { spoken.push(m); return true; }, stopAll: () => {}, repeatLast: () => {} };
  const vc = new VoiceCommands({ store, coach });

  const rOpen = vc.executeTranscript('modo entrenamiento');
  assert.equal(rOpen.ok, true);
  assert.equal(rOpen.intent, 'training_open');
  assert.equal(store.state.ui.trainingOpen, true);

  store.startTrainingDrillOnPitch('drill_ron_4v2', { autoStart: false });
  const rStart = vc.executeTranscript('iniciar serie');
  assert.equal(rStart.ok, true);
  assert.equal(store.state.ui.trainingActive.timer.running, true);

  const rSkip = vc.executeTranscript('siguiente serie');
  assert.equal(rSkip.ok, true);
  assert.equal(store.state.ui.trainingActive.timer.phase, 'rest');

  const rExit = vc.executeTranscript('salir entrenamiento');
  assert.equal(rExit.ok, true);
  assert.equal(store.state.ui.trainingActive, null);

  // Aislamiento v3.4: el drawer de Jugadas y la Vista rápida de partes en Partido ya NO mezclan accesos de Entreno
  const drawerEl = fakeContainer();
  store.setDrawer('playbook');
  renderDrawer(drawerEl, store);
  assert.equal(drawerEl.innerHTML.includes('data-action="training:open"'), false);

  store.setDrawer(null);
  store.togglePartsQuick(true);
  const popEl = fakeContainer();
  renderPartsQuickPopover(popEl, store);
  assert.equal(popEl.innerHTML.includes('data-action="training:open"'), false);

  // Versión v2.29 y caché sw.js con los 3 nuevos módulos
  assert.match(APP_VERSION, /^(?:v2\.(29|[3-9]\d)|v[3-9]\.\d+)$/);
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(29|[3-9]\d)|v[3-9]\.\d+)-/);
  assert.ok(swText.includes("'../src/engines/trainingEngine.js'"));
  assert.ok(swText.includes("'../src/hud/trainingTimerPill.js'"));
  assert.ok(swText.includes("'../src/modes/trainingModal.js'"));

  if (store.persistTimer) clearTimeout(store.persistTimer);
});
