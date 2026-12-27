/**
 * Terrassa F7 Pro (Sideline Tablet v2.2) — Bootstrap principal PWA.
 * - Layout CSS Grid con rails externos (los botones nunca pisan líneas ni fichas)
 * - Orientación vertical permanente (100dvh sin scroll)
 * - Notas de parte giradas 180° para lectura frontal del entrenador desde arriba
 * - Bloqueo de pantalla anti-arrastre + toggle de visibilidad equipo/rival
 * - Cronómetro robusto basado en marcas reales (elapsedSec + Date.now() - lastTickAt)
 * - Asistente y comandos de voz offline es-ES (voiceCoach + voiceCommands)
 */

import { StorageAdapter } from './services/storageAdapter.js';
import { VoiceCoach, evaluateVoiceAlerts, handleMatchAutomationEvent } from './services/voiceCoach.js';
import { MatchAutomations } from './services/matchAutomations.js';
import { VoiceCommands } from './services/voiceCommands.js';
import { SidelineStore, PART_IDS, formatDurationShort } from './state/store.js';
import { createPitchMetrics, renderPitchSVG } from './pitch/renderer.js';
import { renderPitchOverlays } from './overlays/pitchOverlay.js';
import { renderVectorLayer, isDrawTool, getDefaultControl } from './drawings/vectorLayer.js';
import { renderTokensLayer } from './layers/tokensLayer.js';
import { renderPopovers } from './hud/popovers.js';
import { renderTopBar, updateClockOnly } from './hud/topBar.js';
import { renderLeftRail, renderRightRail } from './hud/sideRails.js';
import { renderBottomDocks } from './hud/bottomDocks.js';
import { renderDrawer } from './hud/drawers.js';
import { renderPartNotes } from './modes/partNotes.js';
import { renderConfigView } from './modes/configView.js';
import { exportBoardToPNG } from './utils/exportPng.js';

const storage = new StorageAdapter();
const store = new SidelineStore(storage);

const dom = {
  app: document.getElementById('app'),
  stage: document.getElementById('pitch-stage'),
  pitch: document.getElementById('pitch-layer'),
  overlay: document.getElementById('overlay-layer'),
  vector: document.getElementById('vector-layer'),
  tokens: document.getElementById('tokens-layer'),
  popover: document.getElementById('popover-layer'),
  hudTop: document.getElementById('hud-top'),
  railLeft: document.getElementById('rail-left'),
  railRight: document.getElementById('rail-right'),
  hudBottom: document.getElementById('hud-bottom'),
  notes: document.getElementById('part-notes-layer'),
  drawer: document.getElementById('drawer-layer'),
  config: document.getElementById('config-layer'),
  toast: document.getElementById('toast-layer'),
};

let metrics = createPitchMetrics(dom.stage.clientWidth || window.innerWidth, dom.stage.clientHeight || window.innerHeight, { explainMode: false });
let dragToken = null;
let dragVector = null;
let drawPreview = null;

function toast(msg, { undoAction = null } = {}) {
  const el = document.createElement('div');
  el.className = `toast-item ${undoAction ? 'has-undo' : ''}`;
  const span = document.createElement('span');
  span.textContent = msg;
  el.appendChild(span);

  if (undoAction) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-undo-btn';
    btn.textContent = 'Deshacer';
    btn.addEventListener('click', () => {
      undoAction();
      el.remove();
    });
    el.appendChild(btn);
  }

  dom.toast.appendChild(el);
  el.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-6px)' }], {
    duration: 280,
    delay: undoAction ? 5200 : 2300,
    fill: 'forwards',
  }).onfinish = () => el.remove();
}

// ---- Offline Voice Coach & Push-to-Talk Commands ----
let voiceCommands = null;
const voiceCoach = new VoiceCoach({
  getSettings: () => ({
    mode: store.state.voice.mode,
    muteInExplain: store.state.voice.muteInExplain,
    explainMode: store.state.ui.explainMode,
  }),
  onSpeakStart: () => voiceCommands?.pauseForSpeech(),
  onSpeakEnd: () => voiceCommands?.resumeAfterSpeech(),
});

