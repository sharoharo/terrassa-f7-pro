import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

globalThis.window = { setTimeout, clearTimeout };

import { SidelineStore } from '../src/state/store.js';
import { createBenchDragController } from '../src/layers/benchDrag.js';
import { renderBottomDocks } from '../src/hud/bottomDocks.js';
import { renderBreakBanner, formatBreakCountdown } from '../src/hud/breakBanner.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { suggestFinalPeriodBalanceSubs } from '../src/engines/lineupEngine.js';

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

test('1) Banquillo: insignias de carga (0/2p, is-under/is-met) + drag & drop solo sobre fichas locales', () => {
  const store = new SidelineStore(createMemoryStorage());
  store.setMode('part1');

  const part1 = store.state.match.parts.part1;
  const onPitch = new Set(part1.homeTokens.map((t) => t.playerId));
  const benchPlayers = store.state.match.players.filter((p) => !onPitch.has(p.id));
  assert.ok(benchPlayers.length >= 2, 'debe haber suplentes en banquillo');

  // Marca un suplente como lesionado para verificar que no lleva data-bench-player-id
  const injuredPlayer = benchPlayers[benchPlayers.length - 1];
  store.setPlayerStatus(injuredPlayer.id, 'injured');

  // Haz que el primer suplente ya haya cumplido 2 partes en P2 y P3 (stints cerrados)
  const metPlayer = benchPlayers[0];
  store.state.match.parts.part2.stints = [{ playerId: metPlayer.id, slot: 'DI', inSec: 0, outSec: 600 }];
  store.state.match.parts.part3.stints = [{ playerId: metPlayer.id, slot: 'DI', inSec: 0, outSec: 600 }];

  const dock = { innerHTML: '' };
  renderBottomDocks(dock, store);

  assert.ok(dock.innerHTML.includes('class="bench-load is-met"'), 'jugador con 2/2p muestra badge is-met');
  assert.ok(dock.innerHTML.includes('2/2p'), 'badge muestra 2/2p');
  assert.ok(dock.innerHTML.includes('class="bench-load is-under"'), 'jugador bajo mínimo muestra badge is-under');
  assert.ok(dock.innerHTML.includes('is-need-min'), 'chip bajo mínimo destaca en ámbar');
  assert.ok(dock.innerHTML.includes(`data-bench-player-id="${metPlayer.id}"`), 'chip disponible es arrastrable');
  assert.ok(!dock.innerHTML.includes(`data-bench-player-id="${injuredPlayer.id}"`), 'jugador lesionado no es arrastrable');

  // Pruebas deterministas del controlador benchDrag
  const events = [];
  let hovered = null;
  let mockTarget = null;
  const ctrl = createBenchDragController({
    resolveHomeDropTarget: () => mockTarget,
    onDragStart: (info) => events.push(['start', info.playerId]),
    onHoverChange: (tid) => { hovered = tid; },
    onDropOnHome: (info) => events.push(['drop_home', info.playerId, info.tokenId]),
    onDropCancel: (info) => events.push(['drop_cancel', info.playerId]),
  });

  // A) Scroll horizontal en el banquillo NO dispara drag ni suprime tap
  ctrl.handlePointerDown({ pointerId: 1, playerId: metPlayer.id, clientX: 100, clientY: 600, benchTop: 580 });
  const scrollRes = ctrl.handlePointerMove({ pointerId: 1, clientX: 160, clientY: 598 });
  assert.equal(scrollRes.action, 'scroll_or_wait');
  assert.equal(ctrl.isDragging(), false);
  const upScroll = ctrl.handlePointerUp({ pointerId: 1, clientX: 160, clientY: 598 });
  assert.equal(upScroll.action, 'bench_tap_passthrough');
  assert.equal(ctrl.consumeSuppressedClick(metPlayer.id), false);

  // B) Arrastre hacia arriba y soltar sobre ficha LOCAL realiza cambio y suprime click sintético
  mockTarget = { tokenId: part1.homeTokens[1].id, team: 'home' };
  ctrl.handlePointerDown({ pointerId: 2, playerId: metPlayer.id, clientX: 100, clientY: 600, benchTop: 580 });
  const dragMove = ctrl.handlePointerMove({ pointerId: 2, clientX: 105, clientY: 540 });
  assert.equal(dragMove.action, 'bench_drag_move');
  assert.equal(ctrl.isDragging(), true);
  assert.equal(hovered, part1.homeTokens[1].id);
  const dropOk = ctrl.handlePointerUp({ pointerId: 2, clientX: 105, clientY: 540 });
  assert.equal(dropOk.action, 'bench_drop_home');
  assert.equal(hovered, null);
  assert.deepEqual(events[events.length - 1], ['drop_home', metPlayer.id, part1.homeTokens[1].id]);
  assert.equal(ctrl.consumeSuppressedClick(metPlayer.id), true, 'suprime click sintético tras drag');
  assert.equal(ctrl.consumeSuppressedClick(metPlayer.id), false, 'solo suprime una vez');

  // C) Soltar sobre ficha RIVAL (team === 'away') o césped cancela sin cambiar ni atascar TITULAR?
  mockTarget = { tokenId: 'riv_1', team: 'away' };
  ctrl.handlePointerDown({ pointerId: 3, playerId: metPlayer.id, clientX: 100, clientY: 600, benchTop: 580 });
  ctrl.handlePointerMove({ pointerId: 3, clientX: 100, clientY: 520 });
  assert.equal(hovered, null, 'nunca resalta ficha rival como drop target');
  const dropRival = ctrl.handlePointerUp({ pointerId: 3, clientX: 100, clientY: 520 });
  assert.equal(dropRival.action, 'bench_drop_cancel');
  assert.deepEqual(events[events.length - 1], ['drop_cancel', metPlayer.id]);
});

