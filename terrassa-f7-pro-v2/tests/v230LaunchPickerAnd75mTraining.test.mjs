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

  // Renderizar modal de entrenamiento (Ejercicios + pestaña Plan para plantillas 75m y generador)
  store.openTrainingModal();
  const modalEl = fakeContainer();
  renderTrainingModal(modalEl, store);
  assert.equal(modalEl.hidden, false);
  assert.ok(modalEl.innerHTML.includes('data-action="nav:trainingMenu"'));
  assert.ok(modalEl.innerHTML.includes('is-transition'));

  store.setTrainingPlannerTab('planner');
  renderTrainingModal(modalEl, store);
  assert.ok(modalEl.innerHTML.includes('data-action="training:generate75"'));
  assert.ok(modalEl.innerHTML.includes(`data-action="training:applyTemplate:${tpl2.id}"`));
  store.setTrainingPlannerTab('drills');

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

test('v2.30 / UI limpia: pantalla de inicio minimalista (TERRASSA FC S12C + 2 botones), preferencia en Ajustes, anti-interrupción en vivo y sw.js', async () => {
  const storage = createMemoryStorage();
  const store = new SidelineStore(storage);
  await store.hydrate();

  // Al abrir con reloj parado y preferencia ON -> se abre selector limpio
  assert.equal(store.maybeOpenLaunchPickerOnStartup(), true);
  assert.equal(store.state.ui.launchPickerOpen, true);

  const pickerEl = fakeContainer();
  renderLaunchPickerModal(pickerEl, store);
  assert.equal(pickerEl.hidden, false);
  assert.ok(pickerEl.innerHTML.includes('TERRASSA FC S12C'));
  assert.ok(pickerEl.innerHTML.includes('data-action="launch:training"'));
  assert.ok(pickerEl.innerHTML.includes('data-action="launch:match"'));
  // Sin botones secundarios ni checkbox ni subtítulos ruidosos en la pantalla de inicio
  assert.equal(pickerEl.innerHTML.includes('data-action="launch:locker"'), false);
  assert.equal(pickerEl.innerHTML.includes('data-action="launch:callup"'), false);
  assert.equal(pickerEl.innerHTML.includes('data-launch-pref-toggle'), false);
  assert.equal(pickerEl.innerHTML.includes('lp-live-pill'), false);

  // Si hay progreso de partido, muestra únicamente indicador mínimo dentro del botón Partido
  store.state.match.clock.elapsedSec = 185;
  const lpData = buildLaunchPickerData(store);
  assert.equal(lpData.hasMatchProgress, true);
  assert.ok(lpData.matchSummary.includes('Continuar partido'));
  renderLaunchPickerModal(pickerEl, store);
  assert.ok(pickerEl.innerHTML.includes('lp-live-pill'));

  // Anti-interrupción: si el reloj está corriendo, NO abre el selector
  store.closeLaunchPicker();
  store.state.match.clock.running = true;
  assert.equal(store.maybeOpenLaunchPickerOnStartup(), false);
  assert.equal(store.state.ui.launchPickerOpen, false);
  store.state.match.clock.running = false;

  // Preferencia sigue disponible en Ajustes (configView) y persiste en IndexedDB meta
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

  // Versión v4.1 y sw.js con launchPickerModal.js y stageScreens.js
  assert.match(APP_VERSION, /^(?:v3\.[2-9]|v[4-9]\.\d+)$/);
  const swText = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v3\.[2-9]|v[4-9]\.\d+)-/);
  assert.ok(swText.includes("'../src/modes/launchPickerModal.js'"));
  assert.ok(swText.includes("'../src/modes/stageScreens.js'"));

  if (store.persistTimer) clearTimeout(store.persistTimer);
  if (store2.persistTimer) clearTimeout(store2.persistTimer);
});

