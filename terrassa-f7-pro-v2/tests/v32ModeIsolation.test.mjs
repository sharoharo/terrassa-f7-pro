import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

globalThis.window = { setTimeout, clearTimeout };

import { APP_VERSION } from '../src/data/defaults.js';
import { StorageAdapter } from '../src/services/storageAdapter.js';
import { SidelineStore } from '../src/state/store.js';
import { renderTopBar } from '../src/hud/topBar.js';
import { renderBottomDocks } from '../src/hud/bottomDocks.js';
import { renderLeftRail, renderRightRail, renderRightEdgeHandle } from '../src/hud/sideRails.js';
import { renderTrainingTimerPill } from '../src/hud/trainingTimerPill.js';
import { renderBreakBanner } from '../src/hud/breakBanner.js';
import { renderPartsQuickPopover } from '../src/hud/partsQuickPopover.js';
import { renderPopovers } from '../src/hud/popovers.js';
import { renderPlayEditorBar } from '../src/hud/playEditorBar.js';
import { renderTokensLayer } from '../src/layers/tokensLayer.js';
import { createPitchMetrics } from '../src/pitch/renderer.js';
import { evaluateVoiceAlerts } from '../src/services/voiceCoach.js';
import { resolveDrillToPlayers, getTrainingDrillById } from '../src/engines/trainingEngine.js';

function createIsolatedStorage() {
  const db = {
    matches: {},
    players: [],
    playbook: [],
    telemetry: [],
    training: {},
    meta: {},
    saveMatchCalls: 0,
    setTrainingCalls: 0,
  };
  return {
    db,
    init: async () => 'memory-v3',
    saveMatch: async (m) => {
      db.saveMatchCalls += 1;
      db.matches[m.id] = structuredClone(m);
      db.meta.activeMatchId = m.id;
      return db.matches[m.id];
    },
    loadActiveMatch: async () => {
      const id = db.meta.activeMatchId;
      return id && db.matches[id] ? structuredClone(db.matches[id]) : null;
    },
    savePlayers: async (p) => { db.players = structuredClone(p); },
    loadPlayers: async () => structuredClone(db.players),
    addTelemetryEvent: async (e) => { db.telemetry.push(e); },
    loadTelemetry: async (mid) => db.telemetry.filter((x) => !mid || x.matchId === mid),
    clearTelemetry: async (mid) => { db.telemetry = mid ? db.telemetry.filter((x) => x.matchId !== mid) : []; },
    savePlaybook: async (pb) => { db.playbook = structuredClone(pb); },
    loadPlaybook: async () => structuredClone(db.playbook),
    setTrainingItem: async (k, v) => {
      db.setTrainingCalls += 1;
      db.training[k] = structuredClone(v);
    },
    getTrainingItem: async (k) => (Object.prototype.hasOwnProperty.call(db.training, k) ? structuredClone(db.training[k]) : null),
    loadAllTraining: async () => structuredClone(db.training),
    clearTraining: async () => { db.training = {}; },
    setMeta: async (k, v) => { db.meta[k] = structuredClone(v); },
    getMeta: async (k) => (Object.prototype.hasOwnProperty.call(db.meta, k) ? structuredClone(db.meta[k]) : null),
    clearAll: async () => {
      db.matches = {};
      db.players = [];
      db.playbook = [];
      db.telemetry = [];
      db.training = {};
      db.meta = {};
    },
  };
}

function fakeContainer() {
  return {
    hidden: true,
    className: '',
    innerHTML: '',
    dataset: {},
    setAttribute() {},
    querySelector: () => null,
  };
}

function createFakeTokenLayerDom() {
  const children = [];
  const classes = new Set();
  const styles = {};
  const makeEl = (tag) => {
    const el = {
      tagName: tag.toUpperCase(),
      dataset: {},
      className: '',
      innerHTML: '',
      style: {
        setProperty(k, v) { this[k] = v; },
      },
      classList: {
        add() {},
        remove() {},
        toggle() {},
        contains: () => false,
      },
      remove() {
        const idx = children.indexOf(el);
        if (idx >= 0) children.splice(idx, 1);
      },
    };
    return el;
  };
  return {
    children,
    style: { setProperty(k, v) { styles[k] = v; } },
    classList: {
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) classes.add(c);
        else classes.delete(c);
      },
      contains: (c) => classes.has(c),
    },
    querySelector(sel) {
      const m = sel.match(/\[data-token-id="([^"]+)"\]/);
      if (m) return children.find((c) => c.dataset.tokenId === m[1]) || null;
      return null;
    },
    querySelectorAll: () => [],
    appendChild(el) {
      const idx = children.indexOf(el);
      if (idx >= 0) children.splice(idx, 1);
      children.push(el);
      return el;
    },
    insertBefore(el, ref) {
      const idx = children.indexOf(el);
      if (idx >= 0) children.splice(idx, 1);
      if (!ref) children.push(el);
      else {
        const ri = children.indexOf(ref);
        children.splice(ri >= 0 ? ri : 0, 0, el);
      }
      return el;
    },
    get firstChild() { return children[0] || null; },
    get lastElementChild() { return children[children.length - 1] || null; },
    _createElement: makeEl,
  };
}