voiceCommands = new VoiceCommands({
  store,
  coach: voiceCoach,
  onToast: (msg) => toast(msg),
  onCriticalAction: (payload) => {
    toast(payload.label, {
      undoAction: () => {
        if (payload.kind === 'goal' && payload.partId && payload.goalId) {
          store.removeGoal(payload.partId, payload.goalId);
          toast('Gol deshecho');
        } else if (payload.kind === 'status' && payload.playerId) {
          store.setPlayerStatus(payload.playerId, payload.prevStatus || 'available');
          store.dismissBlueCardPrompt();
          toast('Estado revertido');
        } else if (payload.kind === 'undoBoard') {
          store.undo();
          toast('Cambio revertido');
        }
      },
    });
  },
});

const matchAutomations = new MatchAutomations({ store });
matchAutomations.on('*', (event) => {
  handleMatchAutomationEvent(event, voiceCoach);
  if (event.type === 'PERIOD_ENDED' && store.state.ui.explainMode) {
    toast(event.message);
  }
});

// Hooks de prueba / diagnóstico desde consola sin requerir micrófono físico
window.__terrassaVoice = (text) => voiceCommands.executeTranscript(text);
window.__terrassaAutomations = matchAutomations;

function isTouchLocked() {
  return Boolean(store.state.ui.screenLocked || (store.state.ui.explainMode && store.state.ui.explainLocked));
}

function render(reason = 'update') {
  const explainMode = Boolean(store.state.ui.explainMode);
  const explainLocked = Boolean(store.state.ui.explainLocked);
  const screenLocked = Boolean(store.state.ui.screenLocked);

  dom.app.dataset.mode = store.state.mode;
  dom.app.dataset.orientation = 'portrait';
  dom.app.dataset.explain = String(explainMode);
  dom.app.dataset.locked = String(screenLocked);

  const stageW = Math.max(180, dom.stage.clientWidth || window.innerWidth - 96);
  const stageH = Math.max(240, dom.stage.clientHeight || window.innerHeight - 104);

  metrics = createPitchMetrics(stageW, stageH, { explainMode });
  store.state.orientation = 'portrait';

  const board = store.getActiveBoard();

  if (reason === 'timerTick') {
    updateClockOnly(store.getLiveElapsedSec(), store.state.match.clock);
    return;
  }

  if (['init', 'hydrate', 'resize', 'explain', 'reset', 'import'].includes(reason)) {
    renderPitchSVG(dom.pitch, metrics);
  }

  renderPitchOverlays(dom.overlay, store.state, board, metrics);
  renderVectorLayer(dom.vector, board, metrics, store.state.ui.selectedVectorId, drawPreview?.vector || null, store.state.tool.active, {
    explainMode,
    explainLocked,
    screenLocked,
  });
  renderTokensLayer(dom.tokens, store.state, board, metrics, {
    animate: reason === 'formation' || reason === 'playbookApply',
  });
  renderPopovers(dom.popover, store, metrics);

  if (!['tokenMove', 'vectorDrag'].includes(reason)) {
    renderTopBar(dom.hudTop, store);
    renderLeftRail(dom.railLeft, store);
    renderRightRail(dom.railRight, store);
    renderBottomDocks(dom.hudBottom, store);
    renderPartNotes(dom.notes, store);
    renderDrawer(dom.drawer, store);
    renderConfigView(dom.config, store);
  }

  evaluateVoiceAlerts(store, voiceCoach, reason);
}

store.subscribe((_, reason) => render(reason));

