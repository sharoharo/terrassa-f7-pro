import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import { APP_VERSION } from '../src/data/defaults.js';
import { MODES, SidelineStore } from '../src/state/store.js';
import { renderTopBar } from '../src/hud/topBar.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { computeMatchProgressState, renderMatchProgressBar } from '../src/hud/matchProgressBar.js';
import { buildPartsQuickData, renderPartsQuickPopover } from '../src/hud/partsQuickPopover.js';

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

test('v2.26: MODO PIZARRA (P / tactic) eliminado por completo del arranque, cabecera, barra segmentada y selector', async () => {
  assert.ok(!MODES.includes('tactic'), 'MODES no debe contener tactic');

  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  // Arranque siempre en parte activa (part1), nunca tactic ni badge P
  assert.equal(store.state.mode, 'part1');
  assert.equal(store.getBoardModeBadge(), '1');
  assert.ok(store.getCurrentPart(), 'getCurrentPart siempre devuelve la parte activa');

  // Incluso una llamada legacy a setMode('tactic') o setModeByBadge('P') mantiene vista operativa en parte activa
  store.setMode('tactic');
  assert.equal(store.state.mode, 'part1');
  store.setModeByBadge('P');
  assert.equal(store.state.mode, 'part1');
  assert.equal(store.getBoardModeBadge(), '1');

  // TopBar y barra segmentada sin rastro de MODO PIZARRA ni clase is-pizarra
  const topEl = fakeContainer();
  renderTopBar(topEl, store);
  assert.ok(!topEl.innerHTML.includes('MODO PIZARRA'));
  assert.ok(!topEl.innerHTML.includes('is-pizarra'));
  assert.ok(topEl.innerHTML.includes('data-action="partsQuick:toggle"'));

  const prog = computeMatchProgressState(store);
  assert.equal(prog.isPizarra, undefined);
  assert.match(prog.readout, /^P1 · 00:00 \/ 15:00$/);
  const barHtml = renderMatchProgressBar(store);
  assert.ok(!barHtml.includes('MODO PIZARRA'));

  // Selector de partes sin opción P / PIZARRA
  store.setDrawer('modePicker');
  const drawerEl = fakeContainer();
  renderDrawer(drawerEl, store);
  assert.ok(!drawerEl.innerHTML.includes('data-action="mode:badge:P"'));
  assert.ok(!drawerEl.innerHTML.includes('Modo libre (P)'));

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.26: vista rápida de partes en 1 toque muestra duración, estado, 7 titulares, mínimos (2/2p) y chuleta sin alterar reloj ni alineación', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.autoGenerateAllParts();

  // Reloj corriendo en Parte 2 con 3:00 jugados
  store.setModeByBadge('2');
  store.state.match.clock = { period: 2, elapsedSec: 180, running: true, lastTickAt: Date.now() };
  const lineupBefore = store.getActiveBoard().homeTokens.map((t) => `${t.slot}:${t.playerId}`);

  // Abrir vista rápida en 1 toque -> NO altera reloj ni alineación en vivo
  store.togglePartsQuick();
  assert.equal(store.state.ui.partsQuickOpen, true);
  assert.equal(store.state.match.clock.running, true);
  assert.equal(store.state.match.clock.period, 2);
  assert.deepEqual(
    store.getActiveBoard().homeTokens.map((t) => `${t.slot}:${t.playerId}`),
    lineupBefore
  );

  const data = buildPartsQuickData(store);
  assert.equal(data.periodCount, 4);
  assert.equal(data.parts.length, 4);
  assert.equal(data.parts[0].statusLabel, 'Completada');
  assert.ok(data.parts[1].statusLabel.startsWith('Activa'));
  assert.equal(data.parts[2].statusLabel, 'Pendiente');
  assert.equal(data.parts[3].statusLabel, 'Pendiente');
  data.parts.forEach((p) => {
    assert.equal(p.starters.length, 7);
    assert.ok(p.durationLabel.includes('15:00'));
  });
  assert.equal(data.minSummary.length, 10);
  assert.ok(data.minSummary.some((m) => /\d\/2p/.test(m.badgeText)));
  assert.ok(data.nextCheatSheet);
  assert.equal(data.nextCheatSheet.fromPeriod, 2);
  assert.equal(data.nextCheatSheet.nextPeriod, 3);

  const popEl = fakeContainer();
  renderPartsQuickPopover(popEl, store);
  assert.equal(popEl.hidden, false);
  assert.ok(popEl.innerHTML.includes('pq-backdrop'));
  assert.ok(popEl.innerHTML.includes('data-action="partsQuick:close"'));
  assert.ok(popEl.innerHTML.includes('Completada'));
  assert.ok(popEl.innerHTML.includes('Pendiente'));
  assert.ok(popEl.innerHTML.includes('Chuleta P2 → P3'));
  assert.ok(popEl.innerHTML.includes('data-action="partsQuick:openOverview"'));
  assert.ok(popEl.innerHTML.includes('data-action="partsQuick:openLineup"'));

  // Adaptación a periodCount = 2 (Torneo)
  store.applyMatchFormatPreset('torneo', { periodCount: 2 });
  const data2 = buildPartsQuickData(store);
  assert.equal(data2.periodCount, 2);
  assert.equal(data2.parts.length, 2);

  // Cerrar vista rápida -> reloj y alineación en vivo siguen intactos
  store.closePartsQuick();
  assert.equal(store.state.ui.partsQuickOpen, false);
  assert.equal(store.state.match.clock.running, true);
  renderPartsQuickPopover(popEl, store);
  assert.equal(popEl.hidden, true);
  assert.equal(popEl.innerHTML, '');

  // Versión y caché sw.js + cero referencias huérfanas a MODO PIZARRA en src/
  assert.match(APP_VERSION, /^(?:v2\.(2[6-9]|[3-9]\d)|v[3-9]\.\d+)$/);
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(2[6-9]|[3-9]\d)|v[3-9]\.\d+)-/);
  assert.ok(swText.includes("'../src/hud/partsQuickPopover.js'"));

  if (store.persistTimer) clearTimeout(store.persistTimer);
});