function extractActions(html) {
  const out = [];
  const rx = /data-action="([^"]+)"/g;
  let m;
  while ((m = rx.exec(html))) out.push(m[1]);
  return out;
}

test('v3.2 aislamiento Partido vs Entreno: HUD superior/inferior limpio, cero fugas de marcador/rival/P1-P4/2-2p y cero solapes', async () => {
  const storage = createIsolatedStorage();
  const store = new SidelineStore(storage);
  await store.hydrate();
  store.autoGenerateAllParts();

  // Simular progreso real de partido (goles, minutos, alerta de descanso y amenaza rival)
  store.addGoal({ partId: 'part1', team: 'home' });
  store.state.match.clock.elapsedSec = 320;
  store.state.ui.breakTimer = { fromPeriod: 1, nextPeriod: 2, durationSec: 180, remainingSec: 90, running: true, startedAt: Date.now() };
  const rivalTok = store.state.match.parts.part1.awayTokens[0];
  store.state.match.rival.threats.push({ pieceId: rivalTok.id, zone: 'Centro', tags: ['Velocidad', 'Gol'] });

  // 1) En Partido: la tarjeta flotante de entreno y cronómetros de serie están ocultos
  assert.equal(store.getAppMode(), 'match');
  const pillMatch = fakeContainer();
  renderTrainingTimerPill(pillMatch, store);
  assert.equal(pillMatch.hidden, true);
  assert.equal(pillMatch.innerHTML, '');

  const topMatch = fakeContainer();
  const bottomMatch = fakeContainer();
  renderTopBar(topMatch, store);
  renderBottomDocks(bottomMatch, store);
  assert.ok(topMatch.innerHTML.includes('topbar-score-bar'));
  assert.ok(topMatch.innerHTML.includes('match-progress-bar'));
  assert.ok(bottomMatch.innerHTML.includes('BANQUILLO'));

  // 2) Entrar en Entreno cargando un ejercicio con conos, zonas y oposición
  const active = store.startTrainingDrillOnPitch('drill_sal_4v3', { autoStart: false });
  assert.ok(active);
  assert.equal(store.getAppMode(), 'training');
  assert.equal(store.isTrainingMode(), true);
  assert.equal(store.getCurrentPart(), null, 'En Entreno getCurrentPart debe ser null');
  assert.equal(store.getActiveBoardKey(), 'training');

  // Cabecera de Entreno: oculta marcador, rival, P1-P4/15:00 y muestra Entreno + salida + S1/4 + reloj + Ficha
  const topTrain = fakeContainer();
  renderTopBar(topTrain, store);
  assert.equal(topTrain.innerHTML.includes('topbar-score-bar'), false, 'Sin marcador en Entreno');
  assert.equal(topTrain.innerHTML.includes('data-rival-formation'), false, 'Sin selector de formación rival en Entreno');
  assert.equal(topTrain.innerHTML.includes('data-team-formation'), false, 'Sin selector de formación de partido en Entreno');
  assert.equal(topTrain.innerHTML.includes('match-progress-bar'), false, 'Sin barra P1-P4 en Entreno');
  assert.equal(topTrain.innerHTML.includes('15:00'), false, 'Sin reloj 15:00 de partido en Entreno');
  assert.ok(topTrain.innerHTML.includes('tr-topbar-shell'));
  assert.ok(topTrain.innerHTML.includes('Entrenos'));
  assert.ok(topTrain.innerHTML.includes('data-action="nav:trainingMenu"'), 'Salida limpia al menú de Entreno');
  assert.ok(topTrain.innerHTML.includes('data-action="nav:teamHub"'), 'Salida limpia al Hub del equipo');
  assert.equal(topTrain.innerHTML.includes('data-action="training:exit"'), false, 'Sin salto cruzado directo a Partido desde Entreno');
  assert.ok(topTrain.innerHTML.includes(`S1/${active.timer.totalSeries}`), 'Bloque actual S1/N visible');
  assert.ok(topTrain.innerHTML.includes('id="training-hud-clock"'), 'Temporizador de tarea en cabecera');
  assert.ok(topTrain.innerHTML.includes('data-action="training:open"'), 'Botón Ficha/edición en cabecera');

  // Barra inferior de Entreno: oculta BANQUILLO y chips 2/2p; muestra Iniciar/Pausar, Siguiente, Repetir, Voz y versión
  const bottomTrain = fakeContainer();
  renderBottomDocks(bottomTrain, store);
  assert.equal(bottomTrain.innerHTML.includes('BANQUILLO'), false, 'Sin banquillo en Entreno');
  assert.equal(bottomTrain.innerHTML.includes('bench-chip'), false, 'Sin chips de jugadores en Entreno');
  assert.equal(bottomTrain.innerHTML.includes('/2p'), false, 'Sin chips 2/2p en Entreno');
  assert.ok(bottomTrain.innerHTML.includes('data-action="training:timerToggle"'));
  assert.ok(bottomTrain.innerHTML.includes('Iniciar'));
  assert.ok(bottomTrain.innerHTML.includes('data-action="training:timerSkip"'));
  assert.ok(bottomTrain.innerHTML.includes('Siguiente'));
  assert.ok(bottomTrain.innerHTML.includes('data-action="training:timerReset"'));
  assert.ok(bottomTrain.innerHTML.includes('Repetir'));
  assert.ok(bottomTrain.innerHTML.includes('data-action="training:speakActive"'));
  assert.ok(bottomTrain.innerHTML.includes('Voz'));
  assert.ok(bottomTrain.innerHTML.includes(APP_VERSION));

  // Al iniciar la serie, el botón cambia a Pausar
  store.toggleTrainingTimer();
  renderBottomDocks(bottomTrain, store);
  assert.ok(bottomTrain.innerHTML.includes('Pausar'));

  // Cero alertas de partido en Entreno (breakBanner, partsQuick, rightRailAlertSummary, voiceAlerts, popovers, playEditorBar)
  const breakEl = fakeContainer();
  renderBreakBanner(breakEl, store);
  assert.equal(breakEl.hidden, true);
  assert.equal(breakEl.innerHTML, '');

  store.state.ui.partsQuickOpen = true;
  const pqEl = fakeContainer();
  renderPartsQuickPopover(pqEl, store);
  assert.equal(pqEl.hidden, true);

  const peEl = fakeContainer();
  renderPlayEditorBar(peEl, store);
  assert.equal(peEl.hidden, true);

  const alertSum = store.getRightRailAlertSummary();
  assert.equal(alertSum.alertCount, 0);
  assert.equal(alertSum.hasCritical, false);

  const spoken = [];
  evaluateVoiceAlerts(store, { say: (m) => spoken.push(m) }, 'mode');
  assert.equal(spoken.length, 0, 'Voz automática de partido silenciada en Entreno');

  const popEl = fakeContainer();
  store.state.ui.blueCardPrompt = { playerId: store.state.match.players[0].id, slot: 'CI', reason: 'test' };
  renderPopovers(popEl, store, createPitchMetrics(400, 680));
  assert.equal(popEl.innerHTML, '', 'Sin popover de tarjeta azul de partido en Entreno');

  // Cero data-action duplicados en Entreno entre topBar, rails y bottomDocks
  const leftTrain = fakeContainer();
  const rightTrain = fakeContainer();
  const rightHandleTrain = fakeContainer();
  renderLeftRail(leftTrain, store);
  renderRightRail(rightTrain, store);
  renderRightEdgeHandle(rightHandleTrain, store);
  assert.ok(leftTrain.innerHTML.includes('data-action="tool:cone"'), 'Rail izquierdo en Entreno incluye herramienta Cono');
  assert.equal(rightTrain.innerHTML.includes('drawer:assistant'), false, 'Rail derecho en Entreno sin Asistente de partido');
  assert.equal(rightHandleTrain.innerHTML.includes('edge-critical-dot'), false, 'Tirador derecho en Entreno sin alertas críticas de partido');

  const actions = [
    ...extractActions(topTrain.innerHTML),
    ...extractActions(leftTrain.innerHTML),
    ...extractActions(rightTrain.innerHTML),
    ...extractActions(bottomTrain.innerHTML),
  ];
  assert.equal(new Set(actions).size, actions.length, `Acciones duplicadas en Entreno: ${actions.join(', ')}`);

  // 3) Volver a Partido: oculta conos de tarea, píldora de serie y cronómetro de serie
  assert.equal(store.exitTrainingMode(), true);
  assert.equal(store.getAppMode(), 'match');
  assert.equal(store.state.ui.trainingActive, null);
  assert.equal(store.tickTrainingTimerLive(Date.now()), null, 'El cronómetro de serie no avanza en Partido');

  const matchBoardAfter = store.getActiveBoard();
  assert.equal(matchBoardAfter.extraItems.length, 0, 'Partido sin conos de tarea de Entreno');
  const pillBack = fakeContainer();
  renderTrainingTimerPill(pillBack, store);
  assert.equal(pillBack.hidden, true);

  if (store.persistTimer) clearTimeout(store.persistTimer);
  if (store.trainingPersistTimer) clearTimeout(store.trainingPersistTimer);
});

