import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import { APP_VERSION } from '../src/data/defaults.js';
import {
  DEFAULT_TRAINING_SESSION_IDS,
  TRAINING_CATEGORIES,
  TRAINING_DRILLS,
  TRAINING_SESSION_TEMPLATES,
  estimateSessionDurationMin,
  filterTrainingDrills,
  generateBalancedSession75,
  getDrillDurationMin,
  getTrainingDrillById,
} from '../src/engines/trainingEngine.js';
import { SidelineStore } from '../src/state/store.js';
import { buildLaunchPickerData, renderLaunchPickerModal } from '../src/modes/launchPickerModal.js';
import { renderTrainingModal } from '../src/modes/trainingModal.js';
import { renderTrainingTimerPill } from '../src/hud/trainingTimerPill.js';
import { renderConfigView } from '../src/modes/configView.js';

function createMemoryStorage() {
  const db = { match: null, players: [], playbook: [], telemetry: [], meta: {} };
  return {
    db,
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

test('v2.30: batería ampliada de 46 ejercicios (24 intactos + 22 nuevos en POR/DEF/SEG/PRE/ABD/DEC), 6 plantillas y suma exacta 75 min en las 3 nuevas', () => {
  assert.equal(TRAINING_DRILLS.length, 46);
  const transitions = TRAINING_DRILLS.filter((d) => d.isTransition);
  const mains = TRAINING_DRILLS.filter((d) => !d.isTransition);
  assert.equal(transitions.length, 6);
  assert.equal(mains.length, 40);

  // Sin IDs ni códigos duplicados
  const ids = new Set(TRAINING_DRILLS.map((d) => d.id));
  const codes = new Set(TRAINING_DRILLS.map((d) => d.code));
  assert.equal(ids.size, TRAINING_DRILLS.length);
  assert.equal(codes.size, TRAINING_DRILLS.length);

  // 24 originales intactos en sus categorías y cantidades
  assert.equal(filterTrainingDrills('CAL').length, 4);
  assert.equal(filterTrainingDrills('POS').length, 4);
  assert.equal(filterTrainingDrills('ATA').length, 4);
  assert.equal(filterTrainingDrills('TRA').length, 3);
  assert.equal(filterTrainingDrills('ABP').length, 3);
  assert.equal(filterTrainingDrills('TRS').length, 6);

  // 6 nuevas categorías presentes en filtro + colores + mínimos por concepto
  const newCatMins = [
    ['POR', 4],
    ['DEF', 4],
    ['SEG', 3],
    ['PRE', 3],
    ['ABD', 3],
    ['DEC', 3],
  ];
  for (const [catId, minCount] of newCatMins) {
    const catMeta = TRAINING_CATEGORIES.find((c) => c.id === catId);
    assert.ok(catMeta && catMeta.color, `Categoría ${catId} debe estar en TRAINING_CATEGORIES con color`);
    const drills = filterTrainingDrills(catId);
    assert.ok(drills.length >= minCount, `Categoría ${catId} requiere >= ${minCount} ejercicios`);
    for (const d of drills) {
      assert.ok(d.code.startsWith(`${catId}-`), `Código ${d.code} debe llevar prefijo ${catId}-`);
      assert.ok(d.series >= 2 && d.series <= 4, `${d.code}: series fuera de 2–4`);
      assert.ok(d.workSec >= 120 && d.workSec <= 300, `${d.code}: workSec fuera de 120–300`);
      assert.ok(d.restSec >= 30 && d.restSec <= 90, `${d.code}: restSec fuera de 30–90`);
      assert.equal(d.coachingPoints.length, 3, `${d.code}: debe tener 3 coachingPoints`);
      assert.ok(d.spokenIntro && d.spokenIntro.length > 20, `${d.code}: spokenIntro requerido`);
      assert.ok(d.layout?.ball && Array.isArray(d.layout.homeSlots) && d.layout.homeSlots.length === 7, `${d.code}: layout completo de 7 slots`);
    }
  }

  // Todas las transiciones duran ~5 min y tienen categoría TRS + foco
  for (const tr of transitions) {
    assert.equal(tr.category, 'TRS');
    assert.ok(tr.transitionFocus, `Transición ${tr.id} debe indicar foco`);
    const min = getDrillDurationMin(tr);
    assert.ok(min >= 4 && min <= 6, `Transición ${tr.id} fuera de ~5m (${min}m)`);
  }

  // Todas las dinámicas principales duran entre 11 y 16 min
  for (const d of mains) {
    const min = getDrillDurationMin(d);
    assert.ok(min >= 11 && min <= 16, `Dinámica ${d.id} fuera de 11–16m (${min}m)`);
  }

  // 6 plantillas totales (3 clásicas + 3 nuevas con suma exacta de 75 min)
  assert.equal(TRAINING_SESSION_TEMPLATES.length, 6);
  for (const tpl of TRAINING_SESSION_TEMPLATES) {
    assert.equal(tpl.drillIds.length, 7);
    const drills = tpl.drillIds.map((id) => getTrainingDrillById(id));
    assert.equal(drills.filter((d) => !d.isTransition).length, 4);
    assert.equal(drills.filter((d) => d.isTransition).length, 3);
    assert.equal(Boolean(drills[1].isTransition), true);
    assert.equal(Boolean(drills[3].isTransition), true);
    assert.equal(Boolean(drills[5].isTransition), true);
    const totalMin = estimateSessionDurationMin(tpl.drillIds);
    assert.ok(totalMin >= 65 && totalMin <= 80, `Plantilla ${tpl.id} debe rondar 75m (${totalMin}m)`);
  }

  // Las 3 plantillas nuevas deben sumar EXACTAMENTE 75 minutos reales y mezclar ejercicios nuevos y antiguos
  for (const newId of ['tpl_antidoto_mirasol', 'tpl_muralla_defensa', 'tpl_control_decisiones']) {
    const tpl = TRAINING_SESSION_TEMPLATES.find((t) => t.id === newId);
    assert.ok(tpl, `Falta plantilla nueva ${newId}`);
    assert.equal(estimateSessionDurationMin(tpl.drillIds), 75, `Plantilla ${newId} debe sumar 75 min exactos`);
    const cats = tpl.drillIds.map((id) => getTrainingDrillById(id).category);
    assert.ok(cats.some((c) => ['POR', 'DEF', 'SEG', 'PRE', 'ABD', 'DEC'].includes(c)), `${newId} debe incluir ejercicios nuevos`);
    assert.ok(cats.some((c) => ['CAL', 'POS', 'ATA', 'TRA', 'ABP'].includes(c)), `${newId} debe incluir ejercicios existentes`);
  }

  // Generador automático de sesión 75m alterna dinámicas y transiciones de 5m
  const gen1 = generateBalancedSession75(1);
  const gen2 = generateBalancedSession75(2);
  assert.equal(gen1.length, 7);
  assert.notDeepEqual(gen1, gen2);
  assert.equal(Boolean(getTrainingDrillById(gen1[0]).isTransition), false);
  assert.equal(Boolean(getTrainingDrillById(gen1[1]).isTransition), true);
  assert.equal(Boolean(getTrainingDrillById(gen1[3]).isTransition), true);
  assert.equal(Boolean(getTrainingDrillById(gen1[5]).isTransition), true);
  const genMin = estimateSessionDurationMin(gen1);
  assert.ok(genMin >= 65 && genMin <= 80, `Sesión generada debe rondar 75m (${genMin}m)`);
});

test('v2.30: plantillas 75m, generador, modal de entreno con botón Modos y píldora de transición 5m', async () => {
  const storage = createMemoryStorage();
  const store = new SidelineStore(storage);
  await store.hydrate();

  assert.deepEqual(store.state.ui.trainingSessionIds, DEFAULT_TRAINING_SESSION_IDS);
  assert.equal(store.state.ui.trainingCategory, 'SESSION');

  // Aplicar segunda plantilla de 75 min
  const tpl2 = TRAINING_SESSION_TEMPLATES[1];
  const applied = store.applyTrainingSessionTemplate(tpl2.id);
  assert.equal(applied?.id, tpl2.id);
  assert.deepEqual(store.state.ui.trainingSessionIds, tpl2.drillIds);
  assert.deepEqual(storage.db.meta.trainingSessionIds, tpl2.drillIds);

  // Generar sesión equilibrada nueva
  const generated = store.generateTrainingSession75();
  assert.equal(generated.length, 7);
  assert.deepEqual(store.state.ui.trainingSessionIds, generated);

  // Renderizar modal de entrenamiento
  store.openTrainingModal();
  const modalEl = fakeContainer();
  renderTrainingModal(modalEl, store);
  assert.equal(modalEl.hidden, false);
  assert.ok(modalEl.innerHTML.includes('data-action="launch:open"'));
  assert.ok(modalEl.innerHTML.includes('data-action="training:generate75"'));
  assert.ok(modalEl.innerHTML.includes(`data-action="training:applyTemplate:${tpl2.id}"`));
  assert.ok(modalEl.innerHTML.includes('is-transition'));

  // Cargar una transición de 5 min en el campo y verificar píldora teal
  const trId = generated[1];
  const active = store.startTrainingDrillOnPitch(trId, { autoStart: true });
  assert.equal(active?.isTransition, true);

  const pillEl = fakeContainer();
  renderTrainingTimerPill(pillEl, store);
  assert.equal(pillEl.hidden, false);
  assert.ok(pillEl.innerHTML.includes('is-transition'));
  assert.ok(pillEl.innerHTML.includes('5M TRANSICIÓN'));

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.30: selector inicial Modo Partido / Entrenamiento, preferencia persistente, anti-interrupción en vivo y caché sw.js v2.30', async () => {
  const storage = createMemoryStorage();
  const store = new SidelineStore(storage);
  await store.hydrate();

  // Al abrir con reloj parado y preferencia ON -> se abre selector
  assert.equal(store.maybeOpenLaunchPickerOnStartup(), true);
  assert.equal(store.state.ui.launchPickerOpen, true);

  const pickerEl = fakeContainer();
  renderLaunchPickerModal(pickerEl, store);
  assert.equal(pickerEl.hidden, false);
  assert.ok(pickerEl.innerHTML.includes('data-action="launch:match"'));
  assert.ok(pickerEl.innerHTML.includes('data-action="launch:training"'));
  assert.ok(pickerEl.innerHTML.includes('data-action="launch:locker"'));
  assert.ok(pickerEl.innerHTML.includes('data-action="launch:callup"'));
  assert.ok(pickerEl.innerHTML.includes('data-launch-pref-toggle'));

  // Si hay progreso de partido, refleja el marcador y parte actual
  store.state.match.clock.elapsedSec = 185;
  const lpData = buildLaunchPickerData(store);
  assert.equal(lpData.hasMatchProgress, true);
  assert.ok(lpData.matchSummary.includes('Continuar partido'));

  // Anti-interrupción: si el reloj está corriendo, NO abre el selector
  store.closeLaunchPicker();
  store.state.match.clock.running = true;
  assert.equal(store.maybeOpenLaunchPickerOnStartup(), false);
  assert.equal(store.state.ui.launchPickerOpen, false);
  store.state.match.clock.running = false;

  // Preferencia en Ajustes (configView) y persistencia en IndexedDB meta
  store.setMode('config');
  const cfgEl = fakeContainer();
  renderConfigView(cfgEl, store);
  assert.ok(cfgEl.innerHTML.includes('data-launch-pref-toggle'));
  store.closeConfig();

  store.setShowLaunchPickerPref(false);
  assert.equal(storage.db.meta.showLaunchPickerPref, false);

  // Nuevo arranque (re-hydrate) respeta la preferencia desactivada
  const store2 = new SidelineStore(storage);
  await store2.hydrate();
  assert.equal(store2.state.ui.showLaunchPickerPref, false);
  assert.equal(store2.maybeOpenLaunchPickerOnStartup(), false);

  // Versión v2.30 y sw.js con launchPickerModal.js
  assert.equal(APP_VERSION, 'v2.30');
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-v2\.30-/);
  assert.ok(swText.includes("'../src/modes/launchPickerModal.js'"));

  if (store.persistTimer) clearTimeout(store.persistTimer);
  if (store2.persistTimer) clearTimeout(store2.persistTimer);
});
