import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

globalThis.window = { setTimeout, clearTimeout };

import { SidelineStore } from '../src/state/store.js';
import { renderTopBar } from '../src/hud/topBar.js';
import { renderQuickUndoPill } from '../src/hud/quickUndoPill.js';
import { renderBottomDocks, sortBenchByPriority } from '../src/hud/bottomDocks.js';
import { renderPopovers } from '../src/hud/popovers.js';
import { createTokenGestureController } from '../src/layers/tokenGestures.js';
import { renderMatchSetupWizard } from '../src/modes/matchSetupWizard.js';
import { createPitchMetrics } from '../src/pitch/renderer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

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

test('v2.12 (1) Anti-errores reloj (2 toques + restoreClockSnapshot) y botón flotante Deshacer a 1 toque', () => {
  const store = new SidelineStore(createMemoryStorage());
  store.startPeriod(1);
  store.state.match.clock.elapsedSec = 245;
  store.state.match.clock.lastTickAt = Date.now();

  // Armado de 2 toques en timer:reset se refleja en topBar con clase is-armed
  assert.equal(store.isClockResetArmed(), false);
  const now = Date.now();
  store.armClockReset(now, 3500);
  assert.equal(store.isClockResetArmed(now + 1000), true);
  assert.equal(store.isClockResetArmed(now + 4000), false);

  const topEl = { innerHTML: '' };
  renderTopBar(topEl, store);
  assert.ok(topEl.innerHTML.includes('clock-reset-btn is-armed'), 'muestra estado armado en el botón reiniciar reloj');

  // resetTimer devuelve snapshot completo y restoreClockSnapshot restaura segundos y stints
  const snap = store.resetTimer();
  assert.ok(snap.elapsedSec >= 245);
  assert.equal(store.getLiveElapsedSec(), 0);
  assert.equal(store.state.match.parts.part1.stints.length, 0);

  assert.equal(store.restoreClockSnapshot(snap), true);
  assert.ok(store.getLiveElapsedSec() >= 245, 'restaura segundos previos tras Deshacer reinicio');
  assert.ok(store.state.match.parts.part1.stints.length > 0, 'restaura stints previos de la parte');

  // Botón flotante Deshacer oculto sin historial, visible tras acción con contador y oculto en modales
  const undoEl = { innerHTML: '', hidden: true };
  renderQuickUndoPill(undoEl, store);
  assert.equal(undoEl.hidden, true, 'oculto si no hay historial que deshacer');

  store.pushHistory();
  store.pushHistory();
  renderQuickUndoPill(undoEl, store);
  assert.equal(undoEl.hidden, false, 'visible automáticamente cuando canUndo() es true');
  assert.ok(undoEl.innerHTML.includes('data-action="quick:undo"'));
  assert.ok(undoEl.innerHTML.includes('class="quick-undo-count">2<'));

  store.setRightRailOpen(true);
  renderQuickUndoPill(undoEl, store);
  assert.equal(undoEl.hidden, true, 'se oculta si el panel derecho está abierto');
});