// ---- Delegated Click Actions (Single Source of Truth) ----
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const act = el.dataset.action;

  // Navigation / Mode Badge
  if (act.startsWith('mode:badge:')) {
    const b = act.slice(11);
    store.setModeByBadge(b);
    toast(b === 'P' ? 'Modo Pizarra (P)' : `Parte ${b}`);
    return;
  }
  if (act === 'mode:config') { store.setMode('config'); return; }
  if (act === 'config:close') { store.closeConfig(); return; }
  if (act.startsWith('config:tab:')) { store.setConfigTab(act.slice(11)); return; }
  if (act.startsWith('mode:')) { store.state.ui.activeDrawer = null; store.setMode(act.slice(5)); return; }

  // Visibility & Screen Lock
  if (act === 'team:toggleVisible') {
    store.toggleTeamVisible();
    toast(store.state.ui.teamVisible ? 'Equipo visible' : 'Equipo oculto');
    return;
  }
  if (act === 'rival:toggleVisible' || act === 'rival:toggleHide') {
    store.toggleRivalVisible();
    toast(store.state.ui.rivalVisible ? 'Rival visible' : 'Rival oculto');
    return;
  }
  if (act === 'screen:toggleLock') {
    store.toggleScreenLocked();
    toast(store.state.ui.screenLocked ? 'Pantalla bloqueada (anti-arrastre)' : 'Pantalla desbloqueada');
    return;
  }

  // Notes (180° rotated panel)
  if (act === 'notes:toggle') {
    store.toggleNotesOpen();
    return;
  }
  if (act === 'notes:close') {
    store.setNotesOpen(false);
    return;
  }
  if (act.startsWith('notes:toggle:')) {
    store.toggleNotesOpen();
    return;
  }

  // Score quick actions
  if (act === 'score:add:home') { store.adjustScore('home', 1); return; }
  if (act === 'score:sub:home') { store.adjustScore('home', -1); return; }
  if (act === 'score:add:away') { store.adjustScore('away', 1); return; }
  if (act === 'score:sub:away') { store.adjustScore('away', -1); return; }
  if (act === 'score:undoLast') {
    const rem = store.undoLastGoal();
    toast(rem ? 'Último gol anulado' : 'Sin goles para anular');
    return;
  }

  // Modo Explicación
  if (act === 'explain:toggle') {
    store.state.ui.activeDrawer = null;
    store.toggleExplainMode();
    return;
  }
  if (act === 'explain:exit') { store.setExplainMode(false); return; }
  if (act === 'explain:toggleLock') {
    store.toggleExplainLocked();
    toast(store.state.ui.explainLocked ? 'Candado táctil activado' : 'Arrastre desbloqueado');
    return;
  }
  if (act === 'explain:toggleNotes') { store.toggleExplainNotes(); return; }

  // Playbook steps (Anterior / Siguiente)
  if (act === 'step:prev') { store.prevPlayStep(); return; }
  if (act === 'step:next') { store.nextPlayStep(); return; }

  // Voice controls
  if (act === 'voice:cycle') {
    const order = ['off', 'alerts', 'all'];
    const cur = store.state.voice.mode || 'alerts';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    store.setVoiceMode(next);
    toast(`Audio: ${next === 'off' ? 'Off' : next === 'alerts' ? 'Alertas' : 'Todo'}`);
    return;
  }
  if (act.startsWith('voice:mode:')) {
    const next = act.slice(11);
    store.setVoiceMode(next);
    toast(`Audio: ${next === 'off' ? 'Off' : next === 'alerts' ? 'Alertas' : 'Todo'}`);
    return;
  }
  if (act === 'voice:toggleMuteExplain') {
    store.toggleVoiceMuteInExplain();
    return;
  }
  if (act === 'voice:mic') {
    voiceCommands.startPushToTalk();
    return;
  }
  if (act.startsWith('voice:try:')) {
    const phrase = act.slice(10);
    store.setDrawer(null);
    voiceCommands.executeTranscript(phrase);
    return;
  }
  if (act === 'drawer:voiceHelp' && store.state.mode === 'config') {
    store.closeConfig();
    store.setDrawer('voiceHelp');
    return;
  }

  // Timer, Period Automations & History
  if (act === 'config:openClock') {
    store.state.ui.activeDrawer = null;
    store.state.ui.configTab = 'rules';
    store.setMode('config');
    return;
  }
  if (act === 'period:end') {
    const res = store.endPeriod();
    toast(res.isFinal ? 'Partido finalizado' : `Descanso · Preparada Parte ${res.nextPeriod}`);
    return;
  }
  if (act === 'period:dismissAlert') {
    store.dismissPeriodAlert();
    return;
  }
  if (act.startsWith('clock:preset:')) {
    const [, , secStr, testStr] = act.split(':');
    const res = store.setPeriodDuration(Number(secStr), { testMode: testStr === '1' });
    toast(`Duración parte: ${formatDurationShort(res.periodDurationSec)}${res.testMode ? ' (TEST)' : ''}`);
    return;
  }
  if (act === 'timer:toggle') { store.toggleTimer(); return; }
  if (act === 'timer:reset') { store.resetTimer(); toast('Reloj reiniciado'); return; }
  if (act === 'history:undo') { if (!store.undo()) toast('Nada que deshacer'); return; }
  if (act === 'history:redo') { if (!store.redo()) toast('Nada que rehacer'); return; }

  // Overlays & Moments
  if (act === 'overlay:clearFocus') { store.clearFocus(); toast('Fases y capas limpias'); return; }
  if (act.startsWith('overlay:')) { store.toggleOverlay(act.slice(8)); return; }
  if (act.startsWith('moment:')) { store.setMoment(act.slice(7)); return; }

  // Strategy apply
  if (act === 'strategy:apply') {
    const { state } = store;
    import('./engines/strategyEngine.js').then(({ computeStrategyRecommendation }) => {
      const rec = computeStrategyRecommendation({
        scores: store.getTotalScores(),
        mode: state.mode,
        timerSeconds: store.getLiveElapsedSec(),
        rival: state.match.rival,
        objective: state.match.objective,
        activeFormation: store.getActiveBoard().formationId,
        warningsCount: store.getWarnings().length,
      });
      store.applyStrategyPayload(rec.applyPayload);
      store.setDrawer(null);
      toast('Estrategia aplicada a la pizarra');
    });
    return;
  }

  // Formations & Rival
  if (act.startsWith('formation:')) { store.applyFormation(act.slice(10)); toast(`Sistema ${act.slice(10)}`); return; }
  if (act.startsWith('rival:formation:')) { store.setRivalFormation(act.slice(16)); return; }
  if (act === 'rival:flip') { store.flipRivalOrientation(); toast('Orientación rival invertida'); return; }
  if (act.startsWith('rival:style:')) {
    const [, , group, val] = act.split(':');
    store.updateRivalStyle({ [group]: val });
    return;
  }
  if (act.startsWith('rival:toggleThreat:')) { store.toggleRivalThreat(act.slice(19)); return; }
  if (act.startsWith('rival:threatTag:')) {
    const parts = act.split(':');
    store.toggleRivalThreatTag(parts[2], parts.slice(3).join(':'));
    return;
  }

  // Tools
  if (act.startsWith('tool:color:')) { store.setToolColor(act.slice(11)); return; }
  if (act.startsWith('tool:')) {
    if (store.state.ui.screenLocked) {
      toast('Desbloquea la pantalla para dibujar');
      return;
    }
    store.setTool(act.slice(5));
    return;
  }

  // Vectors contextual actions
  if (act === 'vec:clear') { store.clearVectors(); toast('Trazos eliminados'); return; }
  if (act.startsWith('vec:color:')) {
    const [, , id, hex] = act.split(':');
    store.updateVector(id, { color: hex });
    return;
  }
  if (act.startsWith('vec:width:')) {
    const [, , id, w] = act.split(':');
    store.updateVector(id, { width: Number(w) });
    return;
  }
  if (act.startsWith('vec:toggleDash:')) {
    const id = act.slice(15);
    const v = (store.getActiveBoard().vectors || []).find((x) => x.id === id);
    if (v) store.updateVector(id, { dash: !(v.dash || v.type === 'dashed'), type: v.type === 'dashed' ? 'line' : v.type });
    return;
  }
  if (act.startsWith('vec:toggleArrow:')) {
    const id = act.slice(16);
    const v = (store.getActiveBoard().vectors || []).find((x) => x.id === id);
    if (v) store.updateVector(id, { arrowHead: v.arrowHead === false });
    return;
  }
  if (act.startsWith('vec:reverse:')) { store.reverseVector(act.slice(12)); return; }
  if (act.startsWith('vec:duplicate:')) { store.duplicateVector(act.slice(14)); toast('Trazo duplicado'); return; }
  if (act.startsWith('vec:delete:')) { store.deleteVector(act.slice(11)); toast('Trazo eliminado'); return; }

  // Tokens / Popovers / Player Status / Blue Card
  if (act === 'popover:close') { store.clearSelection(); return; }
  if (act.startsWith('token:delete:')) { store.deleteToken(act.slice(13)); toast('Ficha eliminada'); return; }
  if (act.startsWith('bench:select:')) { store.selectBenchPlayer(act.slice(13)); return; }
  if (act.startsWith('subs:apply:')) {
    const n = store.applyPendingSubs(act.slice(11));
    toast(`${n} cambio(s) aplicado(s)`);
    return;
  }
  if (act.startsWith('subs:cancel:')) {
    const [, , partId, subId] = act.split(':');
    store.cancelPendingSub(partId, subId);
    return;
  }
  if (act.startsWith('player:status:')) {
    const [, , pid, st, tokenId] = act.split(':');
    store.setPlayerStatus(pid, st, tokenId);
    if (st !== 'blue_card') toast('Estado actualizado');
    return;
  }
  if (act === 'bluecard:dismiss') { store.dismissBlueCardPrompt(); return; }
  if (act.startsWith('bluecard:replace:')) {
    store.executeBlueCardReplacement(act.slice(17));
    toast('Reemplazo realizado');
    return;
  }
  if (act.startsWith('player:delete:')) { store.deletePlayer(act.slice(14)); return; }

  // Drawers
  if (act === 'drawer:close') { store.setDrawer(null); return; }
  if (act.startsWith('drawer:')) { store.setDrawer(act.slice(7)); return; }

  // Lineup Engine & Competition Rules
  if (act === 'lineup:autoAll') {
    const res = store.autoGenerateAllParts();
    toast(res.warnings.length ? `Generado (${res.warnings.length} avisos)` : 'Partes 1–4 autogeneradas');
    return;
  }
  if (act.startsWith('rules:profile:')) {
    store.selectCompetitionProfile(act.slice(14));
    toast('Perfil de competición aplicado');
    return;
  }

  // Playbook
  if (act.startsWith('play:apply:')) {
    const [, , playId, idx] = act.split(':');
    const res = store.applyPlayToActiveBoard(playId, Number(idx));
    if (res) {
      store.setDrawer(null);
      toast(`${res.play.code} resuelto a los 7`);
    }
    return;
  }
  if (act.startsWith('play:fav:')) { store.togglePlayFavorite(act.slice(9)); return; }
  if (act.startsWith('play:delete:')) { store.deletePlay(act.slice(12)); toast('Jugada eliminada'); return; }

  // Goals remove
  if (act.startsWith('goal:remove:')) {
    const [, , partId, gId] = act.split(':');
    store.removeGoal(partId, gId);
    toast('Gol eliminado');
    return;
  }

  // Export / Import / Reset
  if (act === 'action:exportPng') {
    store.setDrawer(null);
    await exportBoardToPNG(store, metrics);
    toast('PNG exportado');
    return;
  }
  if (act === 'data:exportJson') {
    const json = await store.exportBundleJSON();
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'terrassa-f7-v2-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    toast('Respaldo JSON descargado');
    return;
  }
  if (act === 'data:resetAll') {
    if (window.confirm('¿Restablecer partido y biblioteca local?')) {
      await store.resetAll();
      toast('Datos restablecidos');
    }
  }
});