test('v3.1 (1, 4, 5, 9) + UI portrait 3-5-2: botón directo Entreno, cronómetro bajo control, 1 único toggle de voz, tarjetas 1 columna, notas sin rotar 180° y 46 adaptaciones', async () => {
  const { renderTopBar } = await import('../src/hud/topBar.js');
  const { renderPartNotes } = await import('../src/modes/partNotes.js');
  const { DRILL_ADAPTATIONS, getDrillAdaptation } = await import('../src/engines/trainingEngine.js');

  const storage = createMemoryStorage();
  const store = new SidelineStore(storage);
  await store.hydrate();

  // Notas del entrenador SIEMPRE orientadas para lectura directa (nunca rotadas 180°)
  store.setNotesOpen(true);
  const notesEl = fakeContainer();
  renderPartNotes(notesEl, store);
  assert.ok(notesEl.innerHTML.includes('notes-card'));
  assert.equal(notesEl.innerHTML.includes('is-rotated-180'), false);
  store.setNotesOpen(false);

  // 1) En v3.4 la barra superior de Partido está estrictamente aislada (vuelve a Partidos, sin botón cruzado de Entreno)
  const topEl = fakeContainer();
  renderTopBar(topEl, store);
  assert.ok(topEl.innerHTML.includes('data-action="nav:matchMenu"'));
  assert.equal(topEl.innerHTML.includes('data-action="training:open"'), false);
  assert.equal(topEl.innerHTML.includes('topbar-training-btn'), false);

  // 4) Cargar ejercicio en campo NO arranca solo; botón dice «Empezar serie» / «Pausar serie» (nunca «Iniciar») y badge dice «ENTRENO»
  const active = store.startTrainingDrillOnPitch('drill_pre_n5');
  assert.equal(active.timer.running, false, 'El temporizador NO debe arrancar solo al cargar ejercicio');

  const pillPaused = fakeContainer();
  renderTrainingTimerPill(pillPaused, store);
  assert.ok(pillPaused.innerHTML.includes('ENTRENO'));
  assert.ok(pillPaused.innerHTML.includes('Empezar serie'));
  assert.equal(pillPaused.innerHTML.includes('>Iniciar<'), false);
  assert.equal(pillPaused.innerHTML.includes('aria-label="Iniciar"'), false);

  store.toggleTrainingTimer();
  const pillRunning = fakeContainer();
  renderTrainingTimerPill(pillRunning, store);
  assert.ok(pillRunning.innerHTML.includes('Pausar serie'));

  // También en transiciones de 5 min la píldora dice siempre ENTRENO
  store.startTrainingDrillOnPitch('trs_vel_reaccion');
  const pillTrs = fakeContainer();
  renderTrainingTimerPill(pillTrs, store);
  assert.ok(pillTrs.innerHTML.includes('ENTRENO · 5M TRANSICIÓN'));

  // 5) Cabecera 1 fila con 1 ÚNICO toggle de voz persistente, menú ⋯, 3 pestañas sin contadores y sin banner amarillo
  store.openTrainingModal('drill_pre_n5');
  const modalEl = fakeContainer();
  renderTrainingModal(modalEl, store);
  const voiceTogglesCount = (modalEl.innerHTML.match(/data-training-voice-toggle/g) || []).length;
  assert.equal(voiceTogglesCount, 1, 'Debe haber exactamente 1 toggle de voz (sin duplicados)');
  assert.ok(modalEl.innerHTML.includes('← Entrenos'));
  assert.ok(modalEl.innerHTML.includes('tr-more-menu'));
  assert.ok(modalEl.innerHTML.includes('>Ejercicios<'));
  assert.ok(modalEl.innerHTML.includes('>Plan<'));
  assert.ok(modalEl.innerHTML.includes('>Asistencia<'));
  assert.equal(modalEl.innerHTML.includes('tr-rec-banner'), false, 'Sin banner amarillo grande de recomendación');
  assert.ok(modalEl.innerHTML.includes('tr-drill-list'), 'Lista de ejercicios en 1 columna');
  assert.ok(modalEl.innerHTML.includes('Volver a Entrenos') || modalEl.innerHTML.includes('Volver al ejecutor'));
  assert.ok(modalEl.innerHTML.includes('Cargar en campo'));

  const prevMatchVoiceMode = store.state.voice.mode;
  store.setTrainingVoiceEnabled(false);
  assert.equal(storage.db.meta.trainingVoiceEnabled, false);
  assert.equal(store.state.voice.mode, prevMatchVoiceMode, 'No cambia el modo de voz del partido');

  const storeReloaded = new SidelineStore(storage);
  await storeReloaded.hydrate();
  assert.equal(storeReloaded.state.ui.trainingVoiceEnabled, false);
  assert.equal(storeReloaded.shouldSpeakTraining(), false);

  // 9) Todos los 46 ejercicios tienen nivel (Fácil / Medio / Difícil) y variante más fácil y más difícil
  for (const d of TRAINING_DRILLS) {
    assert.ok(DRILL_ADAPTATIONS[d.id], `Falta adaptación para ${d.code}`);
    const ad = getDrillAdaptation(d);
    assert.ok(['Fácil', 'Medio', 'Difícil'].includes(ad.difficulty), `Dificultad inválida en ${d.code}`);
    assert.ok(ad.easierVariant.length >= 15, `Variante fácil corta en ${d.code}`);
    assert.ok(ad.harderVariant.length >= 15, `Variante difícil corta en ${d.code}`);
  }
  assert.ok(modalEl.innerHTML.includes('Más fácil:'));
  assert.ok(modalEl.innerHTML.includes('Más difícil:'));

  if (store.persistTimer) clearTimeout(store.persistTimer);
  if (storeReloaded.persistTimer) clearTimeout(storeReloaded.persistTimer);
});