test('v3.2 aislamiento IndexedDB y estadísticas: entrenar y editar conos/zonas/trazos NUNCA altera matches ni minutos/partes/goles del partido', async () => {
  const storage = createIsolatedStorage();
  const store = new SidelineStore(storage);
  await store.hydrate();
  store.autoGenerateAllParts();

  // Congelar estado oficial de partido antes del entreno
  store.addGoal({ partId: 'part1', team: 'home' });
  store.state.match.clock.elapsedSec = 420;
  await store.persistNow();

  const matchBefore = structuredClone(store.state.match);
  const saveCallsBefore = storage.db.saveMatchCalls;
  const statsBefore = store.state.match.players.map((p) => ({
    id: p.id,
    stats: store.getPlayerMatchStats(p.id),
  }));

  // Entrar en Entreno y realizar mutaciones intensivas sobre la pizarra de entreno
  store.startTrainingDrillOnPitch('drill_pos_4v4', { autoStart: false });
  store.addItemAt('cone', 0.45, 0.55);
  store.addZone({ x0: 0.2, y0: 0.2, x1: 0.6, y1: 0.7, label: 'Rondo' });
  store.addVector({ type: 'line', start: { x: 0.3, y: 0.3 }, end: { x: 0.6, y: 0.6 }, color: '#facc15', width: 3 });
  store.toggleTrainingTimer(1000);
  store.tickTrainingTimerLive(35_000);
  store.saveCurrentTrainingSession({ asNew: true, name: 'Entreno Martes', date: '2027-01-12' });
  store.toggleTrainingAttendance(store.state.match.players[0].id);
  store.addTrainingPlayerNote({ playerId: store.state.match.players[0].id, drillId: 'drill_pos_4v4', text: 'Buen perfil corporal' });

  // Verificar que se escribió en el almacén aislado `training` y CERO veces en `matches`
  assert.ok(storage.db.setTrainingCalls > 0, 'Entreno debe escribir en su almacén dedicado');
  assert.ok(storage.db.training.trainingBoardState, 'Estado de pizarra de entreno guardado en store training');
  assert.ok(Array.isArray(storage.db.training.trainingSavedSessions), 'Sesiones guardadas en store training');
  assert.equal(storage.db.saveMatchCalls, saveCallsBefore, 'Entreno NUNCA debe persistir en el store matches');

  // Salir a Partido y verificar integridad 100% del partido y estadísticas
  store.exitTrainingMode();
  assert.deepEqual(store.state.match.score, matchBefore.score);
  assert.deepEqual(store.state.match.clock, matchBefore.clock);
  assert.deepEqual(store.state.match.parts, matchBefore.parts);
  assert.equal(store.state.match.updated_at, matchBefore.updated_at, 'updated_at de partido intacto');

  const statsAfter = store.state.match.players.map((p) => ({
    id: p.id,
    stats: store.getPlayerMatchStats(p.id),
  }));
  assert.deepEqual(statsAfter, statsBefore, 'Minutos, partes y estadísticas de partido 100% inalterados');

  // Verificar StorageAdapter real (respaldo localStorage con claves separadas)
  const memLS = new Map();
  globalThis.localStorage = {
    getItem: (k) => (memLS.has(k) ? memLS.get(k) : null),
    setItem: (k, v) => memLS.set(k, String(v)),
    removeItem: (k) => memLS.delete(k),
  };
  const realAdapter = new StorageAdapter();
  await realAdapter.init();
  await realAdapter.saveMatch(matchBefore);
  await realAdapter.setTrainingItem('trainingVoiceEnabled', false);
  assert.ok(memLS.has('terrassa_f7_pro_v2_idb_fallback'));
  assert.ok(memLS.has('terrassa_f7_pro_v2_training_fallback'));
  assert.equal(await realAdapter.getTrainingItem('trainingVoiceEnabled'), false);
  const loadedMatch = await realAdapter.loadActiveMatch();
  assert.equal(loadedMatch.id, matchBefore.id);
  delete globalThis.localStorage;

  if (store.persistTimer) clearTimeout(store.persistTimer);
  if (store.trainingPersistTimer) clearTimeout(store.trainingPersistTimer);
});