// ---- Input / Change / Submit Listeners ----
document.addEventListener('input', (e) => {
  const notes = e.target.closest('textarea[data-notes-part]');
  if (notes) {
    store.updatePartNotes(notes.dataset.notesPart, notes.value);
    const cnt = document.getElementById('notes-count');
    if (cnt) cnt.textContent = `${notes.value.length} car.`;
    return;
  }
  if (e.target.dataset.ruleField) {
    const f = e.target.dataset.ruleField;
    store.updateCompetitionRules({ [f]: f === 'minPeriodsPerPlayer' ? Number(e.target.value) || 0 : e.target.value });
    return;
  }
  if (e.target.dataset.weight) {
    store.updateLineupWeights({ [e.target.dataset.weight]: Number(e.target.value) });
    return;
  }
  if (e.target.dataset.matchField) {
    store.updateMatchMeta({ [e.target.dataset.matchField]: e.target.value });
    return;
  }
  if (e.target.dataset.rivalMeta) {
    store.updateRivalMeta({ [e.target.dataset.rivalMeta]: e.target.value });
  }
});

document.addEventListener('change', async (e) => {
  if (e.target.matches('[data-team-formation]')) {
    store.applyFormation(e.target.value);
    toast(`Esquema ${e.target.value}`);
    return;
  }
  if (e.target.matches('[data-rival-formation]')) {
    store.setRivalFormation(e.target.value);
    toast(`Rival ${e.target.value}`);
    return;
  }
  if (e.target.matches('[data-voice-mute-explain]')) {
    store.state.voice.muteInExplain = e.target.checked;
    store.notify('voice', false);
    return;
  }
  if (e.target.matches('[data-clock-min], [data-clock-sec]')) {
    const minEl = document.querySelector('[data-clock-min]');
    const secEl = document.querySelector('[data-clock-sec]');
    const mins = Math.max(0, Number(minEl?.value) || 0);
    const secs = Math.max(0, Number(secEl?.value) || 0);
    const total = Math.max(10, Math.min(3600, Math.round(mins * 60 + secs)));
    store.setPeriodDuration(total);
    return;
  }
  if (e.target.matches('[data-clock-total-sec]')) {
    store.setPeriodDuration(Number(e.target.value));
    return;
  }
  if (e.target.dataset.clockFlag) {
    if (e.target.dataset.clockFlag === 'testMode') {
      store.setTestMode(e.target.checked);
    } else if (e.target.dataset.clockFlag === 'autoPauseOnPeriodEnd') {
      store.setAutoPauseOnPeriodEnd(e.target.checked);
    }
    return;
  }
  if (e.target.matches('[data-clock-prewarn]')) {
    store.setPreEndWarningSec(e.target.checked ? 15 : 0);
    return;
  }
  if (e.target.dataset.ruleSubwindow !== undefined) {
    const idx = Number(e.target.dataset.ruleSubwindow);
    const arr = [...(store.state.match.competitionRules.subWindows || ['break_1', 'break_2', 'break_3', 'live_4'])];
    arr[idx] = e.target.value;
    store.updateCompetitionRules({ subWindows: arr });
    return;
  }
  if (e.target.dataset.ruleBlue) {
    store.updateBlueCardRules({ [e.target.dataset.ruleBlue]: e.target.checked });
    return;
  }
  if (e.target.dataset.matrixPlayer) {
    store.updatePlayerMatrix(e.target.dataset.matrixPlayer, e.target.dataset.matrixSlot, e.target.value);
    return;
  }
  if (e.target.dataset.playerStatusCfg) {
    store.setPlayerStatus(e.target.dataset.playerStatusCfg, e.target.value);
    return;
  }
  if (e.target.dataset.rivalStyleSel) {
    store.updateRivalStyle({ [e.target.dataset.rivalStyleSel]: e.target.value });
    return;
  }
  if (e.target.id === 'cfg-import-json' && e.target.files?.[0]) {
    try {
      await store.importBundleJSON(await e.target.files[0].text());
      toast('Respaldo importado');
    } catch (err) {
      toast(err.message);
    }
  }
});