test('v2.12 (2) Banquillo ordenado por prioridad + menú doble pulso (Gol, Relevo ideal, Permutar con aislamiento)', () => {
  const store = new SidelineStore(createMemoryStorage());
  store.setMode('part1');

  const part1 = store.state.match.parts.part1;
  const onPitch = new Set(part1.homeTokens.map((t) => t.playerId));
  const bench = store.state.match.players.filter((p) => !onPitch.has(p.id));
  assert.ok(bench.length >= 3);

  // p0 bloqueado (lesión), p1 ya cumplió 2/2p, p2 tiene 0/2p -> orden esperado: p2 primero, luego p1, p0 al final
  const [p0, p1, p2] = bench;
  store.setPlayerStatus(p0.id, 'injured');
  store.state.match.parts.part2.stints = [{ playerId: p1.id, slot: 'C', inSec: 0, outSec: 600 }];
  store.state.match.parts.part3.stints = [{ playerId: p1.id, slot: 'C', inSec: 0, outSec: 600 }];

  const sorted = sortBenchByPriority(
    [p0, p1, p2],
    (id) => store.getPlayerMatchStats(id),
    { strictNorm: true, minReq: 2 }
  );
  assert.equal(sorted[0].id, p2.id, 'suplente con 0/2p aparece primero');
  assert.equal(sorted[1].id, p1.id, 'suplente con 2/2p aparece después');
  assert.equal(sorted[2].id, p0.id, 'jugador lesionado/bloqueado queda al final');

  // Popover de ficha LOCAL muestra Gol, Relevo ideal y Permutar; ficha RIVAL nunca los muestra
  const metrics = createPitchMetrics(400, 680, { explainMode: false });
  const tokA = part1.homeTokens[1];
  const tokB = part1.homeTokens[2];
  store.selectToken(tokA.id, 'home');
  const popEl = { innerHTML: '' };
  renderPopovers(popEl, store, metrics);
  assert.ok(popEl.innerHTML.includes(`data-action="token:quickGoal:${tokA.playerId}"`), 'incluye botón Gol 1 toque');
  assert.ok(popEl.innerHTML.includes(`data-action="token:quickSub:${tokA.id}:`), 'incluye botón Relevo recomendado');
  assert.ok(popEl.innerHTML.includes(`data-action="token:startSwap:${tokA.id}"`), 'incluye botón Permutar');

  const awayTok = part1.awayTokens[0];
  store.selectToken(awayTok.id, 'away');
  renderPopovers(popEl, store, metrics);
  assert.ok(!popEl.innerHTML.includes('token:quickGoal:'), 'ficha rival nunca muestra Gol local');
  assert.ok(!popEl.innerHTML.includes('token:startSwap:'), 'ficha rival nunca muestra Permutar local');

  // Permuta titular <-> titular conserva minutos continuos (stints) y admite Undo
  store.startPeriod(1);
  const pidA = tokA.playerId;
  const pidB = tokB.playerId;
  const slotA = tokA.slot;
  const slotB = tokB.slot;

  store.startPitchSwap(tokA.id);
  const dockEl = { innerHTML: '' };
  renderBottomDocks(dockEl, store);
  assert.ok(dockEl.innerHTML.includes('PERMUTAR?'), 'banquillo muestra pill cancelable PERMUTAR?');

  // Tocar un rival en modo permuta cancela limpiamente sin atascar ni cruzar equipos
  let pitchSwapResult = null;
  let pitchSwapCancelled = false;
  const gestures = createTokenGestureController({
    getPitchSwapTokenId: () => store.state.ui.pitchSwapTokenId,
    onPitchSwapHome: (info) => { pitchSwapResult = info; },
    onPitchSwapCancel: () => { pitchSwapCancelled = true; store.cancelPitchSwap(); },
  });
  gestures.handlePointerDown({
    pointerId: 1,
    clientX: 100,
    clientY: 100,
    hit: { tokenId: awayTok.id, team: 'away', token: awayTok },
  });
  assert.equal(pitchSwapCancelled, true, 'tocar rival cancela modo PERMUTAR?');
  assert.equal(store.state.ui.pitchSwapTokenId, null);
  assert.equal(pitchSwapResult, null);

  // Tocar otro titular local ejecuta la permuta y conserva stints abiertos
  store.startPitchSwap(tokA.id);
  gestures.handlePointerDown({
    pointerId: 2,
    clientX: 120,
    clientY: 200,
    hit: { tokenId: tokB.id, team: 'home', token: tokB },
  });
  assert.deepEqual(pitchSwapResult, { fromTokenId: tokA.id, toTokenId: tokB.id, token: tokB });

  const swapRes = store.swapHomeTokensOnPitch(tokA.id, tokB.id);
  assert.equal(swapRes.ok, true);
  assert.equal(tokA.playerId, pidB);
  assert.equal(tokB.playerId, pidA);
  const openStintA = part1.stints.find((s) => s.playerId === pidA && s.outSec === null);
  assert.equal(openStintA.slot, slotB, 'actualiza el puesto en el stint abierto sin cortar minutos');

  assert.equal(store.undo(), true, 'Undo revierte la permuta');
  const restoredA = part1.homeTokens.find((t) => t.id === tokA.id);
  const restoredB = part1.homeTokens.find((t) => t.id === tokB.id);
  assert.equal(restoredA.playerId, pidA);
  assert.equal(restoredB.playerId, pidB);
  assert.equal(restoredA.slot, slotA);
});

