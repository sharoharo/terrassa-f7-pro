import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import { APP_VERSION } from '../src/data/defaults.js';
import { SidelineStore } from '../src/state/store.js';
import {
  buildPartsOverviewData,
  extractExecutedSubsFromPart,
  formatPartsOverviewText,
} from '../src/utils/partsOverview.js';
import { renderPartsOverviewModal } from '../src/modes/partsOverviewModal.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { renderConfigView } from '../src/modes/configView.js';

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
  return { hidden: true, innerHTML: '' };
}

test('v2.23: buildPartsOverviewData reúne las 4 partes configuradas con 7 titulares, 3 reservas y cambios sugeridos en P4', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.autoGenerateAllParts();

  const ov = buildPartsOverviewData(store);
  assert.equal(ov.header.periodCount, 4);
  assert.equal(ov.parts.length, 4);

  ov.parts.forEach((p, idx) => {
    assert.equal(p.number, idx + 1);
    assert.equal(p.starters.length, 7, `Parte ${idx + 1} debe tener 7 titulares`);
    assert.equal(p.reserves.length, 3, `Parte ${idx + 1} debe tener 3 reservas`);
    const starterIds = new Set(p.starters.map((s) => s.playerId));
    p.reserves.forEach((r) => {
      assert.ok(!starterIds.has(r.playerId), `Reserva ${r.name} no puede estar entre titulares de P${idx + 1}`);
    });
  });

  // La última parte (P4) debe detectar cambios sugeridos de equilibrio para los reservas con menos partes
  assert.ok(ov.finalPart.isFinal);
  assert.equal(ov.finalPart.partId, 'part4');
  assert.equal(ov.finalPart.subs.mode, 'suggested');
  assert.ok(ov.finalPart.subs.suggested.length >= 1, 'Debe sugerir al menos 1 cambio de equilibrio en P4');
  assert.ok(
    ov.finalPart.subs.suggested.every((s) => s.outPlayerId && s.inPlayerId && s.outPlayerId !== s.inPlayerId),
    'Cada cambio sugerido debe tener salida e ingreso válidos y distintos'
  );

  // Resumen de partes por jugador para los 10 futbolistas
  assert.equal(ov.playerSummary.length, 10);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.23: soporta cambios fijados (configured) y cambios ejecutados en vivo (executed) en la última parte', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.autoGenerateAllParts();

  // 1) Fijar cambios sugeridos en P4 mediante store.scheduleFinalPartSubs
  const before = buildPartsOverviewData(store);
  const suggested = before.finalPart.subs.suggested;
  assert.ok(suggested.length >= 1);
  const scheduledCount = store.scheduleFinalPartSubs(suggested);
  assert.equal(scheduledCount, suggested.length);

  const afterSchedule = buildPartsOverviewData(store);
  assert.equal(afterSchedule.finalPart.subs.mode, 'configured');
  assert.equal(afterSchedule.finalPart.subs.configured.length, suggested.length);

  // 2) Simular cambios ejecutados en vivo durante P4 (stints con salida/entrada en min 7:30 = 450s)
  const p4 = store.state.match.parts.part4;
  p4.pendingSubs = [];
  const firstSub = suggested[0];
  p4.stints = [
    ...p4.homeTokens.map((t) => ({
      playerId: t.playerId,
      slot: t.slot,
      inSec: 0,
      outSec: t.playerId === firstSub.outPlayerId ? 450 : null,
    })),
    {
      playerId: firstSub.inPlayerId,
      slot: firstSub.slot,
      inSec: 450,
      outSec: null,
    },
  ];

  const playersById = new Map(store.state.match.players.map((p) => [p.id, p]));
  const executed = extractExecutedSubsFromPart(p4, playersById);
  assert.equal(executed.length, 1);
  assert.equal(executed[0].outPlayerId, firstSub.outPlayerId);
  assert.equal(executed[0].inPlayerId, firstSub.inPlayerId);
  assert.equal(executed[0].atLabel, '7:30');

  const afterExec = buildPartsOverviewData(store);
  assert.equal(afterExec.finalPart.subs.mode, 'executed');
  assert.equal(afterExec.finalPart.subs.activeList.length, 1);
  assert.equal(afterExec.finalPart.subs.activeList[0].atLabel, '7:30');

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.23: respeta partidos de 2 partes y genera texto limpio para WhatsApp', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.applyMatchFormatPreset('torneo', { periodCount: 2 });
  store.autoGenerateAllParts();

  const ov = buildPartsOverviewData(store);
  assert.equal(ov.header.periodCount, 2);
  assert.equal(ov.parts.length, 2);
  assert.equal(ov.finalPart.partId, 'part2');

  const txt = formatPartsOverviewText(ov);
  assert.ok(txt.includes('EXTRACTO P1–P2'));
  assert.ok(txt.includes('PARTE 1'));
  assert.ok(txt.includes('PARTE 2'));
  assert.ok(txt.includes('Reservas:'));
  assert.ok(txt.includes('Reparto de partes:'));

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.23: renderPartsOverviewModal, accesos desde Partes/Ajustes, versión v2.23 y caché sw.js', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.autoGenerateAllParts();

  // Acceso desde el drawer Partes y Matriz
  store.setDrawer('lineup');
  const drawerEl = fakeContainer();
  renderDrawer(drawerEl, store);
  assert.ok(drawerEl.innerHTML.includes('data-action="overview:open"'));
  assert.ok(drawerEl.innerHTML.includes('Extracto P1–P4'));

  // Acceso desde Ajustes (tab Partido)
  store.setMode('config');
  store.state.ui.configTab = 'rules';
  const cfgEl = fakeContainer();
  renderConfigView(cfgEl, store);
  assert.ok(cfgEl.innerHTML.includes('data-action="overview:open"'));

  // Modal cerrado inicialmente
  const ovEl = fakeContainer();
  renderPartsOverviewModal(ovEl, store);
  assert.equal(ovEl.hidden, true);
  assert.equal(ovEl.innerHTML, '');

  // Abrir modal -> muestra las 4 partes en SVG, reservas, cambios última parte y botones PNG/Copiar
  store.openPartsOverview();
  assert.equal(store.state.ui.partsOverviewOpen, true);
  renderPartsOverviewModal(ovEl, store);
  assert.equal(ovEl.hidden, false);
  assert.equal((ovEl.innerHTML.match(/class="ov-mini-pitch"/g) || []).length, 4);
  assert.equal((ovEl.innerHTML.match(/data-overview-part="part\d"/g) || []).length, 4);
  assert.ok(ovEl.innerHTML.includes('data-action="overview:exportPng"'));
  assert.ok(ovEl.innerHTML.includes('data-action="overview:copyText"'));
  assert.ok(ovEl.innerHTML.includes('data-action="overview:close"'));
  assert.ok(ovEl.innerHTML.includes('ov-final-subs'));
  assert.ok(ovEl.innerHTML.includes('ov-reserves-row'));

  store.closePartsOverview();
  renderPartsOverviewModal(ovEl, store);
  assert.equal(ovEl.hidden, true);

  // Versión y caché PWA
  assert.match(APP_VERSION, /^(?:v2\.(2[3-9]|[3-9]\d)|v[3-9]\.\d+)$/);
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(2[3-9]|[3-9]\d)|v[3-9]\.\d+)-/);
  assert.ok(swText.includes("'../src/utils/partsOverview.js'"));
  assert.ok(swText.includes("'../src/modes/partsOverviewModal.js'"));

  if (store.persistTimer) clearTimeout(store.persistTimer);
});
