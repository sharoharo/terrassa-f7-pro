import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import { APP_VERSION } from '../src/data/defaults.js';
import { SidelineStore } from '../src/state/store.js';
import { buildLockerBriefingData, renderLockerBriefingModal } from '../src/modes/lockerBriefingModal.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { renderPartsQuickPopover } from '../src/hud/partsQuickPopover.js';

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
  return { hidden: true, className: '', innerHTML: '', dataset: {} };
}

test('v2.27: buildLockerBriefingData construye las 3 pantallas (7 inicial P1, Plan jugadas/Top 3 rival y Claves rival)', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.autoGenerateAllParts();

  // Configurar rival, consigna y 1 amenaza para probar Pantalla 3
  store.updateMatchMeta({ premises: 'Presión tras pérdida 5 segundos y salida limpia por bandas' });
  store.updateRivalMeta({ name: 'CE Sabadell S12' });
  store.setRivalFormation('2-3-1');
  store.updateRivalStyle({ block: 'high', buildUp: 'short', transitions: 'fast' });
  const rivalTok = store.state.match.parts.part1.awayTokens[5] || store.state.match.parts.part1.awayTokens[1];
  store.toggleRivalThreat(rivalTok.id);
  store.toggleRivalThreatTag(rivalTok.id, 'Velocidad');

  // Sin plan fijado: debe recomendar el Top 3 frente al rival
  const dataAuto = buildLockerBriefingData(store);
  assert.equal(dataAuto.slide, 0);
  assert.equal(dataAuto.screen1.starters.length, 7);
  assert.equal(dataAuto.screen1.bench.length, 3);
  assert.ok(dataAuto.screen1.spokenScript.includes('primera parte'));
  assert.ok(dataAuto.screen1.spokenScript.includes('banquillo'));

  assert.equal(dataAuto.screen2.source, 'recommended');
  assert.equal(dataAuto.screen2.plays.length, 3);
  assert.ok(dataAuto.screen2.activePlay);
  assert.ok(dataAuto.screen2.activePlay.stepsCount >= 1);
  assert.ok(dataAuto.screen2.activePlay.stepSpeech.length > 10);

  assert.equal(dataAuto.screen3.rival.name, 'CE Sabadell S12');
  assert.equal(dataAuto.screen3.rival.formation, '2-3-1');
  assert.equal(dataAuto.screen3.rival.threats.length, 1);
  assert.ok(dataAuto.screen3.keys.some((k) => k.tag === 'CONSIGNA' && k.text.includes('Presión tras pérdida')));
  assert.ok(dataAuto.screen3.keys.some((k) => k.tag === 'PELIGRO'));
  assert.ok(dataAuto.screen3.spokenScript.includes('CE Sabadell S12'));

  // Al fijar 2 jugadas en el Plan del día, Pantalla 2 prioriza exactamente esas jugadas
  const p0 = store.state.playbook[0];
  const p1 = store.state.playbook[1];
  store.toggleMatchPlanPlay(p0.id);
  store.toggleMatchPlanPlay(p1.id);
  const dataPlan = buildLockerBriefingData(store);
  assert.equal(dataPlan.screen2.source, 'plan');
  assert.deepEqual(
    dataPlan.screen2.plays.map((pl) => pl.id),
    store.state.match.matchPlanPlayIds
  );
  assert.equal(dataPlan.screen2.plays.length, 2);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.27: renderLockerBriefingModal navega por las 3 pantallas, anima pasos y expone accesos desde Lineup, Playbook y Vista rápida', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.autoGenerateAllParts();

  const el = fakeContainer();
  // Cerrado por defecto
  renderLockerBriefingModal(el, store);
  assert.equal(el.hidden, true);
  assert.equal(el.innerHTML, '');

  // Abrir en Pantalla 1 (7 inicial P1)
  store.openLockerBriefing(0);
  assert.equal(store.state.ui.lockerBriefingOpen, true);
  assert.equal(store.state.ui.lockerBriefingSlide, 0);
  renderLockerBriefingModal(el, store);
  assert.equal(el.hidden, false);
  assert.ok(el.innerHTML.includes('CHARLA VESTUARIO'));
  assert.ok(el.innerHTML.includes('data-locker-slide="0"'));
  assert.ok(el.innerHTML.includes('data-action="locker:openVideo"'));
  assert.ok(el.innerHTML.includes('data-action="locker:speak"'));
  assert.ok(el.innerHTML.includes('data-action="locker:next"'));

  // Pasar a Pantalla 2 (Plan de jugadas) y cambiar jugada/paso
  store.setLockerBriefingSlide(1);
  renderLockerBriefingModal(el, store);
  assert.ok(el.innerHTML.includes('data-locker-slide="1"'));
  assert.ok(el.innerHTML.includes('data-action="locker:toggleAnim"'));
  assert.ok(el.innerHTML.includes('data-action="locker:loadPlay:'));
  store.setLockerPlayIndex(1);
  assert.equal(store.state.ui.lockerPlayIndex, 1);
  assert.equal(store.state.ui.lockerStepIndex, 0);
  store.setLockerStepIndex(1);
  assert.equal(store.state.ui.lockerStepIndex, 1);

  // Pasar a Pantalla 3 (Claves rival) -> muestra botón "¡A jugar!"
  store.setLockerBriefingSlide(2);
  renderLockerBriefingModal(el, store);
  assert.ok(el.innerHTML.includes('data-locker-slide="2"'));
  assert.ok(el.innerHTML.includes('data-action="locker:kickoff"'));
  assert.ok(el.innerHTML.includes('¡A jugar!'));

  // Cerrar limpia el contenedor
  store.closeLockerBriefing();
  renderLockerBriefingModal(el, store);
  assert.equal(el.hidden, true);
  assert.equal(el.innerHTML, '');

  // Accesos rápidos en drawers (Lineup, Playbook) y popover Vista rápida de partes
  const drawerEl = fakeContainer();
  store.setDrawer('lineup');
  renderDrawer(drawerEl, store);
  assert.ok(drawerEl.innerHTML.includes('data-action="locker:open"'));

  store.setDrawer('playbook');
  renderDrawer(drawerEl, store);
  assert.ok(drawerEl.innerHTML.includes('data-action="locker:open:1"'));

  store.setDrawer(null);
  store.togglePartsQuick(true);
  const popEl = fakeContainer();
  renderPartsQuickPopover(popEl, store);
  assert.ok(popEl.innerHTML.includes('data-action="locker:open"'));

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.27: versión APP_VERSION y caché offline en sw.js actualizadas', () => {
  assert.match(APP_VERSION, /^(?:v2\.(2[7-9]|[3-9]\d)|v[3-9]\.\d+)$/);
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(2[7-9]|[3-9]\d)|v[3-9]\.\d+)-/);
  assert.ok(swText.includes("'../src/modes/lockerBriefingModal.js'"));
});
