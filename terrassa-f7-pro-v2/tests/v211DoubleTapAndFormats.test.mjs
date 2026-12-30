import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

globalThis.window = { setTimeout, clearTimeout };

import { createTokenGestureController, resolveTokenHit, DOUBLE_TAP_WINDOW_MS, DRAG_THRESHOLD_PX } from '../src/layers/tokenGestures.js';
import { SidelineStore } from '../src/state/store.js';
import { computeMatchProgressState, renderMatchProgressBar } from '../src/hud/matchProgressBar.js';
import { renderPopovers } from '../src/hud/popovers.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { renderConfigView } from '../src/modes/configView.js';
import { evaluateMatchAutomations } from '../src/services/matchAutomations.js';
import { computeNormativeComplianceRate, computeTacticalMetrics } from '../src/services/tacticalMetrics.js';
import { evaluateMatchWarnings, generateLineup, isPlayerSelectable, suggestFinalPeriodBalanceSubs } from '../src/engines/lineupEngine.js';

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

function makeFakeEl(tokenId, team, extraClasses = []) {
  const classes = new Set(['pitch-token', team === 'home' ? 'token-home' : team === 'away' ? 'token-away' : `token-${team}`, ...extraClasses]);
  return {
    dataset: { tokenId, team },
    classList: {
      contains: (c) => classes.has(c),
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
    },
  };
}

