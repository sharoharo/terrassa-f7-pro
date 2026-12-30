import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import { APP_VERSION } from '../src/data/defaults.js';
import {
  buildPlayStepNarration,
  createSeedPlaybook,
  filterPlaybookItems,
  getStepSpotlightPlayerIds,
} from '../src/engines/playbookEngine.js';
import {
  buildHalfTimeBriefing,
  previewLiveSubstitutionImpact,
} from '../src/services/matchAutomations.js';
import { VoiceCoach } from '../src/services/voiceCoach.js';
import { SidelineStore } from '../src/state/store.js';
import { renderBreakBanner } from '../src/hud/breakBanner.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { renderPlayEditorBar } from '../src/hud/playEditorBar.js';
import { renderBottomDocks } from '../src/hud/bottomDocks.js';
import { renderPopovers } from '../src/hud/popovers.js';
import { renderTokensLayer } from '../src/layers/tokensLayer.js';
import { createPitchMetrics } from '../src/pitch/renderer.js';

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

function fakeContainer() {
  return { hidden: false, className: '', innerHTML: '', dataset: {}, style: { setProperty() {} } };
}

function createMockTokensContainer() {
  const nodes = [];
  return {
    nodes,
    get children() { return nodes; },
    style: { setProperty() {} },
    classList: { toggle() {} },
    querySelector(sel) {
      const m = sel.match(/data-token-id="([^"]+)"/);
      if (!m) return null;
      return nodes.find((n) => n.dataset.tokenId === m[1]) || null;
    },
    querySelectorAll(sel) {
      if (sel && sel.includes('token-name')) return [];
      return [...nodes];
    },
    appendChild(el) {
      const idx = nodes.indexOf(el);
      if (idx >= 0) nodes.splice(idx, 1);
      nodes.push(el);
      return el;
    },
  };
}