test('v3.2 campo de Entreno: conos, zonas y roles de práctica sin badges R# ni threat dock + sw.js actualizado', async () => {
  const storage = createIsolatedStorage();
  const store = new SidelineStore(storage);
  await store.hydrate();

  // Añadir amenaza rival y tarjeta azul en partido para verificar que NO se pintan en Entreno
  const rivalTok = store.state.match.parts.part1.awayTokens[0];
  store.state.match.rival.threats.push({ pieceId: rivalTok.id, zone: 'Izq.', tags: ['Velocidad'] });
  store.state.match.players[0].status = 'blue_card';

  const drill = getTrainingDrillById('drill_sal_4v3');
  const resolved = resolveDrillToPlayers(drill, store.state.match.players);
  assert.ok(resolved.extraItems.length >= 4, 'Conos resueltos');
  assert.ok(resolved.zones.length >= 1, 'Zonas resueltas');
  assert.ok(resolved.awayTokens.length >= 1, 'Oposición de práctica resuelta');
  for (const opp of resolved.awayTokens) {
    assert.equal(/^R\d+$/i.test(opp.slot), false, `No debe usar badge de rival R# (${opp.slot})`);
    assert.equal(opp.isPracticeOpposition, true);
  }

  store.startTrainingDrillOnPitch('drill_sal_4v3', { autoStart: false });
  store.state.overlays.roles = true;

  const fakeDom = createFakeTokenLayerDom();
  const prevDoc = globalThis.document;
  globalThis.document = { createElement: (tag) => fakeDom._createElement(tag) };
  try {
    renderTokensLayer(fakeDom, store.state, store.getActiveBoard(), createPitchMetrics(400, 680));
  } finally {
    globalThis.document = prevDoc;
  }

  const allHtml = fakeDom.children.map((c) => `${c.className} ${c.innerHTML}`).join('\n');
  assert.ok(allHtml.includes('token-cone'), 'Conos renderizados en campo de Entreno');
  assert.ok(allHtml.includes('token-practice-opp'), 'Fichas de práctica renderizadas en Entreno');
  assert.ok(allHtml.includes('token-role-chip'), 'Roles de práctica renderizados en Entreno');
  assert.equal(allHtml.includes('token-dorsal-tag is-away'), false, 'Sin badges dorsales de rival en Entreno');
  assert.equal(allHtml.includes('threat-pills-dock'), false, 'Sin banda superior de amenazas rival en Entreno');
  assert.equal(allHtml.includes('threat-badge'), false, 'Sin badge de peligro rival en Entreno');
  assert.equal(allHtml.includes('token-status-badge'), false, 'Sin badges AZ/R de partido en Entreno');
  assert.equal(/>R\d+</.test(allHtml), false, 'Sin texto R# en fichas de Entreno');

  // Verificar versión v3.3+, sw.js y CSS 100dvh
  assert.match(APP_VERSION, /^(?:v3\.[3-9]|v[4-9]\.\d+)$/);
  const swText = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v3\.[3-9]|v[4-9]\.\d+)-shell-v\d+'/, 'sw.js debe actualizar caché a v3.3+');
  const cssText = fs.readFileSync(new URL('../src/styles/sideline.css', import.meta.url), 'utf8');
  assert.ok(cssText.includes('[data-app-mode="training"]'), 'CSS debe incluir reglas de aislamiento training');
  assert.ok(cssText.includes('.tr-topbar-shell'), 'CSS debe incluir cabecera compacta de Entreno');
  assert.ok(cssText.includes('.tr-bottom-wrap'), 'CSS debe incluir barra inferior limpia de Entreno');

  if (store.persistTimer) clearTimeout(store.persistTimer);
  if (store.trainingPersistTimer) clearTimeout(store.trainingPersistTimer);
});