test('v2.11 gestos: toque simple y arrastre NO abren menú; solo doble pulso <=300ms y <8px en local y rival', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  const board = store.getActiveBoard();
  const homeTok = board.homeTokens[1];
  const awayTok = board.awayTokens[1];
  const homeEl = makeFakeEl(homeTok.id, 'home');
  const awayEl = makeFakeEl(awayTok.id, 'away');

  let clockMs = 1000;
  const opened = [];
  let dragStarts = 0;
  let dragMoves = 0;
  let dragEnds = 0;

  const ctrl = createTokenGestureController({
    now: () => clockMs,
    onDragStart: () => { dragStarts += 1; },
    onDragMove: () => { dragMoves += 1; },
    onDragEnd: () => { dragEnds += 1; },
    onDoubleTap: (ev) => {
      opened.push(ev);
      store.selectToken(ev.tokenId, ev.team);
    },
  });

  const homeHit = resolveTokenHit(homeEl, board);
  const awayHit = resolveTokenHit(awayEl, board);
  assert.equal(homeHit?.team, 'home');
  assert.equal(awayHit?.team, 'away');

  // 1) Toque simple en local -> NO abre popover
  ctrl.handlePointerDown({ pointerId: 1, clientX: 100, clientY: 100, hit: homeHit, el: homeEl });
  const r1 = ctrl.handlePointerUp({ pointerId: 1, clientX: 102, clientY: 101 });
  assert.equal(r1.action, 'single_tap');
  assert.equal(opened.length, 0);
  assert.equal(store.state.ui.selectedTokenId, null);

  // 2) Segundo toque dentro de 300ms y < 8px -> SÍ abre popover local
  clockMs += DOUBLE_TAP_WINDOW_MS - 40;
  ctrl.handlePointerDown({ pointerId: 2, clientX: 103, clientY: 102, hit: homeHit, el: homeEl });
  const r2 = ctrl.handlePointerUp({ pointerId: 2, clientX: 104, clientY: 102 });
  assert.equal(r2.action, 'double_tap');
  assert.equal(opened.length, 1);
  assert.deepEqual(opened[0], { tokenId: homeTok.id, team: 'home' });
  assert.equal(store.state.ui.selectedTokenId, homeTok.id);
  assert.equal(store.state.ui.selectedTokenTeam, 'home');

  // 3) Toques separados > 300ms en rival -> NO abre popover
  clockMs += 500;
  ctrl.handlePointerDown({ pointerId: 3, clientX: 200, clientY: 200, hit: awayHit, el: awayEl });
  ctrl.handlePointerUp({ pointerId: 3, clientX: 200, clientY: 200 });
  clockMs += DOUBLE_TAP_WINDOW_MS + 20;
  ctrl.handlePointerDown({ pointerId: 4, clientX: 200, clientY: 200, hit: awayHit, el: awayEl });
  const rLate = ctrl.handlePointerUp({ pointerId: 4, clientX: 200, clientY: 200 });
  assert.equal(rLate.action, 'single_tap');
  assert.equal(opened.length, 1);

  // 4) Segundo toque en rival desplazado >= 8px -> NO abre popover
  clockMs += 100;
  ctrl.handlePointerDown({ pointerId: 5, clientX: 200 + DRAG_THRESHOLD_PX, clientY: 200, hit: awayHit, el: awayEl });
  const rFar = ctrl.handlePointerUp({ pointerId: 5, clientX: 200 + DRAG_THRESHOLD_PX, clientY: 200 });
  assert.equal(rFar.action, 'single_tap');
  assert.equal(opened.length, 1);

  // 5) Doble toque válido en rival -> SÍ abre popover rival
  clockMs += 120;
  ctrl.handlePointerDown({ pointerId: 6, clientX: 200 + DRAG_THRESHOLD_PX + 2, clientY: 201, hit: awayHit, el: awayEl });
  const rAwayOk = ctrl.handlePointerUp({ pointerId: 6, clientX: 200 + DRAG_THRESHOLD_PX + 3, clientY: 201 });
  assert.equal(rAwayOk.action, 'double_tap');
  assert.equal(opened.length, 2);
  assert.deepEqual(opened[1], { tokenId: awayTok.id, team: 'away' });

  // 6) Arrastre (>= 8px) cancela doble pulso y NO abre menú
  clockMs += 500;
  ctrl.handlePointerDown({ pointerId: 7, clientX: 50, clientY: 50, hit: homeHit, el: homeEl });
  ctrl.handlePointerUp({ pointerId: 7, clientX: 50, clientY: 50 }); // tap 1
  clockMs += 100;
  ctrl.handlePointerDown({ pointerId: 8, clientX: 50, clientY: 50, hit: homeHit, el: homeEl });
  const rMove = ctrl.handlePointerMove({ pointerId: 8, clientX: 62, clientY: 50 }); // 12px drag!
  assert.equal(rMove.action, 'drag_move');
  const rUp = ctrl.handlePointerUp({ pointerId: 8, clientX: 62, clientY: 50 });
  assert.equal(rUp.action, 'drag_end');
  assert.equal(dragStarts, 1);
  assert.equal(dragMoves, 1);
  assert.equal(dragEnds, 1);
  assert.equal(opened.length, 2, 'Arrastrar nunca debe abrir el menú contextual');

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.11 aislamiento estricto local vs rival: sin TITULAR? atascado ni cruce de insignias AZ', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  const board = store.getActiveBoard();
  const homeTok = board.homeTokens[1];
  const awayTok = board.awayTokens[1];

  // Cross-team tampered DOM must be rejected by resolveTokenHit
  const spoofedAway = {
    dataset: { tokenId: homeTok.id, team: 'away' },
    classList: { contains: (c) => c === 'token-away' },
  };
  assert.equal(resolveTokenHit(spoofedAway, board), null);
  const spoofedClass = {
    dataset: { tokenId: awayTok.id, team: 'home' },
    classList: { contains: (c) => c === 'token-away' },
  };
  assert.equal(resolveTokenHit(spoofedClass, board), null);

  // Cross-team rapid taps (home then rival within 80ms) must NOT trigger double-tap
  let clockMs = 1000;
  let dblCount = 0;
  let swapCancelled = 0;
  let benchSwapId = store.state.match.players[8].id;

  const ctrl = createTokenGestureController({
    now: () => clockMs,
    getBenchSwapPlayerId: () => benchSwapId,
    onBenchSwapCancel: () => {
      benchSwapId = null;
      swapCancelled += 1;
    },
    onDoubleTap: () => { dblCount += 1; },
  });

  const homeHit = resolveTokenHit(makeFakeEl(homeTok.id, 'home'), board);
  const awayHit = resolveTokenHit(makeFakeEl(awayTok.id, 'away'), board);

  // Tapping rival while TITULAR? is active cancels benchSwap cleanly and suppresses tap
  ctrl.handlePointerDown({ pointerId: 1, clientX: 80, clientY: 80, hit: awayHit });
  const cancelUp = ctrl.handlePointerUp({ pointerId: 1, clientX: 80, clientY: 80 });
  assert.equal(swapCancelled, 1);
  assert.equal(benchSwapId, null);
  assert.equal(cancelUp.action, 'tap_suppressed');
  assert.equal(dblCount, 0);

  // Rapid tap home -> rival does not cross-trigger double tap
  clockMs += 50;
  ctrl.handlePointerDown({ pointerId: 2, clientX: 100, clientY: 100, hit: homeHit });
  ctrl.handlePointerUp({ pointerId: 2, clientX: 100, clientY: 100 });
  clockMs += 60;
  ctrl.handlePointerDown({ pointerId: 3, clientX: 100, clientY: 100, hit: awayHit });
  ctrl.handlePointerUp({ pointerId: 3, clientX: 100, clientY: 100 });
  assert.equal(dblCount, 0);

  // Popover strict isolation: away token NEVER shows AZUL / home status chips
  const popContainer = { innerHTML: '' };
  const fakeMetrics = { width: 400, height: 700, pitchToScreen: () => ({ x: 200, y: 250 }) };
  store.selectToken(awayTok.id, 'away');
  renderPopovers(popContainer, store, fakeMetrics);
  assert.match(popContainer.innerHTML, /ctx-pop-away/);
  assert.doesNotMatch(popContainer.innerHTML, /ctx-pop-home|AZUL|player:status/);

  // Home token shows home status popover, never rival Peligro
  store.selectToken(homeTok.id, 'home');
  renderPopovers(popContainer, store, fakeMetrics);
  assert.match(popContainer.innerHTML, /ctx-pop-home/);
  assert.match(popContainer.innerHTML, /AZUL/);
  assert.doesNotMatch(popContainer.innerHTML, /ctx-pop-away|rival:toggleThreat/);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.11 periodCount real en 1, 2, 3 y 4 partes: reloj, barra segmentada, cierre, lineupEngine y matchAutomations', async () => {
  for (const pc of [1, 2, 3, 4]) {
    const store = new SidelineStore(createMemoryStorage());
    await store.hydrate();
    store.updateMatchFormatOverrides({ periodCount: pc, periodDurationSec: 600, minPeriodsPerPlayer: Math.min(2, pc) });

    assert.equal(store.getPeriodCount(), pc);
    assert.equal(store.getActivePartIds().length, pc);

    // Progress bar renders exact number of segments
    const prog = computeMatchProgressState(store);
    assert.equal(prog.periodCount, pc);
    assert.equal(prog.segments.length, pc);
    const barHtml = renderMatchProgressBar(store);
    assert.match(barHtml, new RegExp(`--mp-cols:${pc}`));
    assert.equal((barHtml.match(/data-mp-period="/g) || []).length, pc);

    // Mode picker drawer renders only 1..pc + P
    const drawerEl = { innerHTML: '' };
    store.state.ui.activeDrawer = 'modePicker';
    renderDrawer(drawerEl, store);
    assert.equal((drawerEl.innerHTML.match(/data-action="mode:badge:[1-4]"/g) || []).length, pc);

    // Auto-lineup generates only active parts without crashing
    store.autoGenerateAllParts();

    // Advance through every period and verify exact final period closure
    for (let p = 1; p <= pc; p++) {
      store.startPeriod(p);
      assert.equal(store.state.match.clock.period, p);

      // Check automation on period end
      const autosEnd = evaluateMatchAutomations({
        match: store.state.match,
        mode: `part${p}`,
        liveElapsedSec: 605,
      });
      const endAuto = autosEnd.find((a) => a.trigger === 'period_end');
      assert.ok(endAuto, `Debe disparar period_end en P${p}/${pc}`);
      if (p === pc) {
        assert.match(endAuto.headline, /Final de partido/);
        assert.equal(endAuto.actionLabel, 'Cerrar partido');
      } else {
        assert.match(endAuto.headline, new RegExp(`Fin Parte ${p}`));
      }

      // Check clockSlice checkPeriodEndAnnouncement
      store.state.match.clock.elapsedSec = 605;
      const clockEnd = store.checkPeriodEndAnnouncement();
      assert.ok(clockEnd);
      assert.equal(clockEnd.isFinal, p === pc);

      // End period explicitly
      const res = store.endPeriod();
      assert.equal(res.isFinal, p === pc);
      assert.equal(res.periodCount, pc);
      if (p < pc) {
        assert.equal(res.nextPeriod, p + 1);
        assert.equal(store.state.mode, `part${p + 1}`);
      } else {
        assert.equal(store.state.match.status, 'FIN');
      }
    }

    if (store.persistTimer) clearTimeout(store.persistTimer);
  }
});

test('v2.11 formatos editables (Liga F7, Torneo, Amistoso, Test), NCR no penalizado en Amistoso y overrides sin romper estado', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  // Record existing match activity before switching formats
  store.setModeByBadge('1');
  store.addGoal({ partId: 'part1', team: 'home', minute: 4 });
  store.addVector({ type: 'line', start: { x: 0.2, y: 0.2 }, end: { x: 0.6, y: 0.5 } });
  const initialPlayerCount = store.state.match.players.length;

  // 1) Liga F7
  const liga = store.applyMatchFormatPreset('liga_f7');
  assert.equal(liga.periodCount, 4);
  assert.equal(liga.minPeriodsPerPlayer, 2);
  assert.equal(liga.blueCardLocksRest, true);
  assert.equal(liga.changesMode, 'normativa');
  assert.equal(liga.strictNormative, true);
  assert.equal(liga.testMode, false);
  assert.equal(store.isCurrentSubWindowLive(store.state.match.parts.part1), false);
  assert.equal(store.isCurrentSubWindowLive(store.state.match.parts.part4), true);

  // 2) Torneo (1-2 partes, min 0/1/2, cambios libres)
  const torneo = store.applyMatchFormatPreset('torneo');
  assert.equal(torneo.periodCount, 2);
  assert.equal(torneo.minPeriodsPerPlayer, 1);
  assert.equal(torneo.changesMode, 'libres');
  assert.equal(store.isCurrentSubWindowLive(store.state.match.parts.part1), true);
  assert.equal(store.isCurrentSubWindowLive(store.state.match.parts.part2), true);

  // Override Torneo to 1 part & min 0 without losing goal, vectors, or players
  store.updateMatchFormatOverrides({ periodCount: 1, minPeriodsPerPlayer: 0 });
  assert.equal(store.getPeriodCount(), 1);
  assert.equal(store.state.match.competitionRules.minPeriodsPerPlayer, 0);
  assert.equal(store.getScore().team, 1, 'Sobrescribir formato no debe romper goles existentes');
  assert.equal(store.state.match.parts.part1.vectors.length, 1, 'Sobrescribir formato no debe romper trazos existentes');
  assert.equal(store.state.match.players.length, initialPlayerCount);

  // 3) Amistoso (strictNormative = false -> NCR nunca penalizado, sin avisos bajo mínimo)
  const amistoso = store.applyMatchFormatPreset('amistoso');
  assert.equal(amistoso.strictNormative, false);
  assert.equal(amistoso.blueCardLocksRest, false);
  // Even if we give minPeriodsPerPlayer=2 and leave bench players at 0 parts, NCR stays 100 and warnings stay empty!
  store.updateMatchFormatOverrides({ periodCount: 2, minPeriodsPerPlayer: 2, strictNormative: false });
  store.state.match.clock.period = 2;
  const normRes = computeNormativeComplianceRate(store.state.match);
  assert.equal(normRes.NCR, 100);
  assert.equal(normRes.atRiskCount, 0);
  assert.equal(normRes.strictNormative, false);
  const metrics = computeTacticalMetrics([], store.state.match);
  assert.equal(metrics.NCR, 100);
  const warns = evaluateMatchWarnings({
    parts: store.state.match.parts,
    players: store.state.match.players,
    rules: store.state.match.competitionRules,
  });
  assert.equal(warns.some((w) => w.includes('bajo mínimo')), false);

  // Blue card with blueCardLocksRest = false keeps player selectable
  const testPlayer = { id: 'p_x', name: 'X', available: true, status: 'blue_card' };
  assert.equal(isPlayerSelectable(testPlayer, store.state.match.competitionRules), true);
  store.updateMatchFormatOverrides({ blueCardLocksRest: true });
  assert.equal(isPlayerSelectable(testPlayer, store.state.match.competitionRules), false);

  // 4) Test preset (testMode = true, duración libre en segundos, ventana changesMode)
  const testFmt = store.applyMatchFormatPreset('test');
  assert.equal(testFmt.testMode, true);
  store.updateMatchFormatOverrides({ periodCount: 3, periodDurationSec: 75, changesMode: 'ventana' });
  assert.equal(store.getPeriodCount(), 3);
  assert.equal(store.getPeriodDurationSec(), 75);
  assert.equal(store.state.match.changesMode, 'ventana');
  assert.equal(store.isCurrentSubWindowLive(store.state.match.parts.part3), false);

  // Balance subs work in final period of a 3-part match
  const players = store.state.match.players;
  const gk = players.find((p) => p.primaryPos === 'P');
  const outfield = players.filter((p) => p.id !== gk.id);
  ['part1', 'part2', 'part3'].forEach((pid) => {
    store.state.match.parts[pid].homeTokens.forEach((tok, idx) => {
      tok.playerId = tok.slot === 'P' ? gk.id : outfield[idx % 6].id;
    });
  });
  const bal3 = suggestFinalPeriodBalanceSubs({
    part: store.state.match.parts.part3,
    allParts: store.state.match.parts,
    players,
    matrix: store.state.match.matrix,
    rules: store.state.match.competitionRules,
    maxSubs: 2,
  });
  assert.ok(bal3.pairs.length >= 1, 'Debe sugerir relevos equilibrados en la última parte (P3 de 3)');

  const autosP3 = evaluateMatchAutomations({
    match: store.state.match,
    mode: 'part3',
    liveElapsedSec: 45,
  });
  assert.ok(autosP3.some((a) => a.trigger === 'p4_sub_window' && a.partId === 'part3'));

  // Settings UI renders Formato de partido presets and overrides
  store.setMode('config');
  store.setConfigTab('data');
  const cfgEl = { hidden: true, innerHTML: '' };
  renderConfigView(cfgEl, store);
  assert.match(cfgEl.innerHTML, /Formato de partido/);
  assert.match(cfgEl.innerHTML, /data-action="format:preset:liga_f7"/);
  assert.match(cfgEl.innerHTML, /data-action="format:preset:torneo"/);
  assert.match(cfgEl.innerHTML, /data-action="format:preset:amistoso"/);
  assert.match(cfgEl.innerHTML, /data-action="format:preset:test"/);
  assert.match(cfgEl.innerHTML, /data-action="format:periods:1"/);
  assert.match(cfgEl.innerHTML, /data-action="format:periods:3"/);
  assert.match(cfgEl.innerHTML, /data-action="format:changes:ventana"/);
  assert.match(cfgEl.innerHTML, /data-format-duration-sec/);
  assert.match(cfgEl.innerHTML, /data-format-blue-locks/);
  assert.match(cfgEl.innerHTML, /data-format-strict-normative/);
  assert.match(cfgEl.innerHTML, /data-format-test-mode/);

  // Service Worker includes tokenGestures.js and updated cache version
  const swText = fs.readFileSync(path.resolve(__dirname, '../public/sw.js'), 'utf8');
  assert.match(swText, /tokenGestures\.js/);
  assert.match(swText, /(?:v2\.(1[1-9]|[2-9]\d)|v[3-9]\.\d+)/);

  // generateLineup respects 2-part match
  const gen = generateLineup({
    players,
    matrix: store.state.match.matrix,
    formation: '3-3',
    periodIndex: 1,
    rules: { periodCount: 2, minPeriodsPerPlayer: 1, blueCardLocksRest: true, strictNormative: true },
    history: { playedCounts: {} },
  });
  assert.equal(Object.values(gen.starters).filter(Boolean).length, 7);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});