test('v2.12 (3) Asistente guiado Preparar Partido (3 pasos: Formato -> Convocatoria -> Autogenerar P1) y sw.js', () => {
  const store = new SidelineStore(createMemoryStorage());
  const wizEl = { innerHTML: '', hidden: true };

  // Abrir Paso 1
  store.openSetupWizard(1);
  renderMatchSetupWizard(wizEl, store);
  assert.equal(wizEl.hidden, false);
  assert.ok(wizEl.innerHTML.includes('Preparar partido'));
  assert.ok(wizEl.innerHTML.includes('data-action="format:preset:torneo"'));

  // Cambiar a Torneo 2 partes y avanzar a Paso 2 (Convocatoria)
  store.applyMatchFormatPreset('torneo');
  store.setSetupWizardStep(2);
  renderMatchSetupWizard(wizEl, store);
  assert.ok(wizEl.innerHTML.includes('data-action="wizard:allPresent"'));

  // Marcar 2 jugadores como ausentes hoy
  const absentA = store.state.match.players[store.state.match.players.length - 1];
  const absentB = store.state.match.players[store.state.match.players.length - 2];
  store.togglePlayerAttendance(absentA.id);
  store.togglePlayerAttendance(absentB.id);
  assert.equal(store.getPlayerById(absentA.id).available, false);
  assert.equal(store.getPlayerById(absentB.id).available, false);

  // Paso 3: resumen + finalizar autogenerando P1–P2 sin los ausentes
  store.setSetupWizardStep(3);
  renderMatchSetupWizard(wizEl, store);
  assert.ok(wizEl.innerHTML.includes('data-action="wizard:finish"'));
  assert.ok(wizEl.innerHTML.includes('Empezar en Parte 1'));

  const done = store.finishSetupWizard({ autoGenerate: true, startInPart1: true });
  assert.equal(store.state.ui.setupWizard, null, 'cierra el asistente al terminar');
  assert.equal(store.state.mode, 'part1', 'arranca directamente en Parte 1');
  assert.equal(done.periodCount, 2);

  // Verificar que los ausentes no fueron alineados en P1 ni P2
  const p1Ids = store.state.match.parts.part1.homeTokens.map((t) => t.playerId);
  const p2Ids = store.state.match.parts.part2.homeTokens.map((t) => t.playerId);
  assert.ok(!p1Ids.includes(absentA.id) && !p1Ids.includes(absentB.id), 'ausentes excluidos de P1');
  assert.ok(!p2Ids.includes(absentA.id) && !p2Ids.includes(absentB.id), 'ausentes excluidos de P2');

  // Service worker precachea los nuevos módulos v2.12
  const swText = fs.readFileSync(path.join(__dirname, '../public/sw.js'), 'utf8');
  assert.ok(swText.includes("'../src/hud/quickUndoPill.js'"), 'sw.js cachea quickUndoPill.js');
  assert.ok(swText.includes("'../src/modes/matchSetupWizard.js'"), 'sw.js cachea matchSetupWizard.js');
  assert.match(swText, /terrassa-f7-pro-(?:v2\.(1[2-9]|[2-9]\d)|v[3-9]\.\d+)-shell-v\d+/, 'sw.js actualiza CACHE_NAME a v2.12+');
});