document.addEventListener('submit', (e) => {
  if (e.target.id === 'save-play-form') {
    e.preventDefault();
    const fd = new FormData(e.target);
    const play = store.saveCurrentBoardAsPlay({
      code: fd.get('code'),
      title: fd.get('title'),
      phase: fd.get('phase'),
      notes: fd.get('notes'),
    });
    toast(`Jugada guardada: ${play.code}`);
    return;
  }
  if (e.target.id === 'goal-form') {
    e.preventDefault();
    const fd = new FormData(e.target);
    const team = fd.get('team');
    store.addGoal({
      partId: e.target.dataset.partId,
      team,
      playerId: team === 'home' ? fd.get('playerId') : null,
      minute: fd.get('minute'),
    });
    store.setDrawer(null);
    toast('Gol registrado');
    return;
  }
  if (e.target.id === 'cfg-add-player-form') {
    e.preventDefault();
    const fd = new FormData(e.target);
    const p = store.addPlayer({ name: fd.get('name'), number: fd.get('number'), primarySlot: fd.get('primarySlot') });
    if (p) toast(`${p.name} añadido`);
  }
});

// ---- Pointer Events: Tokens Drag & Select (respetando candado de pantalla y de Explicación) ----
dom.tokens.addEventListener('pointerdown', (e) => {
  if (isTouchLocked()) return;
  const el = e.target.closest('.pitch-token');
  if (!el || store.state.tool.active !== 'move') return;
  e.preventDefault();
  e.stopPropagation();

  const tokenId = el.dataset.tokenId;

  if (!store.state.ui.explainMode && store.state.ui.benchSwapPlayerId && el.dataset.team === 'home') {
    if (PART_IDS.includes(store.state.mode)) {
      const res = store.handleHomeTokenSwap(tokenId, store.state.ui.benchSwapPlayerId);
      if (res) toast(res.mode === 'live' ? `Entra ${res.playerName}` : `Programado descanso: ${res.playerName}`);
    } else {
      const board = store.getActiveBoard();
      const tok = board.homeTokens.find((t) => t.id === tokenId);
      if (tok) {
        store.pushHistory();
        tok.playerId = store.state.ui.benchSwapPlayerId;
        store.state.ui.benchSwapPlayerId = null;
        store.notify('swap');
        toast(`Cambio en pizarra: ${store.getPlayerById(tok.playerId)?.name || ''}`);
      }
    }
    return;
  }

  if (!store.state.ui.explainMode) store.selectToken(tokenId);
  el.classList.add('is-dragging');
  el.setPointerCapture(e.pointerId);
  const rect = dom.stage.getBoundingClientRect();
  dragToken = { pointerId: e.pointerId, tokenId, el, rect, pushed: false };
});