test('2) Minutos reales (stints[]): seguimiento exacto en cambios en vivo, cierre de parte, Undo/Redo y desempate P4', () => {
  const store = new SidelineStore(createMemoryStorage());
  // Usamos cambios libres para probar cambio en vivo durante P1
  store.updateMatchFormatOverrides({ changesMode: 'libres', periodDurationSec: 900 });
  store.startPeriod(1);

  const part1 = store.state.match.parts.part1;
  const outToken = part1.homeTokens.find((t) => t.slot !== 'P');
  const outPlayerId = outToken.playerId;
  const onPitch = new Set(part1.homeTokens.map((t) => t.playerId));
  const inPlayer = store.state.match.players.find((p) => !onPitch.has(p.id) && !p.isGK);
  assert.ok(outPlayerId && inPlayer);

  // Simulamos 300 s transcurridos (5 min) en P1
  store.state.match.clock.elapsedSec = 300;
  store.state.match.clock.lastTickAt = Date.now();

  const swapRes = store.handleHomeTokenSwap(outToken.id, inPlayer.id);
  assert.equal(swapRes.mode, 'live');
  assert.ok(Array.isArray(part1.stints) && part1.stints.length >= 8, 'stints inicializados y actualizados');

  // El jugador saliente tiene tramo cerrado [0, 300] y el entrante abierto [300, null]
  const outStint = part1.stints.find((s) => s.playerId === outPlayerId);
  const inStint = part1.stints.find((s) => s.playerId === inPlayer.id);
  assert.equal(outStint.inSec, 0);
  assert.equal(outStint.outSec, 300);
  assert.equal(inStint.inSec, 300);
  assert.equal(inStint.outSec, null);

  // Deshacer restaura exactamente stints previos y Rehacer los reaplica
  assert.equal(store.undo(), true);
  assert.equal(part1.homeTokens.find((t) => t.id === outToken.id).playerId, outPlayerId);
  assert.equal(part1.stints.find((s) => s.playerId === inPlayer.id), undefined);
  assert.equal(store.redo(), true);
  assert.equal(part1.homeTokens.find((t) => t.id === outToken.id).playerId, inPlayer.id);

  // Avanzamos al final de P1 (900 s) y cerramos parte
  store.state.match.clock.elapsedSec = 900;
  store.state.match.clock.lastTickAt = Date.now();
  store.endPeriod();

  const outStats = store.getPlayerMatchStats(outPlayerId);
  const inStats = store.getPlayerMatchStats(inPlayer.id);
  assert.equal(outStats.hasRealTime, true);
  assert.equal(outStats.playedSec, 300);
  assert.equal(outStats.realMinutes, 5);
  assert.ok(outStats.partsPlayed.includes(1), 'el jugador sustituido cuenta como participante en P1');

  assert.equal(inStats.hasRealTime, true);
  assert.equal(inStats.playedSec, 600);
  assert.equal(inStats.realMinutes, 10);
  assert.ok(inStats.partsPlayed.includes(1), 'el suplente entrado cuenta en P1');

  // El cajón de Jugadores muestra minutos exactos sin '~'
  store.setDrawer('players');
  const drawerEl = { innerHTML: '', hidden: false };
  renderDrawer(drawerEl, store);
  assert.ok(drawerEl.innerHTML.includes('>5m</span>'), 'muestra 5m exactos sin tilde ~');
  assert.ok(drawerEl.innerHTML.includes('>10m</span>'), 'muestra 10m exactos sin tilde ~');
  assert.ok(drawerEl.innerHTML.includes('Minutos reales jugados'), 'indica tooltip de minutos reales');
  store.setDrawer(null);

  // Desempate por segundos reales en suggestFinalPeriodBalanceSubs:
  // Dos titulares con las mismas partes (1 parte) pero uno jugó 900s y otro 300s -> debe proponer salir primero al de 900s
  const match = store.state.match;
  const part4 = match.parts.part4;
  // Todos los titulares de P4 tienen solo P1 jugada; nos aseguramos de que outPlayerId (300s) y otro titular (900s) estén en P4
  const fullStarterId = part1.homeTokens.find((t) => t.slot !== 'P' && t.playerId !== inPlayer.id).playerId;
  const p4FieldTokens = part4.homeTokens.filter((t) => t.slot !== 'P');
  p4FieldTokens[0].playerId = outPlayerId; // 300s reales
  p4FieldTokens[1].playerId = fullStarterId; // 900s reales
  // Reseteamos partes 2 y 3 para que ambos empaten a 1 parte previa
  match.parts.part2.homeTokens = [];
  match.parts.part2.stints = [];
  match.parts.part3.homeTokens = [];
  match.parts.part3.stints = [];

  const balance = suggestFinalPeriodBalanceSubs({
    part: part4,
    allParts: match.parts,
    players: match.players,
    matrix: match.matrix,
    rules: match.competitionRules,
    maxSubs: 2,
    liveElapsedSec: 0,
  });
  assert.ok(balance.pairs.length >= 1, 'debe sugerir al menos 1 relevo');
  assert.notEqual(balance.pairs[0].outPlayerId, outPlayerId, 'no debe sacar al titular de 300s antes que a uno de 900s');
  assert.ok(balance.pairs[0].outSec >= 900, 'prioriza sacar antes a un titular con 900s reales frente al de 300s');
});