test('v2.20 Feature 1: Charla guiada sincronizada (narración por paso con espejo ⇄, spotlight y controles UI)', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  // Cargar jugada de 3 pasos con referencias izquierda/derecha
  store.applyPlayToActiveBoard('play_ata_cen_03', 0);
  const play = store.state.playbook.find((p) => p.id === 'play_ata_cen_03');
  const board = store.getActiveBoard();
  const assignments = store.state.ui.activePlayAssignments;

  const spot0 = getStepSpotlightPlayerIds(play, 0, assignments, board.homeTokens, { mirrored: false });
  assert.ok(spot0.length >= 1 && spot0.length <= 2, 'debe identificar 1–2 protagonistas en el paso 0');

  const step0Text = buildPlayStepNarration(play, 0, {
    assignments,
    mirrored: false,
    spotlightPlayerIds: spot0,
  });
  const step2Text = buildPlayStepNarration(play, 2, {
    assignments,
    mirrored: false,
    spotlightPlayerIds: spot0,
  });
  assert.ok(step0Text.includes('Paso 1 de 3'));
  assert.ok(step2Text.includes('Paso 3 de 3'));
  assert.ok(step2Text.includes('Clave final'));

  // Con espejo activo invierte izquierda/derecha en la narración paso a paso
  const banPlay = store.state.playbook.find((p) => p.code === 'SAL-BAN-05-DEF');
  const normalStep = buildPlayStepNarration(banPlay, 0, { assignments, mirrored: false });
  const mirrorStep = buildPlayStepNarration(banPlay, 0, { assignments, mirrored: true });
  assert.notEqual(normalStep, mirrorStep);

  // Activar estado de charla guiada y comprobar halo `.is-guided-spotlight` en tokensLayer + botón en playEditorBar y Explain Mode
  store.setGuidedBriefingState({ active: true, spotlightPlayerIds: spot0 });

  const prevDoc = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      dataset: {},
      className: '',
      innerHTML: '',
      classList: { add() {}, remove() {}, toggle() {} },
      style: { setProperty() {} },
      remove() {},
    }),
  };
  try {
    const tokContainer = createMockTokensContainer();
    const metrics = createPitchMetrics(390, 620);
    renderTokensLayer(tokContainer, store.state, board, metrics);
    const highlighted = tokContainer.nodes.filter((n) => n.className.includes('is-guided-spotlight'));
    assert.ok(highlighted.length >= 1, 'debe iluminar con halo al protagonista del paso');
  } finally {
    globalThis.document = prevDoc;
  }

  const barEl = fakeContainer();
  renderPlayEditorBar(barEl, store);
  assert.ok(barEl.innerHTML.includes('data-action="play:toggleGuided"'));
  assert.ok(barEl.className.includes('is-guided-live'));

  store.toggleExplainMode(true);
  const dockEl = fakeContainer();
  renderBottomDocks(dockEl, store);
  assert.ok(dockEl.innerHTML.includes('data-action="play:toggleGuided"'));

  // VoiceCoach.say soporta callback onDone en modo sin speechSynthesis
  let doneCalled = false;
  const coach = new VoiceCoach({});
  coach.supported = false;
  coach.say('Paso 1 de prueba', {
    priority: 'query',
    force: true,
    onDone: () => { doneCalled = true; },
  });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(doneCalled, true);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.20 Feature 2: Tarjeta Charla de Descanso (60 s) muestra Entran/Salen, normativa, consigna, jugada y guion hablado', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.autoGenerateAllParts();

  // Marcar rival rápido para que haya consigna táctica o jugada recomendada
  store.state.match.rival.formation = '2-2-2';
  store.state.match.rival.style.block = 'high';
  const away0 = store.state.match.parts.part2.awayTokens[1];
  if (away0) {
    store.state.match.rival.threats = [{ pieceId: away0.id, zone: 'Banda', tags: ['Velocidad'] }];
  }

  store.openBreakTimer({ fromPeriod: 1, nextPeriod: 2, durationSec: 120, autoStart: true });
  const briefing = store.getHalfTimeBriefing(1, 2);
  assert.ok(briefing);
  assert.equal(briefing.fromPeriod, 1);
  assert.equal(briefing.nextPeriod, 2);
  assert.ok(briefing.entering.length >= 1, 'debe listar jugadores que entran en P2');
  assert.ok(briefing.leaving.length >= 1, 'debe listar jugadores que salen tras P1');
  assert.ok(briefing.recommendedPlay && briefing.recommendedPlay.code, 'debe recomendar una jugada para el rival');
  assert.ok(briefing.spokenScript.includes('Descanso antes de la parte 2'));
  assert.ok(!/\b(ABP|T-DF|T-OF|DD|DI|ED|EI)\b/.test(briefing.spokenScript), 'guion de descanso sin abreviaturas');

  const bannerEl = fakeContainer();
  renderBreakBanner(bannerEl, store);
  assert.equal(bannerEl.hidden, false);
  assert.ok(bannerEl.innerHTML.includes('CHARLA 60 s'));
  assert.ok(bannerEl.innerHTML.includes('data-action="break:speakBriefing"'));
  assert.ok(bannerEl.innerHTML.includes(`data-action="break:loadPlay:${briefing.recommendedPlay.id}"`));
  assert.ok(bannerEl.innerHTML.includes('data-action="break:toggleBriefing"'));

  // Toggle colapsa la tarjeta de 60 s limpiamente
  store.toggleBreakBriefingCard(false);
  renderBreakBanner(bannerEl, store);
  assert.ok(!bannerEl.innerHTML.includes('break-briefing-card'));

  // También funciona el helper puro buildHalfTimeBriefing directamente
  const direct = buildHalfTimeBriefing({ match: store.state.match, playbook: createSeedPlaybook(), fromPeriod: 1, nextPeriod: 2 });
  assert.equal(direct.nextPeriod, 2);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.20 Feature 3: Buscador instantáneo sin tildes, filtro ★ Favoritas y Plan de partido en Playbook (26 jugadas)', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  // Buscador sin tildes encuentra jugadas por palabra clave ("corner", "azul", "raso")
  const byAzul = filterPlaybookItems(store.state.playbook, { search: 'azul' });
  assert.ok(byAzul.some((p) => p.code === 'TDF-INF-02-AZUL'));

  const byCornerNoAccent = filterPlaybookItems(store.state.playbook, { search: 'corner raso' });
  assert.ok(byCornerNoAccent.some((p) => p.code === 'ABP-COR-03-RAS'));

  // Plan de partido: fijar 2 jugadas las coloca arriba del todo en ALL y las muestra en filtro PLAN
  assert.equal(store.toggleMatchPlanPlay('play_abp_fal_03'), true);
  assert.equal(store.toggleMatchPlanPlay('play_tdf_inf_02'), true);
  const allPinnedFirst = filterPlaybookItems(store.state.playbook, {
    filter: 'ALL',
    matchPlanIds: store.state.match.matchPlanPlayIds,
  });
  assert.equal(allPinnedFirst[0].id, 'play_tdf_inf_02');
  assert.equal(allPinnedFirst[1].id, 'play_abp_fal_03');

  const onlyPlan = filterPlaybookItems(store.state.playbook, {
    filter: 'PLAN',
    matchPlanIds: store.state.match.matchPlanPlayIds,
  });
  assert.equal(onlyPlan.length, 2);

  // Filtro Favoritas (★)
  store.togglePlayFavorite('play_ata_cen_03');
  const onlyFav = filterPlaybookItems(store.state.playbook, { filter: 'FAV' });
  assert.ok(onlyFav.some((p) => p.id === 'play_ata_cen_03'));

  // Renderizado del Playbook Drawer incluye input de búsqueda, chips Plan/Fav y botón de Plan
  store.setDrawer('playbook');
  store.setPlaybookSearch('raso');
  const drawerEl = fakeContainer();
  renderDrawer(drawerEl, store);
  assert.ok(drawerEl.innerHTML.includes('data-playbook-search="true"'));
  assert.ok(drawerEl.innerHTML.includes('data-action="play:clearSearch"'));
  assert.ok(drawerEl.innerHTML.includes('data-action="play:filter:PLAN"'));
  assert.ok(drawerEl.innerHTML.includes('data-action="play:filter:FAV"'));
  assert.ok(drawerEl.innerHTML.includes('ABP-COR-03-RAS'));
  assert.ok(drawerEl.innerHTML.includes('data-action="play:plan:'));

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.20 Feature 4: Previsualización inteligente de cambio evalúa matchupScore, mínimo de partes y lanzador ABP', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.setMode('part3');

  const part3 = store.state.match.parts.part3;
  // Asegurar que un titular especialista ABP con bajo ritmo sale y entra un suplente muy rápido sin ABP
  const targetTok = part3.homeTokens.find((t) => t.slot === 'DD' || t.slot === 'ED') || part3.homeTokens[1];
  const outPlayer = store.getPlayerById(targetTok.playerId);
  outPlayer.skills.ritmo = 2;
  outPlayer.skills.balonParado = 5;

  // Bajar ABP de los demás titulares en campo para provocar aviso de lanzador ABP
  part3.homeTokens.forEach((t) => {
    if (t.playerId && t.playerId !== outPlayer.id) {
      const p = store.getPlayerById(t.playerId);
      if (p) p.skills.balonParado = 2;
    }
  });

  const onPitch = new Set(part3.homeTokens.map((t) => t.playerId));
  const subPlayer = store.state.match.players.find((p) => !onPitch.has(p.id) && !p.isGK);
  subPlayer.skills.ritmo = 5;
  subPlayer.skills.defensa = 4;
  subPlayer.skills.balonParado = 2;

  // Colocar rival rápido en la misma banda para disparar mejora de matchupScore
  const rivalTok = part3.awayTokens[1];
  if (rivalTok) {
    rivalTok.x = targetTok.x;
    rivalTok.y = targetTok.y;
    store.state.match.rival.threats = [{ pieceId: rivalTok.id, zone: 'Banda', tags: ['Velocidad'] }];
  }

  const impact = previewLiveSubstitutionImpact({
    match: store.state.match,
    mode: 'part3',
    outTokenId: targetTok.id,
    inPlayerId: subPlayer.id,
  });

  assert.ok(impact, 'debe devolver informe de impacto previo');
  assert.ok(impact.abpImpact.lostSpecialist, 'debe avisar si sale el único especialista ABP');
  assert.ok(impact.chips.some((c) => c.text.includes('ABP')), 'debe incluir chip de aviso ABP');
  assert.ok(impact.chips.some((c) => c.text.includes('Mínimo partes') || c.text.includes('Normativa')), 'debe incluir chip de normativa');
  assert.ok(impact.deltaScore >= 0, 'meter jugador ritmo 5 frente a rival rápido no debe empeorar matchupScore');

  // Render popover flotante de previsualización durante hover de arrastre desde banquillo
  const metrics = createPitchMetrics(390, 620);
  const popEl = fakeContainer();
  store.setSubHoverPreview(targetTok.id, subPlayer.id);
  renderPopovers(popEl, store, metrics);
  assert.ok(popEl.innerHTML.includes('ctx-pop-sub-preview'));
  assert.ok(popEl.innerHTML.includes('sub-impact-chip'));
  assert.ok(popEl.innerHTML.includes(subPlayer.name));

  // Render popover normal de doble pulso en titular también incluye fila `.ctx-impact-row` del relevo recomendado
  store.setSubHoverPreview(null, null);
  store.selectToken(targetTok.id, 'home');
  renderPopovers(popEl, store, metrics);
  assert.ok(popEl.innerHTML.includes('ctx-impact-row'));

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.20: versión APP_VERSION v2.20+ y caché sw.js actualizados', () => {
  assert.match(APP_VERSION, /^(?:v2\.(2\d|[3-9]\d)|v[3-9]\.\d+)$/);
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(2\d|[3-9]\d)|v[3-9]\.\d+)-/);
});