dom.tokens.addEventListener('pointermove', (e) => {
  if (!dragToken || e.pointerId !== dragToken.pointerId) return;
  const pt = metrics.screenToPitch(e.clientX - dragToken.rect.left, e.clientY - dragToken.rect.top);
  if (!dragToken.pushed) {
    store.pushHistory();
    dragToken.pushed = true;
  }
  store.moveToken(dragToken.tokenId, pt.x, pt.y);
});

const stopTokenDrag = (e) => {
  if (!dragToken || e.pointerId !== dragToken.pointerId) return;
  dragToken.el.classList.remove('is-dragging');
  dragToken = null;
};
dom.tokens.addEventListener('pointerup', stopTokenDrag);
dom.tokens.addEventListener('pointercancel', stopTokenDrag);

// ---- Pointer Events: Editable Vector Nodes, Body Drag & New Vector Creation ----
dom.vector.addEventListener('pointerdown', (e) => {
  if (store.state.ui.explainMode || store.state.ui.screenLocked) return;
  const nodeEl = e.target.closest('.vec-node');
  if (nodeEl) {
    e.preventDefault();
    e.stopPropagation();
    dom.vector.setPointerCapture(e.pointerId);
    const rect = dom.stage.getBoundingClientRect();
    dragVector = {
      pointerId: e.pointerId,
      vectorId: nodeEl.dataset.vectorId,
      mode: 'node',
      nodeKey: nodeEl.dataset.node,
      rect,
      pushed: false,
    };
    return;
  }

  const bodyEl = e.target.closest('[data-vector-body]');
  if (bodyEl && store.state.tool.active === 'move') {
    e.preventDefault();
    e.stopPropagation();
    const vid = bodyEl.dataset.vectorBody;
    store.selectVector(vid);
    dom.vector.setPointerCapture(e.pointerId);
    const rect = dom.stage.getBoundingClientRect();
    dragVector = {
      pointerId: e.pointerId,
      vectorId: vid,
      mode: 'body',
      lastPt: metrics.screenToPitch(e.clientX - rect.left, e.clientY - rect.top),
      rect,
      pushed: false,
    };
    return;
  }

  const activeTool = store.state.tool.active;
  if (activeTool === 'move') return;

  e.preventDefault();
  const rect = dom.stage.getBoundingClientRect();
  const pt = metrics.screenToPitch(e.clientX - rect.left, e.clientY - rect.top);

  if (['ball', 'rival', 'cone'].includes(activeTool)) {
    store.addItemAt(activeTool, pt.x, pt.y);
    return;
  }

  if (isDrawTool(activeTool)) {
    dom.vector.setPointerCapture(e.pointerId);
    drawPreview = {
      pointerId: e.pointerId,
      rect,
      vector: {
        id: '__preview__',
        type: activeTool,
        start: pt,
        control: null,
        end: pt,
        points: activeTool === 'freehand' ? [pt] : null,
        color: store.state.tool.color,
        width: store.state.tool.width,
        dash: activeTool === 'dashed',
        arrowHead: activeTool !== 'freehand',
      },
    };
    renderVectorLayer(dom.vector, store.getActiveBoard(), metrics, null, drawPreview.vector, activeTool, {
      explainMode: false,
      explainLocked: false,
      screenLocked: false,
    });
  }
});