test('v3.1 (2, 3, 6, 7, 8): planificador semanal/mes, exportar ficha, asistencia + notas en ficha jugador, buscador y recomendador por rival', async () => {
  const {
    buildTrainingSessionPrintHtml,
    buildWeeklyTrainingHistory,
    computeRivalTrainingRecommendations,
    formatTrainingSessionText,
    groupSessionsByPeriod,
    searchTrainingDrills,
  } = await import('../src/engines/trainingEngine.js');
  const { renderDrawer } = await import('../src/hud/drawers.js');

  const storage = createMemoryStorage();
  const store = new SidelineStore(storage);
  await store.hydrate();

  // 2) Planificador semanal: crear sesiones con fecha y nombre, guardar en IndexedDB, duplicar e historial anti-repetición
  store.applyTrainingSessionTemplate('tpl_antidoto_mirasol');
  const s1 = store.saveCurrentTrainingSession({
    asNew: true,
    name: 'Jueves 7 ene - Plan Mirasol',
    date: '2027-01-07',
  });
  assert.equal(s1.name, 'Jueves 7 ene - Plan Mirasol');
  assert.equal(s1.date, '2027-01-07');

  store.applyTrainingSessionTemplate('tpl_muralla_defensa');
  const s2 = store.saveCurrentTrainingSession({
    asNew: true,
    name: 'Viernes 8 ene - Finalización + ABP',
    date: '2027-01-08',
  });
  assert.equal(store.state.ui.trainingSavedSessions.length, 2);

  const dup = store.duplicateSavedTrainingSession(s1.id);
  assert.ok(dup && dup.name.includes('(copia)'));
  assert.equal(store.state.ui.trainingSavedSessions.length, 3);

  const weekList = groupSessionsByPeriod(store.state.ui.trainingSavedSessions, 'week', '2027-01-07');
  assert.equal(weekList.length, 3);
  const hist = buildWeeklyTrainingHistory(store.state.ui.trainingSavedSessions, '2027-01-07');
  assert.ok(hist.recentDrillIds.has('drill_pre_n5'), 'El historial semanal debe recordar ejercicios ya entrenados');

  // Persistencia tras re-hydrate
  const store2 = new SidelineStore(storage);
  await store2.hydrate();
  assert.equal(store2.state.ui.trainingSavedSessions.length, 3);

  // 6) Asistencia (10 jugadores) y notas por jugador/ejercicio visibles en ficha del jugador
  const enzo = store.state.match.players.find((p) => p.name.toLowerCase().includes('enzo'));
  const akon = store.state.match.players.find((p) => p.name.toLowerCase().includes('akon'));
  assert.ok(enzo && akon);
  assert.equal(store.toggleTrainingAttendance(enzo.id), false);
  const note1 = store.addTrainingPlayerNote({ playerId: enzo.id, drillId: 'drill_def_1v1', text: 'Enzo flojo en el 1 vs 1' });
  const note2 = store.addTrainingPlayerNote({ playerId: akon.id, drillId: 'drill_por_aereo', text: 'Akon muy bien por alto' });
  assert.ok(note1 && note2);

  store.setDrawer('players');
  const playersDrawerEl = fakeContainer();
  renderDrawer(playersDrawerEl, store);
  assert.ok(playersDrawerEl.innerHTML.includes('Enzo flojo en el 1 vs 1'));
  assert.ok(playersDrawerEl.innerHTML.includes('Akon muy bien por alto'));
  store.setDrawer(null);

  // 3) Ficha exportable (texto + HTML imprimir) con fecha, nombre, códigos, material, transiciones 5m y total 75 min
  store.loadSavedTrainingSession(s1.id);
  const snap = store.getCurrentTrainingSessionSnapshot();
  const txt = formatTrainingSessionText(snap, store.state.match.players, store.state.ui.trainingPlayerNotes);
  assert.ok(txt.includes('Jueves 7 ene - Plan Mirasol'));
  assert.ok(txt.includes('2027-01-07'));
  assert.ok(txt.includes('75 min'));
  assert.ok(txt.includes('PRE-01'));
  assert.ok(txt.includes('Transición 1'));
  assert.ok(txt.includes('Material:'));

  const printHtml = buildTrainingSessionPrintHtml(snap, store.state.match.players, store.state.ui.trainingPlayerNotes);
  assert.ok(printHtml.includes('Jueves 7 ene - Plan Mirasol'));
  assert.ok(printHtml.includes('75 min'));
  assert.ok(printHtml.includes('5m TRANSICIÓN'));

  // 7) Buscador inmediato por palabra («tiro bajo», «segundas jugadas», «conos») + filtros jugadores y material
  const resTiroBajo = searchTrainingDrills(TRAINING_DRILLS, { query: 'tiro bajo' });
  assert.ok(resTiroBajo.length >= 3, 'Buscar «tiro bajo» debe encontrar ejercicios de tiros rasos/bajos');
  const resSeg = searchTrainingDrills(TRAINING_DRILLS, { query: 'segundas jugadas' });
  assert.ok(resSeg.some((d) => d.code === 'SEG-01'), 'Buscar «segundas jugadas» debe encontrar SEG-01');
  const resConos = searchTrainingDrills(TRAINING_DRILLS, { query: 'conos', maxPlayers: '7', material: 'porteria' });
  assert.ok(resConos.length >= 1);
  assert.ok(resConos.every((d) => d.material.toLowerCase().includes('porter')));

  // 8) Recomendador por rival: sin inventar debilidades (rival vacío por defecto => 0 recs)
  const emptyRecs = computeRivalTrainingRecommendations({
    rival: { name: 'RIVAL', formation: '3-3', style: { block: 'mid', buildUp: 'short', transitions: 'fast' }, threats: [], notes: '' },
  });
  assert.equal(emptyRecs.hasRecommendations, false);

  // Con datos reales guardados del Mirasol-Baco => prioriza y etiqueta «Recomendado vs Mirasol-Baco»
  store.state.match.rival.name = 'Mirasol-Baco';
  store.state.match.rival.formation = '2-3-1';
  store.state.match.rival.style.block = 'high';
  store.setRivalNotes('Sale por su nº 5, fuerte en segundas jugadas, portero alto vulnerable a tiros bajos');
  const miraRecs = computeRivalTrainingRecommendations({ rival: store.state.match.rival });
  assert.equal(miraRecs.hasRecommendations, true);
  assert.equal(miraRecs.badge, 'Recomendado vs Mirasol-Baco');
  assert.ok(miraRecs.byDrillId.drill_seg_rechace, 'Debe recomendar SEG-01 por segundas jugadas / tiros bajos');
  assert.ok(miraRecs.byDrillId.drill_pre_n5, 'Debe recomendar PRE-01 por presión al nº 5');

  store.openTrainingModal();
  store.setTrainingCategory('ALL');
  const modalEl = fakeContainer();
  renderTrainingModal(modalEl, store);
  assert.ok(modalEl.innerHTML.includes('Recomendado vs Mirasol-Baco'));

  if (store.persistTimer) clearTimeout(store.persistTimer);
  if (store2.persistTimer) clearTimeout(store2.persistTimer);
});