test('3) Asistente de descanso: auto-apertura entre partes, cuenta atrás 2m/3m/5m, alertas 30s/0s, aplicar pendingSubs con Undo y sw.js', () => {
  const store = new SidelineStore(createMemoryStorage());
  store.setMode('part1');

  // Programamos 1 cambio al descanso durante P1 (Liga F7 -> ventana break en P1)
  const part1 = store.state.match.parts.part1;
  const part2 = store.state.match.parts.part2;
  const outTok = part1.homeTokens.find((t) => t.slot !== 'P');
  const onPitchP1 = new Set(part1.homeTokens.map((t) => t.playerId));
  const benchP1 = store.state.match.players.find((p) => !onPitchP1.has(p.id) && !p.isGK);
  const sched = store.handleHomeTokenSwap(outTok.id, benchP1.id);
  assert.equal(sched.mode, 'scheduled');
  assert.equal(part1.pendingSubs.length, 1);

  // Cerramos P1 -> se abre automáticamente el Asistente de Descanso (P1 -> P2)
  const endRes = store.endPeriod();
  assert.equal(endRes.isFinal, false);
  assert.equal(endRes.nextPeriod, 2);
  assert.ok(store.state.ui.breakTimer, 'breakTimer debe abrirse tras cerrar P1');
  assert.equal(store.state.ui.breakTimer.fromPeriod, 1);
  assert.equal(store.state.ui.breakTimer.nextPeriod, 2);
  assert.equal(store.state.ui.breakTimer.running, true);

  // Renderizado del banner de descanso con presets y CTA de 1 toque para aplicar cambios
  const bannerEl = { innerHTML: '', hidden: true };
  renderBreakBanner(bannerEl, store);
  assert.equal(bannerEl.hidden, false);
  assert.ok(bannerEl.innerHTML.includes('DESCANSO · P1 → P2'));
  assert.ok(bannerEl.innerHTML.includes('data-action="break:preset:120"'));
  assert.ok(bannerEl.innerHTML.includes('data-action="break:preset:180"'));
  assert.ok(bannerEl.innerHTML.includes('data-action="break:preset:300"'));
  assert.ok(bannerEl.innerHTML.includes('data-action="break:applySubs"'));
  assert.ok(bannerEl.innerHTML.includes('Iniciar P2'));

  // Aplicar cambios programados al descanso sobre P2 (sin duplicar jugadores) y comprobar Undo
  const p2Before = part2.homeTokens.map((t) => t.playerId);
  const appliedCount = store.applyBreakPendingSubs();
  assert.equal(appliedCount, 1);
  assert.equal(part1.pendingSubs.length, 0);
  const p2After = part2.homeTokens.map((t) => t.playerId);
  assert.ok(p2After.includes(benchP1.id), 'el jugador entrante queda titular en P2');
  assert.equal(new Set(p2After.filter(Boolean)).size, p2After.filter(Boolean).length, 'sin jugadores duplicados en P2');

  assert.equal(store.undo(), true, 'Undo revierte los cambios aplicados en el descanso');
  assert.deepEqual(part2.homeTokens.map((t) => t.playerId), p2Before);

  // Presets, pausa/reanudar y alertas 30s + 0s (una sola vez cada una)
  store.setBreakTimerDuration(120);
  assert.equal(store.state.ui.breakTimer.durationSec, 120);
  assert.equal(formatBreakCountdown(120), '02:00');

  const t0 = store.state.ui.breakTimer.lastTickAt;
  const warn30 = store.checkBreakTimerAlerts(t0 + 91_000); // quedan 29 s
  assert.equal(warn30?.kind, 'warn30');
  assert.equal(store.checkBreakTimerAlerts(t0 + 95_000), null, 'warn30 no se repite');

  const doneAlert = store.checkBreakTimerAlerts(t0 + 121_000); // 0 s
  assert.equal(doneAlert?.kind, 'done');
  assert.equal(store.state.ui.breakTimer.running, false);
  assert.equal(store.checkBreakTimerAlerts(t0 + 125_000), null, 'done no se repite');

  // Iniciar P2 cierra automáticamente el asistente de descanso
  store.startPeriod(2);
  assert.equal(store.state.ui.breakTimer, null);

  // En partido de 1 parte (o última parte), endPeriod NO abre el asistente de descanso
  store.updateMatchFormatOverrides({ periodCount: 1 });
  store.startPeriod(1);
  const finalRes = store.endPeriod();
  assert.equal(finalRes.isFinal, true);
  assert.equal(store.state.ui.breakTimer, null, 'no abre descanso al finalizar última parte');

  // Service worker incluye benchDrag.js y breakBanner.js
  const swText = fs.readFileSync(path.join(__dirname, '../public/sw.js'), 'utf8');
  assert.ok(swText.includes("'../src/layers/benchDrag.js'"), 'sw.js cachea benchDrag.js');
  assert.ok(swText.includes("'../src/hud/breakBanner.js'"), 'sw.js cachea breakBanner.js');
  assert.match(swText, /terrassa-f7-pro-(?:v2\.(1[1-9]|[2-9]\d)|v[3-9]\.\d+)-shell-v\d+/, 'sw.js actualiza CACHE_NAME');
});