dom.vector.addEventListener('pointermove', (e) => {
  if (dragVector && e.pointerId === dragVector.pointerId) {
    const pt = metrics.screenToPitch(e.clientX - dragVector.rect.left, e.clientY - dragVector.rect.top);
    if (!dragVector.pushed) {
      store.pushHistory();
      dragVector.pushed = true;
    }
    if (dragVector.mode === 'node') {
      store.moveVectorNode(dragVector.vectorId, dragVector.nodeKey, pt.x, pt.y);
    } else {
      store.translateVector(dragVector.vectorId, pt.x - dragVector.lastPt.x, pt.y - dragVector.lastPt.y);
      dragVector.lastPt = pt;
    }
    return;
  }

  if (drawPreview && e.pointerId === drawPreview.pointerId) {
    const pt = metrics.screenToPitch(e.clientX - drawPreview.rect.left, e.clientY - drawPreview.rect.top);
    const v = drawPreview.vector;
    if (v.type === 'freehand') {
      const last = v.points[v.points.length - 1];
      if (Math.hypot(pt.x - last.x, pt.y - last.y) > 0.008) v.points.push(pt);
    } else {
      v.end = pt;
      if (v.type === 'curve') v.control = getDefaultControl(v.start, v.end);
    }
    renderVectorLayer(dom.vector, store.getActiveBoard(), metrics, null, v, store.state.tool.active);
  }
});