test('v3.2 auditoría visual (11 puntos): píldoras amenaza fuera del campo, validación dorsales duplicados, textos sin código, Ajustes y mini-pizarra legible', async () => {
  const { renderDrawer } = await import('../src/hud/drawers.js');
  const { renderConfigView } = await import('../src/modes/configView.js');
  const { renderPartsQuickPopover } = await import('../src/hud/partsQuickPopover.js');
  const { createPitchMetrics } = await import('../src/pitch/renderer.js');

  const storage = createMemoryStorage();
  const store = new SidelineStore(storage);
  await store.hydrate();

  // 1) createPitchMetrics reserva banda superior para píldoras de peligro fuera de líneas blancas
  const normalM = createPitchMetrics(500, 760, { hasThreatDock: false });
  const threatM = createPitchMetrics(500, 760, { hasThreatDock: true });
  assert.ok(threatM.originY >= 40, `originY con threatDock debe ser >= 40px (actual ${threatM.originY})`);
  assert.ok(threatM.originY > normalM.originY, 'originY con threatDock debe desplazar el campo por debajo de la banda superior');

  // 6) Plantilla sin identificadores de código crudos (players / primaryPos / secondaryPos[])
  store.setDrawer('players');
  const drawerEl = fakeContainer();
  renderDrawer(drawerEl, store);
  assert.ok(!drawerEl.innerHTML.includes('<code>players</code>'), 'No debe mostrar <code>players</code> en Plantilla');
  assert.ok(!drawerEl.innerHTML.includes('primaryPos'), 'No debe mostrar primaryPos en texto visible');
  assert.ok(!drawerEl.innerHTML.includes('secondaryPos[]'), 'No debe mostrar secondaryPos[] en texto visible');
  assert.ok(drawerEl.innerHTML.includes('Se guarda siempre, no se borra al resetear el partido'));

  // 7) Validación de dorsales duplicados + auto-corrección segura de Pepe QA #14 -> #3
  assert.equal(store.getDuplicateDorsals().length, 0, 'Plantilla oficial sin dorsales duplicados');
  const pepe = store.state.match.players.find(
    (p) => p.name.toLowerCase().includes('pepe') || (p.aliases || []).map((a) => a.toLowerCase()).includes('pepe')
  );
  const luc = store.state.match.players.find((p) => p.name.toLowerCase().includes('luc'));
  assert.ok(pepe && luc);
  assert.equal(Number(pepe.dorsal), 3);
  assert.equal(Number(luc.dorsal), 14);

  // Forzamos duplicado #14 en memoria y comprobamos avisos en Plantilla y Vista rápida
  store.updatePlayer(pepe.id, { name: 'Pepe QA', dorsal: 14 });
  const dups = store.getDuplicateDorsals();
  assert.equal(dups.length, 1);
  assert.equal(dups[0].dorsal, 14);
  renderDrawer(drawerEl, store);
  assert.ok(drawerEl.innerHTML.includes('dorsales duplicados'), 'Drawer Jugadores debe avisar de dorsales duplicados');

  store.state.ui.partsQuickOpen = true;
  const pqEl = fakeContainer();
  renderPartsQuickPopover(pqEl, store);
  assert.ok(pqEl.innerHTML.includes('Dorsal duplicado: #14'), 'Vista rápida debe avisar de dorsal duplicado');

  // Al re-hidratar con Pepe QA #14 y Luc #14 (y #3 libre), auto-corrige Pepe QA -> #3
  await storage.savePlayers(store.state.match.players);
  const storeRehydrated = new SidelineStore(storage);
  await storeRehydrated.hydrate();
  const healedPepe = storeRehydrated.state.match.players.find((p) => p.id === pepe.id);
  assert.equal(Number(healedPepe.dorsal), 3, 'Hydrate debe corregir Pepe QA #14 duplicado a dorsal oficial #3');
  assert.equal(storeRehydrated.getDuplicateDorsals().length, 0);

  // 8) Ajustes: subtítulo espaciado («4×15 m») y telemetría en ítems atómicos
  store.state.mode = 'config';
  store.state.ui.configTab = 'data';
  const cfgEl = fakeContainer();
  renderConfigView(cfgEl, store);
  assert.ok(cfgEl.innerHTML.includes('4×15 m'), 'Subtítulo de Ajustes debe mostrar «4×15 m» con espacio');
  assert.ok(cfgEl.innerHTML.includes('class="telem-row"'));
  assert.ok(cfgEl.innerHTML.includes('class="telem-item"'));
  assert.ok(!cfgEl.innerHTML.includes('<code>players</code>'));

  // 4 & 10) Entrenamiento: mini-pizarra 400×310 con fuentes >= 12px y vista previa de nombre completo en Asistencia
  store.openTrainingModal();
  store.setTrainingPlannerTab('drills');
  const trEl = fakeContainer();
  renderTrainingModal(trEl, store);
  assert.ok(trEl.innerHTML.includes('viewBox="0 0 400 310"'), 'Mini-pizarra debe renderizar a 400×310');
  assert.ok(trEl.innerHTML.includes('font-size="12.5"'), 'Etiquetas de nombres en mini-pizarra deben ser >= 12px');
  assert.ok(trEl.innerHTML.includes('font-size="14"'), 'Dorsales en mini-pizarra deben ser >= 12px');

  store.setTrainingPlannerTab('attendance');
  renderTrainingModal(trEl, store);
  assert.ok(trEl.innerHTML.includes('data-training-note-drill-preview'), 'Asistencia debe mostrar el nombre completo sin truncar');

  // CSS verifica reglas clave de v3.2
  const cssText = fs.readFileSync(new URL('../src/styles/sideline.css', import.meta.url), 'utf8');
  assert.ok(cssText.includes('.threat-pills-dock'), 'CSS debe incluir banda .threat-pills-dock');
  assert.ok(cssText.includes('writing-mode: horizontal-tb !important;'), 'Paneles laterales deben mostrar etiquetas horizontales >= 12px');

  if (store.persistTimer) clearTimeout(store.persistTimer);
  if (storeRehydrated.persistTimer) clearTimeout(storeRehydrated.persistTimer);
});