const stopVectorPointer = (e) => {
  if (dragVector && e.pointerId === dragVector.pointerId) {
    dragVector = null;
    store.notify('vector');
    return;
  }
  if (drawPreview && e.pointerId === drawPreview.pointerId) {
    const v = drawPreview.vector;
    drawPreview = null;
    const valid =
      v.type === 'freehand'
        ? v.points?.length >= 2
        : Math.hypot(v.end.x - v.start.x, v.end.y - v.start.y) > 0.03;
    if (valid) {
      store.addVector(v);
      store.setTool('move');
    } else {
      renderVectorLayer(dom.vector, store.getActiveBoard(), metrics, store.state.ui.selectedVectorId, null, store.state.tool.active);
    }
  }
};
dom.vector.addEventListener('pointerup', stopVectorPointer);
dom.vector.addEventListener('pointercancel', stopVectorPointer);

// Tap empty pitch clears active selection
dom.stage.addEventListener('pointerdown', (e) => {
  if (e.target === dom.stage || e.target.closest('#pitch-layer')) {
    store.clearSelection();
  }
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) store.redo(); else store.undo();
  } else if (e.key === 'Escape') {
    if (store.state.ui.explainMode) store.setExplainMode(false);
    else if (store.state.mode === 'config') store.closeConfig();
    else if (store.state.ui.activeDrawer) store.setDrawer(null);
    else if (store.state.ui.notesOpen) store.setNotesOpen(false);
    else store.clearSelection();
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && !isTouchLocked()) {
    if (store.state.ui.selectedVectorId) store.deleteVector(store.state.ui.selectedVectorId);
    else if (store.state.ui.selectedTokenId) store.deleteToken(store.state.ui.selectedTokenId);
  }
});

// Observe central pitch stage so rails resizing or device viewport changes always fit perfectly
new ResizeObserver(() => render('resize')).observe(dom.stage);

// Refresh live wall-clock & evaluate period-end automations after unlocking screen / returning to tab
const syncLiveClock = () => {
  const clock = store.state.match.clock;
  if (clock?.running) {
    matchAutomations.evaluate(Date.now());
  }
  updateClockOnly(store.getLiveElapsedSec(), store.state.match.clock);
};

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) syncLiveClock();
});
window.addEventListener('focus', syncLiveClock);
window.addEventListener('pageshow', syncLiveClock);

// Smooth clock readout refresh (wall-clock derived, zero drift)
window.setInterval(() => {
  if (store.state.match.clock?.running) {
    matchAutomations.evaluate(Date.now());
    updateClockOnly(store.getLiveElapsedSec(), store.state.match.clock);
  }
}, 250);

// Register PWA Service Worker
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./public/sw.js').catch(() => {});
}

// Launch Canvas-First immediately, then hydrate from IndexedDB
render('init');
store.hydrate().then(() => {
  syncLiveClock();
});
