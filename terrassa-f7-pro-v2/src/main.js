/**
 * Terrassa F7 Pro (Sideline Tablet v2.4) — Bootstrap principal PWA.
 * - Layout CSS Grid con rails externos permanentes en vertical (100dvh, sin scroll)
 * - Wake Lock automático mientras el reloj corre + banner de actualización PWA (SKIP_WAITING)
 * - Pre-aviso configurable (≤15 s), auto-pausa opcional, matriz interactiva P1–P4
 * - Anti-colisión etiqueta/balón, animación ▶ Reproducir en jugadas, lista rápida rival
 * - Alias de pronunciación, transcripción parcial STT, histórico oficial/test y sync Supabase opcional
 */

import { StorageAdapter } from './services/storageAdapter.js';
import { WakeLockService } from './services/wakeLock.js';
import { SupabaseSyncAdapter } from './services/supabaseAdapter.js';
import { VoiceCoach, evaluateVoiceAlerts } from './services/voiceCoach.js';
import { VoiceCommands } from './services/voiceCommands.js';
import { speechTemplates } from './services/speechTemplates.js';
import { SidelineStore, PART_IDS } from './state/store.js';
import { createPitchMetrics, renderPitchSVG } from './pitch/renderer.js';
import { renderPitchOverlays } from './overlays/pitchOverlay.js';
import { renderVectorLayer, isDrawTool, getDefaultControl } from './drawings/vectorLayer.js';
import { createTokenGestureController, resolveTokenHit } from './layers/tokenGestures.js';
import { createBenchDragController } from './layers/benchDrag.js';
import { renderTokensLayer } from './layers/tokensLayer.js';
import { createTransitionPlan, sampleTransitionFrame } from './engines/playMotionEngine.js';
import {
  buildPlayNarration,
  buildPlayStepNarration,
  getStepSpotlightPlayerIds,
  resolvePlayToLineup,
} from './engines/playbookEngine.js';
import { renderPopovers } from './hud/popovers.js';
import { renderPlayEditorBar } from './hud/playEditorBar.js';
import { renderPitchCornerActions } from './hud/pitchCornerActions.js';
import { renderPartsQuickPopover } from './hud/partsQuickPopover.js';
import { renderQuickUndoPill } from './hud/quickUndoPill.js';
import { renderBreakBanner, updateBreakBannerOnly } from './hud/breakBanner.js';
import { renderTrainingTimerPill, updateTrainingTimerPillOnly } from './hud/trainingTimerPill.js';
import { renderTopBar, updateClockOnly, updateTrainingClockOnly } from './hud/topBar.js';
import { updateMatchProgressOnly } from './hud/matchProgressBar.js';
import { renderLeftRail, renderLeftEdgeHandle, renderRightRail, renderRightEdgeHandle, updateRightEdgeHandleOnly } from './hud/sideRails.js';
import { renderBottomDocks } from './hud/bottomDocks.js';
import { renderDrawer } from './hud/drawers.js';
import { renderPartNotes } from './modes/partNotes.js';
import { renderConfigView } from './modes/configView.js';
import { renderMatchSetupWizard } from './modes/matchSetupWizard.js';
import { renderGestureGuideModal } from './modes/gestureGuideModal.js';
import { LineupVideoModal } from './modes/lineupVideoModal.js';
import { renderPartsOverviewModal } from './modes/partsOverviewModal.js';
import { buildLockerBriefingData, renderLockerBriefingModal } from './modes/lockerBriefingModal.js';
import { renderTrainingModal } from './modes/trainingModal.js';
import { renderLaunchPickerModal } from './modes/launchPickerModal.js';
import { renderStageScreens } from './modes/stageScreens.js';
import {
  TRAINING_SESSION_TEMPLATES,
  buildTrainingSessionPrintHtml,
  exportTrainingSessionToPNG,
  formatTrainingSessionText,
  getTrainingDrillById,
} from './engines/trainingEngine.js';
import { exportBoardToPNG } from './utils/exportPng.js';
import {
  buildPartsOverviewData,
  exportPartsOverviewToPNG,
  formatPartsOverviewText,
} from './utils/partsOverview.js';

const storage = new StorageAdapter();
const store = new SidelineStore(storage);
const wakeLock = new WakeLockService();
const supabaseAdapter = new SupabaseSyncAdapter();

const dom = {
  app: document.getElementById('app'),
  stage: document.getElementById('pitch-stage'),
  pitch: document.getElementById('pitch-layer'),
  overlay: document.getElementById('overlay-layer'),
  vector: document.getElementById('vector-layer'),
  tokens: document.getElementById('tokens-layer'),
  popover: document.getElementById('popover-layer'),
  pitchCornerActions: document.getElementById('pitch-corner-actions-layer'),
  quickUndo: document.getElementById('quick-undo-layer'),
  playEditor: document.getElementById('play-editor-bar'),
  breakBanner: document.getElementById('break-banner-layer'),
  trainingTimer: document.getElementById('training-timer-layer'),
  hudTop: document.getElementById('hud-top'),
  railLeft: document.getElementById('rail-left'),
  railLeftHandle: document.getElementById('rail-left-handle'),
  railLeftBackdrop: document.getElementById('rail-left-backdrop'),
  railRight: document.getElementById('rail-right'),
  railRightHandle: document.getElementById('rail-right-handle'),
  railRightBackdrop: document.getElementById('rail-right-backdrop'),
  hudBottom: document.getElementById('hud-bottom'),
  notes: document.getElementById('part-notes-layer'),
  drawer: document.getElementById('drawer-layer'),
  config: document.getElementById('config-layer'),
  partsQuick: document.getElementById('parts-quick-layer'),
  stageScreen: document.getElementById('stage-screen-layer'),
  lockerBriefing: document.getElementById('locker-briefing-layer'),
  trainingModal: document.getElementById('training-modal-layer'),
  launchPicker: document.getElementById('launch-picker-layer'),
  partsOverview: document.getElementById('parts-overview-layer'),
  setupWizard: document.getElementById('setup-wizard-layer'),
  gestureGuide: document.getElementById('gesture-guide-layer'),
  lineupVideo: document.getElementById('lineup-video-layer'),
  voiceInterim: document.getElementById('voice-interim-pill'),
  swBanner: document.getElementById('sw-update-banner'),
  toast: document.getElementById('toast-layer'),
};

let metrics = createPitchMetrics(dom.stage.clientWidth || window.innerWidth, dom.stage.clientHeight || window.innerHeight, { explainMode: false });
let dragVector = null;
let drawPreview = null;
let zonePreview = null;
let micSwipeState = null;
let playAnimTimer = null;
let lockerAnimTimer = null;
let activeTransition = null;
let lastBoardSnapshot = null;
let activeDraggingTokenId = null;
let clockResetArmTimer = null;
let waitingSwWorker = null;
let reloadingForSw = false;

function snapshotBoardForMotion(board) {
  if (!board) return null;
  return {
    ball: board.ball ? { x: board.ball.x, y: board.ball.y } : null,
    homeTokens: (board.homeTokens || []).map((t) => ({
      id: t.id,
      playerId: t.playerId || null,
      playRole: t.playRole || null,
      slot: t.slot || null,
      x: t.x,
      y: t.y,
    })),
    awayTokens: (board.awayTokens || []).map((a) => ({
      id: a.id,
      number: a.number ?? null,
      slot: a.slot || null,
      x: a.x,
      y: a.y,
    })),
    vectors: (board.vectors || []).map((v) => ({
      type: v.type,
      dash: v.dash,
      start: v.start ? { x: v.start.x, y: v.start.y } : null,
      control: v.control ? { x: v.control.x, y: v.control.y } : null,
      end: v.end ? { x: v.end.x, y: v.end.y } : null,
    })),
  };
}

function cancelBoardTransition() {
  if (activeTransition?.rafId) {
    window.cancelAnimationFrame(activeTransition.rafId);
  }
  activeTransition = null;
}

function getLiveBoardSnapshotForMotion(fallbackBoard) {
  if (activeTransition?.lastFrame && activeTransition?.toBoard) {
    const f = activeTransition.lastFrame;
    const tb = activeTransition.toBoard;
    return {
      ball: f.ball ? { x: f.ball.x, y: f.ball.y } : tb.ball ? { x: tb.ball.x, y: tb.ball.y } : null,
      homeTokens: (tb.homeTokens || []).map((t) => {
        const m = f.home?.get(t.id);
        return { id: t.id, playerId: t.playerId || null, playRole: t.playRole || null, slot: t.slot || null, x: m ? m.x : t.x, y: m ? m.y : t.y };
      }),
      awayTokens: (tb.awayTokens || []).map((a) => {
        const m = f.away?.get(a.id);
        return { id: a.id, number: a.number ?? null, slot: a.slot || null, x: m ? m.x : a.x, y: m ? m.y : a.y };
      }),
      vectors: (tb.vectors || []).map((v) => ({
        type: v.type,
        dash: v.dash,
        start: v.start ? { x: v.start.x, y: v.start.y } : null,
        control: v.control ? { x: v.control.x, y: v.control.y } : null,
        end: v.end ? { x: v.end.x, y: v.end.y } : null,
      })),
    };
  }
  return lastBoardSnapshot || snapshotBoardForMotion(fallbackBoard);
}

function launchBoardTransition(fromSnapshot, toBoard, { durationMs = 950 } = {}) {
  cancelBoardTransition();
  if (!fromSnapshot || !toBoard) return false;
  const plan = createTransitionPlan(fromSnapshot, toBoard, { durationMs });
  const startMs = performance.now();
  const explainMode = Boolean(store.state.ui.explainMode);
  const explainLocked = Boolean(store.state.ui.explainLocked);
  const screenLocked = Boolean(store.state.ui.screenLocked);

  const stepFrame = (now) => {
    if (!activeTransition || activeTransition.plan !== plan) return;
    const progress = Math.min(1, (now - startMs) / plan.durationMs);
    const frame = sampleTransitionFrame(plan, progress);
    activeTransition.lastFrame = frame;
    renderPitchOverlays(dom.overlay, store.state, toBoard, metrics, zonePreview?.zone || null, frame);
    renderVectorLayer(dom.vector, toBoard, metrics, store.state.ui.selectedVectorId, drawPreview?.vector || null, store.state.tool.active, {
      explainMode,
      explainLocked,
      screenLocked,
      vectorReveal: frame.vectorReveal,
    });
    renderTokensLayer(dom.tokens, store.state, toBoard, metrics, {
      animate: false,
      motionFrame: frame,
      draggingTokenId: activeDraggingTokenId,
    });

    if (progress < 1) {
      activeTransition.rafId = window.requestAnimationFrame(stepFrame);
    } else {
      activeTransition = null;
      // Fotograma final limpio sin estelas residuales
      renderPitchOverlays(dom.overlay, store.state, toBoard, metrics, zonePreview?.zone || null, null);
      renderVectorLayer(dom.vector, toBoard, metrics, store.state.ui.selectedVectorId, drawPreview?.vector || null, store.state.tool.active, {
        explainMode,
        explainLocked,
        screenLocked,
        vectorReveal: 1,
      });
      renderTokensLayer(dom.tokens, store.state, toBoard, metrics, {
        animate: false,
        motionFrame: null,
        draggingTokenId: activeDraggingTokenId,
      });
      lastBoardSnapshot = snapshotBoardForMotion(toBoard);
    }
  };

  activeTransition = { plan, toBoard, lastFrame: null, rafId: 0 };
  stepFrame(startMs);
  return true;
}

function stopPlayAnim() {
  if (playAnimTimer) {
    window.clearTimeout(playAnimTimer);
    playAnimTimer = null;
  }
  if (store.state.ui.playAnimPlaying) {
    store.setPlayAnimPlaying(false);
  }
}

function startPlayAnim(playId, { forceLoop = false, fromStart = true } = {}) {
  const play = store.state.playbook.find((p) => p.id === playId);
  if (!play || (play.steps?.length || 0) < 2) return false;
  stopPlayAnim();
  let idx = fromStart ? 0 : Math.max(0, Math.min(store.state.ui.activeStepIndex || 0, play.steps.length - 1));
  if (fromStart) {
    store.applyPlayToActiveBoard(playId, idx);
  }
  store.setPlayAnimPlaying(true);

  const scheduleNext = (extraHoldMs = 0) => {
    const isSlow = store.state.ui.playAnimSpeed === 0.7;
    const moveMs = isSlow ? 1450 : 980;
    const holdMs = isSlow ? 720 : 480;
    playAnimTimer = window.setTimeout(() => {
      const livePlay = store.state.playbook.find((p) => p.id === playId);
      if (!livePlay || !livePlay.steps?.length || !store.state.ui.playAnimPlaying) {
        stopPlayAnim();
        return;
      }
      idx += 1;
      let nextExtraHold = 0;
      if (idx >= livePlay.steps.length) {
        if (forceLoop || store.state.ui.playAnimLoop) {
          idx = 0;
          nextExtraHold = 260;
        } else {
          stopPlayAnim();
          toast(`${livePlay.code}: secuencia completada`, { durationMs: 1600 });
          return;
        }
      }
      store.applyPlayToActiveBoard(playId, idx, { recordHistory: false });
      scheduleNext(nextExtraHold);
    }, moveMs + holdMs + extraHoldMs);
  };

  // Pequeña pausa inicial para leer el Paso 1 antes de lanzar el movimiento al Paso 2
  scheduleNext(-250);
  return true;
}

let guidedBriefingRunId = 0;
let guidedBriefingTimer = null;
let guidedPrevSpeed = null;

function stopGuidedBriefing({ stopVoice = true } = {}) {
  guidedBriefingRunId += 1;
  if (guidedBriefingTimer) {
    window.clearTimeout(guidedBriefingTimer);
    guidedBriefingTimer = null;
  }
  if (guidedPrevSpeed !== null) {
    store.state.ui.playAnimSpeed = guidedPrevSpeed;
    guidedPrevSpeed = null;
  }
  if (stopVoice && store.state.ui.guidedBriefingActive) {
    voiceCoach.stopAll();
    store.setSpeakingPlayId(null);
  }
  if (store.state.ui.guidedBriefingActive || (store.state.ui.guidedSpotlightPlayerIds || []).length) {
    store.setGuidedBriefingState({ active: false, spotlightPlayerIds: [] });
  }
}

function startGuidedBriefing(playId) {
  const play = store.state.playbook.find((p) => p.id === playId);
  if (!play || !play.steps?.length) return false;
  stopPlayAnim();
  stopGuidedBriefing({ stopVoice: true });

  const runId = ++guidedBriefingRunId;
  guidedPrevSpeed = store.state.ui.playAnimSpeed;
  store.state.ui.playAnimSpeed = 0.7; // Ritmo didáctico lento para que el equipo siga el movimiento

  const runStep = (stepIdx) => {
    if (runId !== guidedBriefingRunId) return;
    const livePlay = store.state.playbook.find((p) => p.id === playId);
    if (!livePlay || !livePlay.steps?.length) {
      stopGuidedBriefing({ stopVoice: false });
      return;
    }
    const total = livePlay.steps.length;
    if (stepIdx >= total) {
      stopGuidedBriefing({ stopVoice: false });
      toast(`${livePlay.code}: charla guiada completada`, { durationMs: 2000 });
      return;
    }

    store.applyPlayToActiveBoard(playId, stepIdx, { recordHistory: stepIdx === 0 });
    const mirrored = Boolean(store.state.ui.activePlayMirrored);
    const assignments = store.state.ui.activePlayAssignments || [];
    const board = store.getActiveBoard();
    const spotlightPlayerIds = getStepSpotlightPlayerIds(
      livePlay,
      stepIdx,
      assignments,
      board.homeTokens || [],
      { mirrored }
    );
    store.setGuidedBriefingState({ active: true, spotlightPlayerIds });

    const stepText = buildPlayStepNarration(livePlay, stepIdx, {
      assignments,
      mirrored,
      spotlightPlayerIds,
    });

    const advance = () => {
      if (runId !== guidedBriefingRunId) return;
      guidedBriefingTimer = window.setTimeout(() => {
        runStep(stepIdx + 1);
      }, stepIdx + 1 < total ? 850 : 650);
    };

    if (voiceCoach.supported && stepText) {
      store.setSpeakingPlayId(livePlay.id);
      voiceCoach.say(stepText, {
        priority: 'query',
        force: true,
        onDone: ({ cancelled } = {}) => {
          if (cancelled || runId !== guidedBriefingRunId) return;
          if (stepIdx + 1 >= total) store.setSpeakingPlayId(null);
          advance();
        },
      });
    } else {
      // Fallback visual temporizado cuando el navegador no soporta speechSynthesis
      guidedBriefingTimer = window.setTimeout(() => {
        runStep(stepIdx + 1);
      }, 3200);
    }
  };

  runStep(0);
  return true;
}

function showSwUpdateBanner(worker) {
  waitingSwWorker = worker;
  if (!dom.swBanner) return;
  dom.swBanner.innerHTML = `
    <span>Nueva versión lista</span>
    <button type="button" class="sw-update-btn" data-action="sw:update">Actualizar</button>
  `;
  dom.swBanner.hidden = false;
}

function clearPeriodEndBanner() {
  dom.toast.querySelectorAll('[data-period-banner]').forEach((el) => el.remove());
}

function toast(msg, { undoAction = null, actionLabel = 'Deshacer', durationMs = null, sticky = false, periodNum = null } = {}) {
  if (sticky && periodNum !== null) {
    clearPeriodEndBanner();
  }
  const el = document.createElement('div');
  el.className = `toast-item ${undoAction ? 'has-undo' : ''} ${sticky ? 'is-sticky' : ''}`;
  if (sticky && periodNum !== null) el.dataset.periodBanner = String(periodNum);
  const span = document.createElement('span');
  span.textContent = msg;
  el.appendChild(span);

  if (undoAction) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-undo-btn';
    btn.textContent = actionLabel;
    btn.addEventListener('click', () => {
      undoAction();
      el.remove();
    });
    el.appendChild(btn);
  }

  dom.toast.appendChild(el);
  if (sticky) return el;

  const delay = durationMs ?? (undoAction ? 4000 : 2300);
  el.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-6px)' }], {
    duration: 280,
    delay,
    fill: 'forwards',
  }).onfinish = () => el.remove();
  return el;
}

function downloadJsonFile(filename, jsonString) {
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

async function copyTextSafe(text, okMsg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(okMsg);
  } catch {
    toast('No se pudo copiar; usa Exportar JSON');
  }
}

// ---- Offline Voice Coach & Tap-to-Talk Commands ----
let voiceCommands = null;
const voiceCoach = new VoiceCoach({
  getSettings: () => ({
    mode: store.state.voice.mode,
    muteInExplain: store.state.voice.muteInExplain,
    explainMode: store.state.ui.explainMode,
    voiceURI: store.state.voice.voiceURI || '',
    voiceRate: store.state.voice.voiceRate ?? 0.98,
  }),
  getTelemetry: () => store.state.telemetry || [],
  getPeriod: () => store.state.match.clock?.period || 1,
  onSpeakStart: () => voiceCommands?.pauseForSpeech(),
  onSpeakEnd: () => {
    voiceCommands?.resumeAfterSpeech();
    if (store.state.ui.speakingPlayId) {
      store.setSpeakingPlayId(null);
    }
    if (store.state.training?.speaking) {
      store.setTrainingSpeaking(false);
    }
  },
  onVoicesLoaded: () => {
    if (store.state.mode === 'config') render('voices');
  },
});

function toggleSpeakPlay(playId) {
  const play = store.state.playbook.find((p) => p.id === playId);
  if (!play) return false;
  if (store.state.ui.speakingPlayId === play.id) {
    voiceCoach.stopAll();
    store.setSpeakingPlayId(null);
    toast('Lectura detenida', { durationMs: 1200 });
    return false;
  }
  const board = store.getActiveBoard();
  const isMirrored = store.state.ui.activePlaybookId === play.id ? Boolean(store.state.ui.activePlayMirrored) : false;
  let assignments = store.state.ui.activePlaybookId === play.id ? (store.state.ui.activePlayAssignments || []) : [];
  if (!assignments.length) {
    const starterIds = (board.homeTokens || []).map((t) => t.playerId).filter(Boolean);
    const preview = resolvePlayToLineup(
      play,
      starterIds,
      store.state.match.players,
      store.state.match.matrix,
      play.lockedRoles || {},
      { mirrored: isMirrored }
    );
    assignments = preview.assignments || [];
  }
  const narration = buildPlayNarration(play, { assignments, includeRoles: true, mirrored: isMirrored });
  if (!narration) return false;
  if (!voiceCoach.supported) {
    toast('Lectura por voz no disponible en este navegador', { durationMs: 2200 });
    return false;
  }
  store.setSpeakingPlayId(play.id);
  voiceCoach.say(narration, { priority: 'query', force: true });
  toast(`Leyendo: ${play.code}${isMirrored ? ' (espejo ⇄)' : ''}`, { durationMs: 1800 });
  return true;
}

voiceCommands = new VoiceCommands({
  store,
  coach: voiceCoach,
  onToast: (msg) => toast(msg),
  onInterim: (text) => {
    if (!dom.voiceInterim) return;
    if (text) {
      dom.voiceInterim.textContent = text === 'Escuchando...' ? text : `Oído: ${text}`;
      dom.voiceInterim.hidden = false;
    } else {
      dom.voiceInterim.textContent = '';
      dom.voiceInterim.hidden = true;
    }
  },
  onApplySuggestion: () => {
    const sug = store.getActiveAutomations()[0];
    return sug ? store.applySuggestion(sug) : false;
  },
  onDismissSuggestion: () => {
    const sug = store.getActiveAutomations()[0];
    return sug ? store.dismissSuggestion(sug) : false;
  },
  onCriticalAction: (payload) => {
    // 4-second undo chip recording 'undone_4s' telemetry when tapped
    toast(payload.label, {
      durationMs: 4000,
      undoAction: () => {
        store.recordTelemetry({
          trigger: payload.trigger || 'action:undo',
          priority: 'high',
          outcome: 'undone_4s',
        });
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

window.__terrassaVoice = (text) => voiceCommands.executeTranscript(text);
const lineupVideoModal = dom.lineupVideo
  ? new LineupVideoModal(dom.lineupVideo, store, { onToast: (msg) => toast(msg) })
  : null;

function isTouchLocked() {
  return Boolean(store.state.ui.screenLocked || (store.state.ui.explainMode && store.state.ui.explainLocked));
}

function handlePeriodEndCheck() {
  if (store.isTrainingMode()) return;
  const quarter = store.checkQuarterTimeAnnouncement?.();
  if (quarter) {
    toast(quarter.label, { durationMs: 3200 });
    voiceCoach.say(quarter.speech, { priority: 'high', key: `q_${quarter.period}_${quarter.quarter}` });
  }

  const pre = store.checkPreEndWarning();
  if (pre) {
    const preMsg = `Quedan ${pre.remainingSec} s de Parte ${pre.period}`;
    toast(preMsg, { durationMs: 3200 });
    voiceCoach.say(`${preMsg}.`, { priority: 'high', key: `pre_${pre.period}` });
  }

  const ended = store.checkPeriodEndAnnouncement();
  if (!ended) return;
  const endedPeriod = ended.period;
  const msg = ended.isFinal
    ? speechTemplates.periodEndFinal(ended.score.team, ended.score.rival)
    : speechTemplates.periodEndBreak(endedPeriod, ended.pendingSubsCount);
  if (ended.autoPaused === false) {
    toast(`Parte ${endedPeriod}: tiempo cumplido`, {
      sticky: true,
      periodNum: endedPeriod,
      actionLabel: ended.isFinal ? `Cerrar P${endedPeriod}` : `Fin parte ${endedPeriod}`,
      undoAction: () => {
        store.endPeriod();
        clearPeriodEndBanner();
        toast(ended.isFinal ? 'Partido finalizado' : `Parte ${endedPeriod} cerrada`);
      },
    });
  } else {
    toast(msg, { durationMs: 4500 });
  }
  voiceCoach.say(msg, { priority: 'critical', key: `pend_${endedPeriod}` });
}

function handleBreakTimerTick() {
  if (store.isTrainingMode() || !store.state.ui.breakTimer) return;
  updateBreakBannerOnly(store);
  const alert = store.checkBreakTimerAlerts();
  if (!alert) return;
  if (alert.kind === 'warn30') {
    const msg = `Quedan 30 s de descanso · Prepara Parte ${alert.nextPeriod}`;
    toast(msg, { durationMs: 3200 });
    voiceCoach.say(`Quedan 30 segundos de descanso. Prepara la parte ${alert.nextPeriod}.`, {
      priority: 'high',
      key: `brk_30_${alert.nextPeriod}`,
    });
  } else if (alert.kind === 'done') {
    const msg = `Fin del descanso · Listos para Parte ${alert.nextPeriod}`;
    toast(msg, { durationMs: 4200 });
    voiceCoach.say(`Fin del descanso. Listos para iniciar la parte ${alert.nextPeriod}.`, {
      priority: 'critical',
      key: `brk_done_${alert.nextPeriod}`,
    });
  }
}

function render(reason = 'update') {
  const appMode = store.getAppMode();
  const navStage = store.getNavStage();
  const stageBlocking = store.isBlockingStageScreenOpen();
  const isTraining = appMode === 'training';
  const explainMode = !isTraining && Boolean(store.state.ui.explainMode);
  const explainLocked = Boolean(store.state.ui.explainLocked);
  const screenLocked = Boolean(store.state.ui.screenLocked);

  dom.app.dataset.appMode = appMode;
  dom.app.dataset.navStage = navStage;
  dom.app.dataset.mode = store.state.mode;
  dom.app.dataset.orientation = 'portrait';
  dom.app.dataset.explain = String(explainMode);
  dom.app.dataset.locked = String(screenLocked);
  dom.app.dataset.railLabels = String(Boolean(store.state.ui.showRailLabels));
  const modalBlocked = explainMode || stageBlocking || store.state.mode === 'config' || Boolean(store.state.ui.activeDrawer) || Boolean(store.state.ui.setupWizard) || Boolean(store.state.ui.gestureGuideOpen) || Boolean(store.state.ui.partsOverviewOpen) || Boolean(store.state.ui.partsQuickOpen) || Boolean(store.state.ui.lockerBriefingOpen) || Boolean(store.state.ui.trainingOpen) || Boolean(store.state.ui.launchPickerOpen);
  const leftOpen = Boolean(store.state.ui.leftRailOpen) && !modalBlocked;
  const rightOpen = Boolean(store.state.ui.rightRailOpen) && !modalBlocked;
  dom.app.dataset.leftOpen = String(leftOpen);
  dom.app.dataset.rightOpen = String(rightOpen);
  if (dom.railLeftBackdrop) dom.railLeftBackdrop.hidden = !leftOpen;
  if (dom.railRightBackdrop) dom.railRightBackdrop.hidden = !rightOpen;

  const stageW = Math.max(180, dom.stage.clientWidth || window.innerWidth);
  const stageH = Math.max(240, dom.stage.clientHeight || window.innerHeight - 104);

  const board = store.getActiveBoard();
  const rivalVisible = !isTraining && store.state.ui.rivalVisible !== false;
  const threats = isTraining ? [] : (store.state.match.rival?.threats || []);
  const hasThreatDock = !isTraining && !explainMode && rivalVisible && threats.some(
    (th) => Array.isArray(th.tags) && th.tags.length > 0 && (board?.awayTokens || []).some((a) => a.id === th.pieceId)
  );

  const editingPlay = !isTraining && Boolean(store.state.ui.editingPlayId || store.state.ui.activePlaybookId || store.state.tool.active === 'zone');
  metrics = createPitchMetrics(stageW, stageH, {
    explainMode,
    pitchZoom: store.state.ui.pitchZoom || 'full',
    editingPlay,
    hasThreatDock,
  });
  store.state.orientation = 'portrait';

  if (reason === 'timerTick') {
    if (!isTraining && !stageBlocking) {
      updateClockOnly(store.getLiveElapsedSec());
      updateMatchProgressOnly(store);
    }
    return;
  }

  const threatDockChanged = dom.pitch?.dataset?.hasThreatDock !== String(hasThreatDock);
  if (threatDockChanged && dom.pitch) dom.pitch.dataset.hasThreatDock = String(hasThreatDock);

  if (threatDockChanged || ['init', 'hydrate', 'resize', 'explain', 'reset', 'import', 'playEditor', 'tool', 'playbookApply', 'appMode', 'training', 'navStage', 'team'].includes(reason)) {
    renderPitchSVG(dom.pitch, metrics);
  }

  const canAnimateMotion =
    !isTraining &&
    !stageBlocking &&
    (reason === 'playbookApply' || reason === 'formation') &&
    Boolean(lastBoardSnapshot) &&
    !activeDraggingTokenId &&
    typeof window.requestAnimationFrame === 'function';

  if (canAnimateMotion) {
    const durationMs =
      reason === 'formation'
        ? 680
        : store.state.ui.playAnimSpeed === 0.7
          ? 1450
          : 980;
    launchBoardTransition(getLiveBoardSnapshotForMotion(board), board, { durationMs });
  } else {
    if (!['playEditor', 'clock', 'bench', 'drawer', 'guide', 'wizard', 'overview', 'partsQuick', 'locker', 'launchPicker', 'navStage', 'teamEditor', 'matchCreate'].includes(reason)) {
      cancelBoardTransition();
    }
    if (!activeTransition) {
      renderPitchOverlays(dom.overlay, store.state, board, metrics, zonePreview?.zone || null, null);
      renderVectorLayer(dom.vector, board, metrics, store.state.ui.selectedVectorId, drawPreview?.vector || null, store.state.tool.active, {
        explainMode,
        explainLocked,
        screenLocked,
      });
      renderTokensLayer(dom.tokens, store.state, board, metrics, {
        animate: false,
        motionFrame: null,
        draggingTokenId: activeDraggingTokenId,
      });
      lastBoardSnapshot = snapshotBoardForMotion(board);
    }
  }
  renderPopovers(dom.popover, store, metrics);
  renderPlayEditorBar(dom.playEditor, store);

  if (!['tokenMove', 'vectorDrag'].includes(reason)) {
    wakeLock.setActive(
      isTraining
        ? Boolean(store.state.ui.trainingActive?.timer?.running)
        : Boolean(store.state.match.clock?.running)
    );
    renderPitchCornerActions(dom.pitchCornerActions, store);
    renderQuickUndoPill(dom.quickUndo, store);
    renderBreakBanner(dom.breakBanner, store);
    // Floating series pill over the pitch is retired: Training HUD lives cleanly in #hud-top and #hud-bottom (zero top-third occlusion)
    if (dom.trainingTimer) {
      dom.trainingTimer.hidden = true;
      dom.trainingTimer.innerHTML = '';
    }
    renderTopBar(dom.hudTop, store);
    renderLeftRail(dom.railLeft, store);
    renderLeftEdgeHandle(dom.railLeftHandle, store);
    renderRightRail(dom.railRight, store);
    renderRightEdgeHandle(dom.railRightHandle, store);
    renderBottomDocks(dom.hudBottom, store);
    renderPartNotes(dom.notes, store);
    const skipDrawerDuringLoop =
      reason === 'playbookApply' &&
      store.state.ui.activeDrawer === 'playbook' &&
      Boolean(store.state.ui.playAnimPlaying);
    if (!skipDrawerDuringLoop) {
      renderDrawer(dom.drawer, store);
    }
    renderConfigView(dom.config, store);
    renderPartsQuickPopover(dom.partsQuick, store);
    renderLockerBriefingModal(dom.lockerBriefing, store);

    // Preserve active text input focus in stageScreen or trainingModal during live typing
    const activeEl = document.activeElement;
    let stageFocusSel = null;
    if (activeEl && dom.stageScreen?.contains?.(activeEl)) {
      if (activeEl.dataset?.teField) {
        stageFocusSel = `[data-te-field="${activeEl.dataset.teField}"]`;
      } else if (activeEl.dataset?.tePid && activeEl.dataset?.tePfield) {
        stageFocusSel = `[data-te-pid="${activeEl.dataset.tePid}"][data-te-pfield="${activeEl.dataset.tePfield}"]`;
      } else if (activeEl.dataset?.mcField) {
        stageFocusSel = `[data-mc-field="${activeEl.dataset.mcField}"]`;
      }
    }
    const stageSelStart = stageFocusSel ? activeEl.selectionStart : null;
    const stageSelEnd = stageFocusSel ? activeEl.selectionEnd : null;
    renderStageScreens(dom.stageScreen, store);
    if (stageFocusSel && dom.stageScreen) {
      const nextEl = dom.stageScreen.querySelector(stageFocusSel);
      if (nextEl) {
        nextEl.focus();
        if (typeof stageSelStart === 'number' && typeof nextEl.setSelectionRange === 'function') {
          try { nextEl.setSelectionRange(stageSelStart, stageSelEnd ?? stageSelStart); } catch {}
        }
      }
    }

    const preserveAttr =
      activeEl?.matches?.('[data-training-search]')
        ? '[data-training-search]'
        : activeEl?.matches?.('[data-training-session-name]')
          ? '[data-training-session-name]'
          : null;
    const selStart = preserveAttr ? activeEl.selectionStart : null;
    const selEnd = preserveAttr ? activeEl.selectionEnd : null;
    renderTrainingModal(dom.trainingModal, store);
    if (preserveAttr && dom.trainingModal) {
      const nextInput = dom.trainingModal.querySelector(preserveAttr);
      if (nextInput) {
        nextInput.focus();
        if (typeof selStart === 'number' && typeof nextInput.setSelectionRange === 'function') {
          try { nextInput.setSelectionRange(selStart, selEnd ?? selStart); } catch {}
        }
      }
    }
    if (stageBlocking) {
      if (dom.launchPicker) {
        dom.launchPicker.hidden = true;
        dom.launchPicker.innerHTML = '';
      }
    } else {
      renderLaunchPickerModal(dom.launchPicker, store);
    }
    renderPartsOverviewModal(dom.partsOverview, store);
    renderMatchSetupWizard(dom.setupWizard, store);
    renderGestureGuideModal(dom.gestureGuide, store);
  }

  evaluateVoiceAlerts(store, voiceCoach, reason);
}

store.subscribe((_, reason) => render(reason));

// Swipe-to-cancel on Mic tap-to-talk button (fire cancel AT MOST once per gesture)
// + Symmetric edge-swipe drawers: left (<=32px, dx >= 40px) & right (>=w-32px, dx <= -40px)
let edgeSwipe = null;
let lastHandleCriticalKey = '';

document.addEventListener('pointerdown', (e) => {
  const micBtn = e.target.closest('[data-voice-tap="true"]');
  if (micBtn) {
    micSwipeState = { pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, cancelled: false };
    return;
  }

  // Block edge-swipe when modals/drawers/staged screens are active
  if (
    store.state.ui.explainMode ||
    store.isBlockingStageScreenOpen() ||
    store.state.mode === 'config' ||
    store.state.ui.activeDrawer ||
    store.state.ui.setupWizard ||
    store.state.ui.gestureGuideOpen ||
    store.state.ui.partsOverviewOpen ||
    store.state.ui.partsQuickOpen ||
    store.state.ui.lockerBriefingOpen ||
    store.state.ui.trainingOpen ||
    store.state.ui.launchPickerOpen ||
    lineupVideoModal?.isOpen
  ) {
    return;
  }

  const leftOpen = Boolean(store.state.ui.leftRailOpen);
  const rightOpen = Boolean(store.state.ui.rightRailOpen);
  if (leftOpen && e.target.closest('#rail-left')) {
    edgeSwipe = { pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, mode: 'closeLeft', done: false };
    return;
  }
  if (rightOpen && e.target.closest('#rail-right')) {
    edgeSwipe = { pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, mode: 'closeRight', done: false };
    return;
  }
  if (leftOpen || rightOpen) return;

  if (e.target.closest('header, footer, .ctx-pop, .play-editor-bar, .pitch-corner-btn, .quick-undo-pill, .break-card, .tr-pill, [data-bench-player-id], .notes-card, .toast-item, .pitch-token, .vec-node')) {
    return;
  }
  if (e.clientX <= 32) {
    edgeSwipe = { pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, mode: 'openLeft', done: false };
  } else if (e.clientX >= window.innerWidth - 32) {
    edgeSwipe = { pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, mode: 'openRight', done: false };
  }
});
document.addEventListener('pointermove', (e) => {
  if (micSwipeState && e.pointerId === micSwipeState.pointerId && !micSwipeState.cancelled) {
    if (Math.hypot(e.clientX - micSwipeState.x0, e.clientY - micSwipeState.y0) > 28) {
      micSwipeState.cancelled = true;
      voiceCommands.cancel();
    }
  }

  if (edgeSwipe && e.pointerId === edgeSwipe.pointerId && !edgeSwipe.done) {
    const dx = e.clientX - edgeSwipe.x0;
    const dy = e.clientY - edgeSwipe.y0;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (edgeSwipe.mode === 'openLeft' && dx >= 40) {
        edgeSwipe.done = true;
        store.setLeftRailOpen(true);
      } else if (edgeSwipe.mode === 'closeLeft' && dx <= -40) {
        edgeSwipe.done = true;
        store.setLeftRailOpen(false);
      } else if (edgeSwipe.mode === 'openRight' && dx <= -40) {
        edgeSwipe.done = true;
        store.setRightRailOpen(true);
      } else if (edgeSwipe.mode === 'closeRight' && dx >= 40) {
        edgeSwipe.done = true;
        store.setRightRailOpen(false);
      }
    }
  }
});
document.addEventListener('pointerup', (e) => {
  if (edgeSwipe && e.pointerId === edgeSwipe.pointerId) {
    edgeSwipe = null;
  }
  if (!micSwipeState || e.pointerId !== micSwipeState.pointerId) return;
  const wasCancelled = micSwipeState.cancelled;
  micSwipeState = null;
  if (wasCancelled) {
    e.preventDefault();
    e.stopPropagation();
  }
});
document.addEventListener('pointercancel', (e) => {
  if (edgeSwipe && e.pointerId === edgeSwipe.pointerId) {
    edgeSwipe = null;
  }
});

// Close side drawers on tap outside (backdrop only — never interferes with Undo toast or pitch hit-testing when closed)
if (dom.railLeftBackdrop) {
  dom.railLeftBackdrop.addEventListener('click', (e) => {
    e.stopPropagation();
    store.setLeftRailOpen(false);
  });
}
if (dom.railRightBackdrop) {
  dom.railRightBackdrop.addEventListener('click', (e) => {
    e.stopPropagation();
    store.setRightRailOpen(false);
  });
}

// ---- Delegated Click Actions (Single Source of Truth) ----
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const act = el.dataset.action;

  // Left & Right Edge-Swipe Drawer controls
  if (act === 'railLeft:open') { store.setLeftRailOpen(true); return; }
  if (act === 'railLeft:close') { store.setLeftRailOpen(false); return; }
  if (act === 'railRight:open') { store.setRightRailOpen(true); return; }
  if (act === 'railRight:close') { store.setRightRailOpen(false); return; }

  // Navigation / Mode Badge
  if (act === 'sw:update') {
    if (waitingSwWorker) {
      waitingSwWorker.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
    return;
  }
  if (act.startsWith('mode:badge:')) {
    stopPlayAnim();
    const rawB = act.slice(11);
    const maxP = store.getPeriodCount();
    const b = ['1', '2', '3', '4'].includes(rawB) ? String(Math.min(maxP, Number(rawB))) : rawB;
    let resetClock = false;
    if (['1', '2', '3', '4'].includes(b)) {
      const targetP = Number(b);
      const curP = store.state.match.clock?.period || 1;
      const elapsed = store.getLiveElapsedSec();
      const running = Boolean(store.state.match.clock?.running);
      if (targetP !== curP && (elapsed > 0 || running)) {
        resetClock = window.confirm(
          `¿Cambiar a Parte ${targetP}?\nAceptar: reiniciar reloj a 00:00.\nCancelar: mantener el reloj actual.`
        );
        clearPeriodEndBanner();
      } else if (targetP !== curP) {
        clearPeriodEndBanner();
      }
    }
    store.setModeByBadge(b, { resetClock });
    toast(`Parte ${store.getBoardModeBadge()}${resetClock ? ' (00:00)' : ''}`);
    return;
  }
  if (act === 'bench:cancel') {
    store.state.ui.benchSwapPlayerId = null;
    store.notify('bench', false);
    toast('Cambio cancelado');
    return;
  }
  if (act === 'mode:config') { stopPlayAnim(); store.setMode('config'); return; }
  if (act === 'config:close') { store.closeConfig(); return; }
  if (act.startsWith('config:tab:')) { store.setConfigTab(act.slice(11)); return; }
  if (act.startsWith('mode:')) { stopPlayAnim(); store.state.ui.activeDrawer = null; store.setMode(act.slice(5)); return; }

  // Match Archive & History
  if (act === 'match:archive') {
    try {
      const report = await store.archiveCurrentMatch();
      store.setConfigTab('history');
      toast(`Acta archivada (${report.isTestMatch ? 'TEST' : 'OFICIAL'})`);
    } catch (err) {
      toast(`Error al archivar: ${err?.message || 'desconocido'}`);
    }
    return;
  }
  if (act.startsWith('history:delete:')) {
    await store.deleteArchivedMatch(act.slice(15));
    toast('Acta eliminada');
    return;
  }

  // Interactive P1-P4 Matrix
  if (act.startsWith('matrix:togglePart:')) {
    const parts = act.split(':');
    const res = store.togglePlayerInPart(parts[2], Number(parts[3]));
    if (res === 'full') toast('Parte completa (7 titulares)');
    return;
  }

  // Opt-in Supabase Sync
  if (act === 'sync:pushAll') {
    supabaseAdapter.updateConfig(store.state.syncConfig);
    if (!supabaseAdapter.enabled) {
      toast('Activa Sync Nube y rellena URL, Anon Key y Team ID');
      return;
    }
    try {
      const [plRes, , pbRes] = await Promise.all([
        supabaseAdapter.pushPlayers(store.state.match.players),
        supabaseAdapter.pushMatch(store.state.match),
        supabaseAdapter.pushPlaybook(store.state.playbook),
      ]);
      toast(`Sync OK (${plRes.count} jug. · ${pbRes.count} jugadas)`);
    } catch (err) {
      toast(err.message || 'Error al subir a Supabase');
    }
    return;
  }
  if (act === 'sync:pullPlayers') {
    supabaseAdapter.updateConfig(store.state.syncConfig);
    if (!supabaseAdapter.enabled) {
      toast('Activa Sync Nube y rellena URL, Anon Key y Team ID');
      return;
    }
    try {
      const remotePlayers = await supabaseAdapter.pullPlayers();
      if (!remotePlayers.length) {
        toast('Sin jugadores remotos para este equipo');
        return;
      }
      const count = await store.importPlayersJSON(JSON.stringify({ players: remotePlayers }));
      toast(`Plantilla descargada (${count} jugadores)`);
    } catch (err) {
      toast(err.message || 'Error al bajar plantilla');
    }
    return;
  }

  // Reset & Test 90s Simulation
  if (act === 'match:newReset') {
    stopPlayAnim();
    clearPeriodEndBanner();
    const keepRival = store.state.ui.keepRivalOnReset !== false;
    try {
      await store.resetMatch({ keepRival });
      store.closeConfig();
      toast(keepRival ? 'Nuevo partido listo (rival conservado)' : 'Nuevo partido listo (cero ruido)');
    } catch (err) {
      toast(`Error al reiniciar partido: ${err?.message || 'desconocido'}`);
    }
    return;
  }
  if (act === 'match:loadTest90') {
    if (store.hasUnsavedMatchChanges()) {
      const ok = window.confirm('Hay cambios activos (trazos, tarjetas, cambios, notas o cronómetro). ¿Cargar igualmente la Simulación Test 4 × 90 s?');
      if (!ok) return;
    }
    stopPlayAnim();
    clearPeriodEndBanner();
    try {
      await store.loadTestSimulation90();
      store.closeConfig();
      toast('Simulación 4 × 90 s cargada en Parte 1');
      voiceCoach.say(speechTemplates.testMode90(), { priority: 'high' });
    } catch (err) {
      toast(`Error cargando simulación: ${err?.message || 'desconocido'}`);
    }
    return;
  }
  if (act.startsWith('clock:preset:')) {
    const [, , secStr, testFlag] = act.split(':');
    const sec = Number(secStr);
    const isTest = testFlag === '1';
    store.setPeriodDuration(sec, { testMode: isTest });
    toast(`Duración parte: ${sec < 60 ? `${sec}s` : `${Math.round((sec / 60) * 10) / 10} min`}${isTest ? ' (TEST)' : ''}`);
    return;
  }
  if (act.startsWith('format:preset:')) {
    const presetId = act.slice(14);
    const applied = store.applyMatchFormatPreset(presetId);
    if (applied) {
      clearPeriodEndBanner();
      const durLbl = applied.periodDurationSec < 60
        ? `${applied.periodDurationSec}s`
        : `${Math.round((applied.periodDurationSec / 60) * 10) / 10} min`;
      toast(`Formato ${store.state.match.competitionRules?.name || presetId}: ${applied.periodCount}×${durLbl}`);
    }
    return;
  }
  if (act.startsWith('format:periods:')) {
    const n = Number(act.slice(15));
    const res = store.updateMatchFormatOverrides({ periodCount: n });
    if (res) {
      clearPeriodEndBanner();
      toast(`Partido configurado a ${res.periodCount} ${res.periodCount === 1 ? 'parte' : 'partes'}`);
    }
    return;
  }
  if (act.startsWith('format:minPeriods:')) {
    const n = Number(act.slice(18));
    const res = store.updateMatchFormatOverrides({ minPeriodsPerPlayer: n });
    if (res) {
      toast(res.minPeriodsPerPlayer === 0 ? 'Mínimo por jugador: libre (0)' : `Mínimo por jugador: ${res.minPeriodsPerPlayer} ${res.minPeriodsPerPlayer === 1 ? 'parte' : 'partes'}`);
    }
    return;
  }
  if (act.startsWith('format:changes:')) {
    const mode = act.slice(15);
    const res = store.updateMatchFormatOverrides({ changesMode: mode });
    if (res) {
      const lbls = { normativa: 'Normativa', libres: 'Libres', ventana: 'Ventana' };
      toast(`Modo de cambios: ${lbls[res.changesMode] || res.changesMode}`);
    }
    return;
  }

  // Automations (Apply / Dismiss)
  if (act.startsWith('sug:apply:')) {
    const id = act.slice(10);
    const sug = store.getActiveAutomations().find((s) => s.id === id);
    if (sug && store.applySuggestion(sug)) {
      toast(`Aplicado: ${sug.headline}`);
    }
    return;
  }
  if (act.startsWith('sug:dismiss:')) {
    const id = act.slice(12);
    const sug = store.getActiveAutomations().find((s) => s.id === id);
    if (sug && store.dismissSuggestion(sug)) {
      toast('Sugerencia descartada');
    }
    return;
  }

  const collectPlayerEditorPatch = (pid) => {
    if (!pid || typeof document === 'undefined') return null;
    const editorEl = document.querySelector(`[data-player-editor-id="${pid}"]`);
    if (!editorEl) return null;
    const patch = {};
    editorEl.querySelectorAll('[data-pedit-field]').forEach((inp) => {
      const f = inp.dataset.peditField;
      if (f === 'dorsal') patch.dorsal = Number(inp.value) || 1;
      else if (f === 'aliases') patch.aliases = inp.value.split(',').map((a) => a.trim()).filter(Boolean);
      else if (f === 'name') {
        const clean = inp.value.trim();
        if (clean) patch.name = clean;
      } else {
        patch[f] = inp.value;
      }
    });
    const skills = {};
    let hasSkill = false;
    editorEl.querySelectorAll('[data-pskill-key]').forEach((inp) => {
      skills[inp.dataset.pskillKey] = Math.max(1, Math.min(5, Math.round(Number(inp.value) || 3)));
      hasSkill = true;
    });
    if (hasSkill) patch.skills = skills;
    const availInp = editorEl.querySelector('[data-pavail-id]');
    if (availInp) {
      patch.available = Boolean(availInp.checked);
      const curPl = store.getPlayerById(pid);
      if (availInp.checked && curPl?.status === 'injured') {
        patch.status = 'available';
      } else if (!availInp.checked && curPl?.status === 'available') {
        patch.status = 'injured';
      }
    }
    return patch;
  };

  // Player inline editor & JSON I/O
  if (act.startsWith('player:save:')) {
    const pid = act.slice(12);
    const patch = collectPlayerEditorPatch(pid);
    await store.saveAndClosePlayerEditor(pid, patch);
    toast('Cambios del jugador guardados');
    return;
  }
  if (act.startsWith('player:edit:')) {
    const pid = act.slice(12);
    const prevId = store.state.ui.editingPlayerId;
    if (prevId === pid) {
      const patch = collectPlayerEditorPatch(pid);
      await store.saveAndClosePlayerEditor(pid, patch);
      return;
    }
    if (prevId) {
      await store.saveAndClosePlayerEditor(prevId, collectPlayerEditorPatch(prevId));
    }
    store.state.ui.editingPlayerId = pid;
    store.notify('drawer', false);
    return;
  }
  if (act.startsWith('player:toggleSec:')) {
    const parts = act.split(':');
    store.togglePlayerSecondaryPos(parts[2], parts[3]);
    return;
  }
  if (act === 'players:applyOfficialProfiles') {
    const res = await store.applyOfficialProfilesPreservingDorsals();
    toast(`Perfiles oficiales aplicados (${res.updatedCount} jugadores · dorsales mantenidos)`);
    return;
  }
  if (act === 'players:syncOfficial' || act === 'players:restoreSeed') {
    const count = await store.syncOfficialSeedPlayers();
    toast(`Plantilla oficial sincronizada (${count} jugadores · web y acta)`);
    return;
  }
  if (act === 'players:exportJson') {
    downloadJsonFile('terrassa-f7-plantilla.json', store.exportPlayersJSON());
    toast('Plantilla JSON exportada');
    return;
  }
  if (act === 'players:copyJson') {
    await copyTextSafe(store.exportPlayersJSON(), 'Plantilla JSON copiada');
    return;
  }

  // Rival JSON I/O
  if (act === 'rival:exportJson') {
    downloadJsonFile(`rival-${store.state.match.rival.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`, store.exportRivalJSON());
    toast('Rival JSON exportado');
    return;
  }
  if (act === 'rival:copyJson') {
    await copyTextSafe(store.exportRivalJSON(), 'Rival JSON copiado');
    return;
  }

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
  if (act === 'screen:toggleLock' || act === 'quick:lock') {
    store.toggleScreenLocked();
    toast(store.state.ui.screenLocked ? 'Pizarra bloqueada (anti-arrastre)' : 'Pizarra desbloqueada');
    return;
  }
  if (act === 'quick:clear') {
    if (store.state.ui.screenLocked) {
      toast('Desbloquea la pizarra para limpiar trazos');
      return;
    }
    const cleared = store.clearAnnotations();
    toast(cleared > 0 ? `Trazos limpiados (${cleared}) · puedes Deshacer` : 'Sin trazos que limpiar');
    return;
  }

  // Notes (180° rotated panel)
  if (act === 'notes:toggle' || act.startsWith('notes:toggle:')) {
    store.toggleNotesOpen();
    if (store.state.ui.notesOpen) store.setLeftRailOpen(false);
    return;
  }
  if (act === 'notes:close') {
    store.setNotesOpen(false);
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

  // Playbook steps
  if (act === 'step:prev') { stopPlayAnim(); store.prevPlayStep(); return; }
  if (act === 'step:next') { stopPlayAnim(); store.nextPlayStep(); return; }

  // Voice controls
  if (act === 'voice:cycle' || act === 'voice:quickCycle') {
    const order = ['all', 'alerts', 'off'];
    const cur = store.state.voice.mode || 'alerts';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    store.setVoiceMode(next);
    toast(`Voz: ${next === 'all' ? 'Activo' : next === 'alerts' ? 'Alertas' : 'Silencio'}`);
    return;
  }
  if (act.startsWith('voice:mode:')) {
    const next = act.slice(11);
    store.setVoiceMode(next);
    toast(`Voz: ${next === 'all' ? 'Activo' : next === 'alerts' ? 'Alertas' : 'Silencio'}`);
    return;
  }
  if (act === 'voice:toggleMuteExplain') {
    store.toggleVoiceMuteInExplain();
    return;
  }
  if (act.startsWith('voice:rate:')) {
    const r = Number(act.slice(11));
    store.setVoiceRate(r);
    toast(`Velocidad de voz: ${r <= 0.9 ? 'Lenta' : r >= 1.05 ? 'Ágil' : 'Natural'}`);
    return;
  }
  if (act === 'voice:test') {
    voiceCoach.say('Hola míster. Prueba de voz del asistente Terrassa Fútbol siete.', { priority: 'query', force: true });
    toast('Reproduciendo prueba de voz…');
    return;
  }
  if (act.startsWith('p4win:frac:')) {
    const fr = Number(act.slice(11));
    store.setP4SubWindowConfig({ fraction: fr });
    toast(`Ventana cambios P4 al ${Math.round(fr * 100)}%`);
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

  // Board / Timer & History
  if (act === 'board:clearAll') {
    stopPlayAnim();
    store.clearBoardToLocalOnly();
    toast('Pizarra limpia · solo jugadores locales (Deshacer disponible)', { durationMs: 3200 });
    return;
  }
  if (act === 'timer:toggle') { store.toggleTimer(); return; }
  if (act === 'timer:reset') {
    const liveSec = store.getLiveElapsedSec();
    const running = Boolean(store.state.match.clock?.running);
    if (liveSec <= 0 && !running) {
      toast('El reloj ya está en 00:00');
      return;
    }
    if (!store.isClockResetArmed()) {
      store.armClockReset(Date.now(), 3500);
      toast('Pulsa otra vez Reiniciar para confirmar (3 s)', { durationMs: 3200 });
      if (clockResetArmTimer) window.clearTimeout(clockResetArmTimer);
      clockResetArmTimer = window.setTimeout(() => {
        clockResetArmTimer = null;
        store.clearClockResetArm();
      }, 3600);
      return;
    }
    if (clockResetArmTimer) {
      window.clearTimeout(clockResetArmTimer);
      clockResetArmTimer = null;
    }
    const prevClock = store.resetTimer();
    toast('Reloj reiniciado a 00:00', {
      durationMs: 5000,
      undoAction: () => {
        store.restoreClockSnapshot(prevClock);
        toast('Reloj restaurado');
      },
    });
    return;
  }
  if (act === 'period:end') {
    const res = store.endPeriod();
    clearPeriodEndBanner();
    toast(res.isFinal ? 'Partido finalizado' : `Parte ${res.period} cerrada · P${res.nextPeriod} lista`);
    return;
  }
  if (act === 'quick:undo') {
    if (store.undo()) toast('Acción deshecha');
    return;
  }
  if (act === 'pitchSwap:cancel') {
    store.cancelPitchSwap();
    toast('Permuta cancelada');
    return;
  }
  if (act === 'wizard:open') {
    stopPlayAnim();
    store.openSetupWizard(1);
    return;
  }
  if (act === 'wizard:close') {
    store.closeSetupWizard();
    return;
  }
  if (act.startsWith('wizard:step:')) {
    store.setSetupWizardStep(Number(act.slice(12)));
    return;
  }
  if (act.startsWith('wizard:toggleAttend:')) {
    store.togglePlayerAttendance(act.slice(20));
    return;
  }
  if (act === 'wizard:allPresent') {
    store.setAllPlayersPresent();
    toast('Todos marcados como presentes');
    return;
  }
  if (act === 'wizard:autoGenerate') {
    const res = store.autoGenerateAllParts();
    const pc = store.getPeriodCount();
    const lbl = pc === 1 ? 'Parte 1 generada' : `Partes 1–${pc} generadas`;
    toast(res.warnings.length ? `Generado (${res.warnings.length} avisos)` : lbl);
    return;
  }
  if (act === 'wizard:finish') {
    clearPeriodEndBanner();
    const res = store.finishSetupWizard({ autoGenerate: true, startInPart1: true });
    toast(`Partido listo · ${res.availableCount} convocados · Parte 1 preparada`);
    return;
  }
  if (act === 'guide:open') {
    stopPlayAnim();
    store.openGestureGuide(0);
    return;
  }
  if (act === 'guide:close') {
    store.closeGestureGuide({ markSeen: true });
    return;
  }
  if (act.startsWith('guide:step:')) {
    store.setGestureGuideStep(Number(act.slice(11)));
    return;
  }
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
      const hasStreak = store.getActiveAutomations().some((a) => a.trigger === 'conceded_streak');
      const rec = computeStrategyRecommendation({
        scores: store.getTotalScores(),
        mode: state.mode,
        timerSeconds: store.getLiveElapsedSec(),
        rival: state.match.rival,
        objective: state.match.objective,
        activeFormation: store.getActiveBoard().formationId,
        warningsCount: store.getWarnings().length,
        playbook: state.playbook,
        concededStreak: hasStreak,
        periodCount: store.getPeriodCount(),
      });
      store.applyStrategyPayload(rec.applyPayload);
      store.recordTelemetry({ trigger: 'strategy:manual', priority: 'high', outcome: 'applied' });
      store.setDrawer(null);
      toast('Estrategia aplicada a la pizarra');
    });
    return;
  }

  // Formations & Rival (each rival change triggers a reactive analysis in ASSISTANT)
  const toastRivalAnalysis = () => {
    const autos = store.getActiveAutomations();
    const hasCritical = autos.some((a) => a.priority === 'critical');
    if (hasCritical) return;
    const p = store.state.ui.lastRivalAnalysis?.proposal;
    if (p) {
      toast(`${p.headline} · ${p.actionLabel}`, { durationMs: 3000 });
      if (store.state.voice.mode === 'all') {
        voiceCoach.say(p.speech, { priority: 'soft', key: `rival_${p.changeLabel || 'chg'}` });
      }
    }
  };
  if (act.startsWith('formation:')) { store.applyFormation(act.slice(10)); toast(`Sistema ${act.slice(10)}`); return; }
  if (act.startsWith('rival:formation:')) { store.setRivalFormation(act.slice(16)); toastRivalAnalysis(); return; }
  if (act === 'rival:flip') { store.flipRivalOrientation(); toastRivalAnalysis(); return; }
  if (act.startsWith('rival:style:')) {
    const [, , group, val] = act.split(':');
    store.updateRivalStyle({ [group]: val });
    toastRivalAnalysis();
    return;
  }
  if (act.startsWith('rival:toggleThreat:')) { store.toggleRivalThreat(act.slice(19)); toastRivalAnalysis(); return; }
  if (act.startsWith('rival:threatTag:')) {
    const parts = act.split(':');
    store.toggleRivalThreatTag(parts[2], parts.slice(3).join(':'));
    toastRivalAnalysis();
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
    store.setLeftRailOpen(false);
    return;
  }

  // Vectors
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

  // Break Assistant (descanso entre partes + Charla de 60 s)
  if (act === 'break:toggle') { store.toggleBreakTimer(); return; }
  if (act === 'break:dismiss') { store.dismissBreakTimer(); return; }
  if (act === 'break:toggleBriefing') { store.toggleBreakBriefingCard(); return; }
  if (act === 'break:speakBriefing') {
    const briefing = store.getHalfTimeBriefing();
    if (briefing?.spokenScript) {
      if (!voiceCoach.supported) {
        toast('Lectura por voz no disponible en este navegador', { durationMs: 2200 });
      } else {
        voiceCoach.say(briefing.spokenScript, { priority: 'query', force: true });
        toast(`Leyendo charla descanso · P${briefing.nextPeriod}`, { durationMs: 2200 });
      }
    }
    return;
  }
  if (act.startsWith('break:loadPlay:')) {
    const playId = act.slice(15);
    store.toggleBreakBriefingCard(false);
    const res = store.applyPlayToActiveBoard(playId, 0);
    if (res?.play) {
      toast(`Jugada ${res.play.code} cargada y adaptada a los 7`);
    }
    return;
  }
  if (act.startsWith('break:preset:')) {
    const sec = Number(act.slice(13));
    store.setBreakTimerDuration(sec);
    toast(`Descanso ajustado a ${Math.round(sec / 60)} min`);
    return;
  }
  if (act === 'break:applySubs') {
    const nextP = store.state.ui.breakTimer?.nextPeriod || store.state.match.clock?.period || 1;
    const count = store.applyBreakPendingSubs();
    if (count > 0) {
      toast(`${count} cambio${count > 1 ? 's' : ''} aplicado${count > 1 ? 's' : ''} a P${nextP}`, {
        undoAction: () => {
          store.undo();
          toast('Cambios del descanso deshechos');
        },
      });
    } else {
      toast('Sin cambios pendientes para aplicar');
    }
    return;
  }
  if (act === 'break:startNext') {
    const bt = store.state.ui.breakTimer;
    const nextP = bt?.nextPeriod || store.state.match.clock?.period || 1;
    clearPeriodEndBanner();
    store.startPeriod(nextP);
    toast(`Parte ${nextP} iniciada`);
    voiceCoach.say(`Inicia la parte ${nextP}.`, { priority: 'high', key: `start_p_${nextP}` });
    return;
  }

  // Tokens / Popovers / Player Status / Blue Card
  if (act === 'popover:close') { store.clearSelection(); return; }
  if (act.startsWith('token:quickGoal:')) {
    const pid = act.slice(16);
    const res = store.addGoal({ team: 'home', playerId: pid });
    store.clearSelection();
    if (res?.goal) {
      toast(`⚽ Gol de ${res.goal.playerName} (${res.goal.minute}')`, {
        durationMs: 4200,
        undoAction: () => {
          store.removeGoal(res.partId, res.goal.id);
          toast('Gol anulado');
        },
      });
    }
    return;
  }
  if (act.startsWith('token:quickSub:')) {
    const parts = act.split(':');
    const tokenId = parts[2];
    const inPlayerId = parts[3];
    if (PART_IDS.includes(store.state.mode)) {
      const res = store.handleHomeTokenSwap(tokenId, inPlayerId);
      if (res) {
        toast(res.mode === 'live' ? `Entra ${res.playerName}` : `Programado descanso: ${res.playerName}`, {
          undoAction: () => {
            store.undo();
            toast('Cambio deshecho');
          },
        });
      }
    } else {
      const tok = (store.getActiveBoard().homeTokens || []).find((t) => t.id === tokenId);
      if (tok) {
        store.pushHistory();
        tok.playerId = inPlayerId;
        store.clearSelection();
        store.notify('swap');
        toast(`Cambio en pizarra: ${store.getPlayerById(inPlayerId)?.name || ''}`, {
          undoAction: () => {
            store.undo();
            toast('Cambio deshecho');
          },
        });
      }
    }
    return;
  }
  if (act.startsWith('token:startSwap:')) {
    const tokenId = act.slice(16);
    if (store.startPitchSwap(tokenId)) {
      toast('Toca otro titular para permutar posiciones');
    }
    return;
  }
  if (act.startsWith('token:delete:')) { store.deleteToken(act.slice(13)); toast('Ficha eliminada'); return; }
  if (act.startsWith('bench:select:')) {
    const pid = act.slice(13);
    if (benchDrag.consumeSuppressedClick(pid)) return;
    store.selectBenchPlayer(pid);
    return;
  }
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
    if (st !== 'blue_card' && st !== 'injured') toast('Estado actualizado');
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
  if (act === 'drawer:close') {
    if (store.state.ui.editingPlayerId) {
      const openPid = store.state.ui.editingPlayerId;
      await store.saveAndClosePlayerEditor(openPid, collectPlayerEditorPatch(openPid));
    }
    store.setDrawer(null);
    return;
  }
  if (act.startsWith('drawer:')) { store.setDrawer(act.slice(7)); return; }

  // Lineup Engine & Competition Rules
  if (act === 'lineup:autoAll') {
    const res = store.autoGenerateAllParts();
    const pc = store.getPeriodCount();
    const lbl = pc === 1 ? 'Parte 1 autogenerada' : `Partes 1–${pc} autogeneradas`;
    toast(res.warnings.length ? `Generado (${res.warnings.length} avisos)` : lbl);
    return;
  }
  if (act.startsWith('rules:profile:')) {
    store.selectCompetitionProfile(act.slice(14));
    toast('Perfil de competición aplicado');
    return;
  }

  // Half-pitch zoom & tactical zones (v2.5)
  if (act === 'pitch:cycleZoom') {
    const z = store.cyclePitchZoom();
    toast(z === 'attack' ? 'Zoom: ½ Ataque' : z === 'defense' ? 'Zoom: ½ Defensa' : 'Vista: Campo completo');
    return;
  }
  if (act.startsWith('zone:label:')) {
    store.state.ui.zoneLabel = act.slice(11);
    store.notify('playEditor', false);
    return;
  }
  if (act === 'zone:toggleShape') {
    store.state.ui.zoneShape = store.state.ui.zoneShape === 'ellipse' ? 'rect' : 'ellipse';
    store.notify('playEditor', false);
    return;
  }
  if (act === 'zone:clear') {
    store.clearZones();
    toast('Zonas limpiadas');
    return;
  }

  // Playbook filters, search, match plan, editor, adaptation, mirror, playback, guided briefing, role sheet, ABP scenes & seed restore
  if (act.startsWith('play:filter:')) { store.setPlaybookFilter(act.slice(12)); return; }
  if (act === 'play:clearSearch') { store.setPlaybookSearch(''); return; }
  if (act.startsWith('play:plan:')) {
    const added = store.toggleMatchPlanPlay(act.slice(10));
    toast(added ? 'Fijada en el Plan de partido' : 'Quitada del Plan de partido');
    return;
  }
  if (act === 'play:restoreSeeds') {
    const count = store.restoreSeedPlaybook();
    toast(`26 ejemplos restaurados (${count} jugadas en biblioteca)`);
    return;
  }
  if (act.startsWith('abp:scene:')) {
    stopPlayAnim();
    stopGuidedBriefing();
    const tpl = store.applyAbpSceneTemplate(act.slice(10));
    if (tpl) {
      toast(`Escenario ${tpl.label} listo · dibuja trazos o guarda como jugada`, {
        durationMs: 3200,
        undoAction: () => {
          store.undo();
          toast('Escenario deshecho');
        },
      });
    }
    return;
  }
  if (act === 'play:mirror') {
    const res = store.toggleActivePlayMirror();
    if (res) {
      toast(res.scope === 'play'
        ? (res.mirrored ? 'Jugada invertida en espejo (⇄)' : 'Orientación original restaurada')
        : 'Pizarra invertida en espejo (⇄)'
      );
    }
    return;
  }
  if (act === 'play:toggleRolesCard') {
    store.toggleActivePlayRolesCard();
    return;
  }
  if (act === 'play:toggleGuided') {
    if (store.state.ui.guidedBriefingActive) {
      stopGuidedBriefing();
      toast('Charla guiada detenida', { durationMs: 1400 });
      return;
    }
    const activeId = store.state.ui.activePlaybookId || store.state.ui.editingPlayId;
    if (activeId && startGuidedBriefing(activeId)) {
      toast('Charla guiada iniciada · animación y voz paso a paso', { durationMs: 2200 });
    }
    return;
  }
  if (act === 'play:toggleAnim') {
    if (store.state.ui.guidedBriefingActive) stopGuidedBriefing();
    if (playAnimTimer || store.state.ui.playAnimPlaying) {
      stopPlayAnim();
      toast('Reproducción detenida');
      return;
    }
    const activeId = store.state.ui.activePlaybookId || store.state.ui.editingPlayId;
    if (activeId && startPlayAnim(activeId, { forceLoop: Boolean(store.state.ui.explainMode), fromStart: true })) {
      const sp = store.state.ui.playAnimSpeed === 0.7 ? '0.7×' : '1×';
      toast(`Reproduciendo (${sp}${store.state.ui.playAnimLoop || store.state.ui.explainMode ? ' · ∞' : ''})`, { durationMs: 1400 });
    }
    return;
  }
  if (act === 'play:toggleLoop') {
    const on = store.togglePlayAnimLoop();
    toast(on ? 'Bucle activado (∞)' : 'Bucle desactivado');
    return;
  }
  if (act === 'play:toggleSpeed') {
    const sp = store.togglePlayAnimSpeed();
    if (playAnimTimer && store.state.ui.activePlaybookId) {
      startPlayAnim(store.state.ui.activePlaybookId, {
        forceLoop: Boolean(store.state.ui.explainMode),
        fromStart: false,
      });
    }
    toast(sp === 0.7 ? 'Velocidad lenta (0.7×)' : 'Velocidad normal (1×)');
    return;
  }
  if (act === 'play:readapt') {
    const res = store.readaptActivePlayToCurrentStarters();
    if (res) {
      const warn = res.resolved?.warnings?.[0];
      toast(warn ? `${res.play.code} adaptado · ${warn}` : `${res.play.code}: roles re-adaptados a los 7`, { durationMs: warn ? 3600 : 2400 });
    }
    return;
  }
  if (act.startsWith('play:toggleLock:')) {
    const [, , playId, role, playerId] = act.split(':');
    const res = store.togglePlayRoleLock(playId, role, playerId);
    if (res) toast(res.locked ? `Rol ${role} fijado 🔒` : `Rol ${role} en automático`);
    return;
  }
  if (act.startsWith('play:clearLocks:')) {
    store.clearPlayRoleLocks(act.slice(16));
    toast('Bloqueos de rol eliminados');
    return;
  }
  if (act === 'play:speakActive') {
    if (store.state.ui.guidedBriefingActive) stopGuidedBriefing({ stopVoice: false });
    const activeId = store.state.ui.activePlaybookId || store.state.ui.editingPlayId;
    if (activeId) toggleSpeakPlay(activeId);
    return;
  }
  if (act.startsWith('play:speak:')) {
    if (store.state.ui.guidedBriefingActive) stopGuidedBriefing({ stopVoice: false });
    toggleSpeakPlay(act.slice(11));
    return;
  }
  if (act === 'play:clearActive') {
    stopPlayAnim();
    stopGuidedBriefing();
    if (store.state.ui.speakingPlayId) {
      voiceCoach.stopAll();
      store.state.ui.speakingPlayId = null;
    }
    store.state.ui.activePlaybookId = null;
    store.state.ui.activeStepIndex = 0;
    store.state.ui.activePlayAssignments = [];
    store.state.ui.activePlayMirrored = false;
    store.state.ui.activePlayRolesCardOpen = false;
    store.notify('playEditor', false);
    return;
  }
  if (act.startsWith('play:edit:')) {
    stopPlayAnim();
    stopGuidedBriefing();
    const play = store.startEditingPlay(act.slice(10), 0);
    if (play) toast(`Editando ${play.code} · mueve fichas/trazos y pulsa Guardar paso`);
    return;
  }
  if (act.startsWith('play:clone:')) {
    const copy = store.clonePlay(act.slice(11));
    if (copy) toast(`Clonada: ${copy.code}`);
    return;
  }
  if (act === 'pe:prevStep' || act === 'pe:nextStep') {
    stopPlayAnim();
    const play = store.state.playbook.find((p) => p.id === store.state.ui.editingPlayId);
    if (!play) return;
    const total = play.steps.length;
    const cur = store.state.ui.editingPlayStep || 0;
    const next = act === 'pe:prevStep' ? (cur - 1 + total) % total : (cur + 1) % total;
    store.state.ui.editingPlayStep = next;
    store.applyPlayToActiveBoard(play.id, next);
    store.notify('playEditor', false);
    return;
  }
  if (act === 'pe:saveStep') {
    const pid = store.state.ui.editingPlayId;
    const idx = store.state.ui.editingPlayStep || 0;
    if (store.captureStepToPlay(pid, idx)) toast(`Paso ${idx + 1} guardado`);
    return;
  }
  if (act === 'pe:addStep') {
    const pid = store.state.ui.editingPlayId;
    const nextIdx = store.addPlayStep(pid);
    if (nextIdx >= 0) toast(`Paso ${nextIdx + 1} creado desde la pizarra`);
    return;
  }
  if (act === 'pe:delStep') {
    const pid = store.state.ui.editingPlayId;
    const idx = store.state.ui.editingPlayStep || 0;
    if (store.deletePlayStep(pid, idx)) toast('Paso eliminado');
    return;
  }
  if (act === 'pe:testAnim') {
    const pid = store.state.ui.editingPlayId;
    const play = store.state.playbook.find((p) => p.id === pid);
    if (!play || (play.steps?.length || 0) < 2) return;
    if (startPlayAnim(pid, { forceLoop: false, fromStart: true })) {
      toast(`Probando ${play.code} (1/${play.steps.length})`, { durationMs: 1300 });
    }
    return;
  }
  if (act === 'pe:done') {
    stopPlayAnim();
    store.stopEditingPlay();
    toast('Jugada guardada en IndexedDB');
    return;
  }

  // Playbook
  if (act.startsWith('play:animate:')) {
    const playId = act.slice(13);
    const play = store.state.playbook.find((p) => p.id === playId);
    if (!play || !play.steps?.length) return;
    store.setDrawer(null);
    if (startPlayAnim(playId, { forceLoop: false, fromStart: true })) {
      toast(`Reproduciendo ${play.code} (1/${play.steps.length})`, { durationMs: 1300 });
    }
    return;
  }
  if (act.startsWith('play:apply:')) {
    stopPlayAnim();
    const [, , playId, idx] = act.split(':');
    const res = store.applyPlayToActiveBoard(playId, Number(idx));
    if (res) {
      store.setDrawer(null);
      const warn = res.resolved?.warnings?.[0];
      toast(warn ? `${res.play.code} · ${warn}` : `${res.play.code} adaptado a los 7`, { durationMs: warn ? 3600 : 2400 });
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

  const stopLockerAnim = () => {
    if (lockerAnimTimer) {
      window.clearInterval(lockerAnimTimer);
      lockerAnimTimer = null;
    }
    if (store.state.ui.lockerPlayPlaying) {
      store.setLockerPlayPlaying(false);
    }
  };

  // Export / Import / Reset / Lineup Video / Locker Briefing / Parts Quick & Overview
  if (act === 'locker:open' || act.startsWith('locker:open:')) {
    stopLockerAnim();
    const slideArg = act.startsWith('locker:open:') ? Number(act.slice(12)) : 0;
    store.openLockerBriefing(slideArg);
    return;
  }
  if (act === 'locker:close') {
    stopLockerAnim();
    voiceCoach.stopAll?.();
    store.closeLockerBriefing();
    return;
  }
  if (act.startsWith('locker:slide:')) {
    stopLockerAnim();
    store.setLockerBriefingSlide(Number(act.slice(13)));
    return;
  }
  if (act === 'locker:prev') {
    stopLockerAnim();
    store.setLockerBriefingSlide((store.state.ui.lockerBriefingSlide || 0) - 1);
    return;
  }
  if (act === 'locker:next') {
    stopLockerAnim();
    store.setLockerBriefingSlide((store.state.ui.lockerBriefingSlide || 0) + 1);
    return;
  }
  if (act.startsWith('locker:play:')) {
    stopLockerAnim();
    store.setLockerPlayIndex(Number(act.slice(12)));
    return;
  }
  if (act === 'locker:stepPrev' || act === 'locker:stepNext') {
    stopLockerAnim();
    const lb = buildLockerBriefingData(store);
    const total = lb.screen2.activePlay?.stepsCount || 1;
    const cur = store.state.ui.lockerStepIndex || 0;
    const next = act === 'locker:stepNext' ? (cur + 1) % total : (cur - 1 + total) % total;
    store.setLockerStepIndex(next);
    return;
  }
  if (act === 'locker:toggleAutoAdvance') {
    const on = store.toggleLockerAutoAdvance();
    toast(on ? 'Auto-avance del plan activado' : 'Auto-avance desactivado', { durationMs: 1800 });
    return;
  }
  if (act === 'locker:toggleAnim') {
    if (lockerAnimTimer || store.state.ui.lockerPlayPlaying) {
      stopLockerAnim();
      return;
    }
    const lb = buildLockerBriefingData(store);
    const total = lb.screen2.activePlay?.stepsCount || 1;
    const playsCount = lb.screen2.plays?.length || 1;
    if (total <= 1 && playsCount <= 1) return;
    store.setLockerPlayPlaying(true);
    lockerAnimTimer = window.setInterval(() => {
      if (!store.state.ui.lockerBriefingOpen || store.state.ui.lockerBriefingSlide !== 1) {
        stopLockerAnim();
        return;
      }
      const curData = buildLockerBriefingData(store);
      const stepsTotal = curData.screen2.activePlay?.stepsCount || 1;
      const curStep = store.state.ui.lockerStepIndex || 0;
      const pCount = curData.screen2.plays?.length || 1;
      if (curStep + 1 < stepsTotal) {
        store.setLockerStepIndex(curStep + 1);
      } else if (store.state.ui.lockerAutoAdvance && pCount > 1) {
        const nextPlay = ((store.state.ui.lockerPlayIndex || 0) + 1) % pCount;
        store.state.ui.lockerPlayIndex = nextPlay;
        store.state.ui.lockerStepIndex = 0;
        store.notify('locker', false);
      } else {
        store.setLockerStepIndex(0);
      }
    }, 1850);
    return;
  }
  if (act === 'locker:speak') {
    const lb = buildLockerBriefingData(store);
    const txt =
      lb.slide === 0
        ? lb.screen1.spokenScript
        : lb.slide === 1
          ? lb.screen2.activePlay?.stepSpeech || ''
          : lb.screen3.spokenScript;
    if (txt) {
      if (!voiceCoach.supported) {
        toast('Lectura por voz no disponible en este navegador', { durationMs: 2200 });
      } else {
        voiceCoach.say(txt, { priority: 'query', force: true, key: `locker_${lb.slide}_${Date.now()}` });
        toast('Leyendo pantalla de vestuario', { durationMs: 2000 });
      }
    }
    return;
  }
  if (act === 'locker:openVideo') {
    stopLockerAnim();
    store.closeLockerBriefing();
    lineupVideoModal?.open();
    return;
  }
  if (act === 'locker:openCallup') {
    stopLockerAnim();
    store.closeLockerBriefing();
    store.setDrawer('callup');
    return;
  }
  if (act.startsWith('locker:loadPlay:')) {
    stopLockerAnim();
    const playId = act.slice(16);
    store.closeLockerBriefing();
    store.applyPlayToActiveBoard(playId, 0);
    toast('Jugada cargada en el campo');
    return;
  }
  if (act === 'locker:kickoff') {
    stopLockerAnim();
    voiceCoach.stopAll?.();
    store.closeLockerBriefing();
    store.setModeByBadge('1');
    toast('¡Listos en Parte 1!');
    return;
  }

  // Convocatoria rápida pre-partido (v2.28)
  if (act.startsWith('callup:set:')) {
    const [, , pid, status] = act.split(':');
    const res = store.setPlayerCallupStatus(pid, status);
    if (res) {
      const lbl = status === 'present' ? 'Convocado' : status === 'doubtful' ? 'Tocado' : status === 'late' ? 'Tarde (P2+)' : 'Baja';
      toast(`${res.player.name}: ${lbl}`, { durationMs: 1600 });
    }
    return;
  }
  if (act === 'callup:resetAll') {
    store.resetAllCallupPresent();
    toast('Todos marcados como Convocados');
    return;
  }
  if (act === 'callup:recalc') {
    const { summary, warnings } = store.recalculateLineupsFromCallup();
    const pc = store.getPeriodCount();
    const range = pc === 1 ? 'P1' : `P1–P${pc}`;
    toast(
      warnings.length
        ? `${range} recalculadas (${summary.availableForP1} en P1 · ${warnings.length} aviso${warnings.length > 1 ? 's' : ''})`
        : `${range} recalculadas (${summary.availableMatch}/${summary.total} convocados)`,
      { durationMs: 3200 }
    );
    return;
  }

  // Registro exprés de jugadas clave (v2.28)
  if (act.startsWith('keyEvent:add:')) {
    const evType = act.slice(13);
    const ev = store.addKeyEvent(evType);
    if (ev) {
      toast(`${ev.label} (${ev.minute}' · P${ev.period})`, {
        durationMs: 3400,
        undoAction: () => {
          store.removeKeyEvent(ev.id);
          toast('Evento eliminado');
        },
      });
    }
    return;
  }
  if (act.startsWith('keyEvent:remove:')) {
    const evId = act.slice(16);
    if (store.removeKeyEvent(evId)) toast('Evento eliminado');
    return;
  }

  // Navegación por etapas estrictamente separada: Equipo → Hub → Entreno / Partido (v3.4)
  if (act === 'nav:teamSelect') {
    stopPlayAnim();
    voiceCoach.stopAll?.();
    store.openTeamSelector();
    return;
  }
  if (act === 'nav:teamHub') {
    stopPlayAnim();
    voiceCoach.stopAll?.();
    store.openTeamHub();
    return;
  }
  if (act === 'nav:trainingMenu') {
    stopPlayAnim();
    voiceCoach.stopAll?.();
    store.openTrainingMenu();
    return;
  }
  if (act === 'nav:matchMenu') {
    stopPlayAnim();
    voiceCoach.stopAll?.();
    await store.openMatchMenu();
    return;
  }

  // Gestión de Equipos (`teams`)
  if (act.startsWith('team:select:')) {
    const tid = act.slice(12);
    const t = await store.selectTeam(tid, { goToHub: true });
    if (t) toast(`Equipo activo: ${t.name}`, { durationMs: 1800 });
    return;
  }
  if (act === 'team:create') {
    store.openTeamEditor(null, { required: store.state.teams.length === 0 });
    return;
  }
  if (act === 'team:editActive') {
    const t = store.getActiveTeam();
    if (t) store.openTeamEditor(t.id);
    return;
  }
  if (act.startsWith('team:edit:')) {
    store.openTeamEditor(act.slice(10));
    return;
  }
  if (act.startsWith('team:delete:')) {
    const tid = act.slice(12);
    const target = (store.state.teams || []).find((t) => t.id === tid);
    if (!target) return;
    const ok = window.confirm(`¿Eliminar el equipo «${target.name}» y sus partidos asociados?`);
    if (!ok) return;
    await store.deleteTeam(tid);
    toast(store.state.teams.length === 0 ? 'Equipo borrado · Crea tu nuevo equipo' : `Equipo «${target.name}» eliminado`, { durationMs: 2400 });
    return;
  }
  if (act === 'team:seedDefault') {
    const seeded = await store.seedDefaultTerrassaTeam();
    if (seeded) toast(`${seeded.name} (${seeded.season}) cargado`, { durationMs: 2200 });
    return;
  }
  if (act.startsWith('teamEditor:color:')) {
    store.updateTeamEditorDraft({ color: act.slice(17) });
    return;
  }
  if (act === 'teamEditor:addPlayer') {
    store.addTeamEditorPlayer();
    return;
  }
  if (act.startsWith('teamEditor:togglePlayer:')) {
    store.setTeamEditorEditingPlayer(act.slice(24));
    return;
  }
  if (act.startsWith('teamEditor:removePlayer:')) {
    store.removeTeamEditorPlayer(act.slice(24));
    return;
  }
  if (act.startsWith('teamEditor:secUp:') || act.startsWith('teamEditor:secDown:') || act.startsWith('teamEditor:secRem:')) {
    const [, op, pid, pos] = act.split(':');
    const draft = store.state.ui.teamEditor?.draft;
    const pl = (draft?.players || []).find((p) => p.id === pid);
    if (!pl) return;
    const list = [...(pl.secondaryPos || [])];
    const idx = list.indexOf(pos);
    if (idx < 0) return;
    if (op === 'secUp' && idx > 0) {
      [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]];
    } else if (op === 'secDown' && idx < list.length - 1) {
      [list[idx], list[idx + 1]] = [list[idx + 1], list[idx]];
    } else if (op === 'secRem') {
      list.splice(idx, 1);
    }
    store.updateTeamEditorPlayer(pid, { secondaryPos: list });
    return;
  }
  if (act === 'teamEditor:save') {
    const res = await store.saveTeamEditor();
    if (res.ok) {
      toast(`Equipo guardado: ${res.team.name}`, { durationMs: 2200 });
    } else if (res.error) {
      toast(res.error, { durationMs: 2600 });
    }
    return;
  }

  // Submenú Entreno (Entreno nuevo / Entreno existente + resolveTrainingForTeam)
  if (act === 'training:newBuilder') {
    stopPlayAnim();
    store.openNewTrainingBuilder();
    return;
  }
  if (act.startsWith('trainingMenu:filter:')) {
    store.setTrainingMenuFilter(act.slice(20));
    return;
  }
  if (act.startsWith('training:runBuiltin:')) {
    const tplId = act.slice(20);
    const tpl = TRAINING_SESSION_TEMPLATES.find((t) => t.id === tplId);
    if (tpl) {
      const active = store.launchTrainingForActiveTeam(
        { id: tpl.id, name: tpl.label, drillIds: [...tpl.drillIds] },
        { startIndex: 0, autoStart: false }
      );
      if (active) toast(`Entreno adaptado a ${active.teamName}: ${active.drillTitle}`, { durationMs: 2400 });
    }
    return;
  }
  if (act.startsWith('training:runSaved:')) {
    const sid = act.slice(18);
    const sess = (store.state.trainingTemplates || []).find((s) => s.id === sid);
    if (sess) {
      const active = store.launchTrainingForActiveTeam(sess, { startIndex: 0, autoStart: false });
      if (active) toast(`Ejecutando «${sess.name}» con ${active.teamName}`, { durationMs: 2400 });
    }
    return;
  }
  if (act.startsWith('training:editSaved:')) {
    const sid = act.slice(19);
    const sess = store.loadSavedTrainingSession(sid);
    if (sess) {
      store.openTrainingModal();
    }
    return;
  }

  // Submenú Partido (Partido nuevo / Partido existente por teamId)
  if (act === 'match:newSetup') {
    stopPlayAnim();
    store.openNewMatchSetup();
    return;
  }
  if (act.startsWith('match:open:')) {
    const mid = act.slice(11);
    const opened = await store.openExistingMatch(mid);
    if (opened) {
      toast(`Partido cargado: ${opened.homeName} vs ${opened.rival?.name || 'RIVAL'}`, { durationMs: 2200 });
    }
    return;
  }
  if (act.startsWith('match:delete:')) {
    const mid = act.slice(13);
    if (!window.confirm('¿Eliminar este partido guardado?')) return;
    if (await store.deleteTeamMatch(mid)) {
      toast('Partido eliminado', { durationMs: 1800 });
    }
    return;
  }
  if (act.startsWith('matchCreate:preset:')) {
    store.updateMatchCreateDraft({ presetId: act.slice(19) });
    return;
  }
  if (act.startsWith('matchCreate:periods:')) {
    store.updateMatchCreateDraft({ periodCount: Number(act.slice(20)) });
    return;
  }
  if (act.startsWith('matchCreate:duration:')) {
    store.updateMatchCreateDraft({ periodDurationSec: Number(act.slice(21)) });
    return;
  }
  if (act.startsWith('matchCreate:rivalForm:')) {
    store.updateMatchCreateDraft({ rivalFormation: act.slice(22) });
    return;
  }
  if (act.startsWith('matchCreate:rivalColor:')) {
    store.updateMatchCreateDraft({ rivalColor: act.slice(23) });
    return;
  }
  if (act.startsWith('matchCreate:cycleCallup:')) {
    store.cycleMatchCreateCallup(act.slice(24));
    return;
  }
  if (act === 'matchCreate:allPresent') {
    store.setAllMatchCreateCallupPresent();
    toast('Todos marcados como convocados', { durationMs: 1600 });
    return;
  }
  if (act === 'match:createAndStart') {
    const created = await store.createAndStartMatchFromDraft();
    if (created) {
      toast(`Partido listo: ${created.homeName} vs ${created.rival?.name || 'RIVAL'}`, { durationMs: 2400 });
    }
    return;
  }

  // Selector inicial de modo (compatibilidad)
  if (act === 'launch:open') {
    stopPlayAnim();
    voiceCoach.stopAll?.();
    store.openTeamHub();
    return;
  }
  if (act === 'launch:match') {
    voiceCoach.stopAll?.();
    await store.openMatchMenu();
    return;
  }
  if (act === 'launch:training') {
    stopPlayAnim();
    store.openTrainingMenu();
    return;
  }
  if (act === 'launch:locker') {
    stopPlayAnim();
    store.closeLaunchPicker();
    store.openLockerBriefing(0);
    return;
  }
  if (act === 'launch:callup') {
    stopPlayAnim();
    store.closeLaunchPicker();
    store.setDrawer('callup');
    return;
  }

  // Modo Entrenamiento (Ejercicios F7 S12C + Cronómetro de series, v2.29–v2.30)
  if (act === 'training:open') {
    stopPlayAnim();
    store.openTrainingModal();
    return;
  }
  if (act === 'training:close') {
    voiceCoach.stopAll?.();
    store.closeTrainingModal();
    return;
  }
  if (act.startsWith('training:cat:')) {
    store.setTrainingCategory(act.slice(13));
    return;
  }
  if (act.startsWith('training:applyTemplate:')) {
    const tpl = store.applyTrainingSessionTemplate(act.slice(23));
    if (tpl) toast(`Sesión cargada: ${tpl.label}`, { durationMs: 2200 });
    return;
  }
  if (act === 'training:generate75') {
    store.generateTrainingSession75();
    toast('Nueva sesión equilibrada de 75 min generada', { durationMs: 2200 });
    return;
  }
  if (act.startsWith('training:select:')) {
    store.selectTrainingDrill(act.slice(16));
    return;
  }
  if (act.startsWith('training:series:')) {
    store.setTrainingConfig({ series: Number(act.slice(16)) });
    return;
  }
  if (act.startsWith('training:work:')) {
    store.setTrainingConfig({ workSec: Number(act.slice(14)) });
    return;
  }
  if (act.startsWith('training:rest:')) {
    store.setTrainingConfig({ restSec: Number(act.slice(14)) });
    return;
  }
  if (act.startsWith('training:toggleSession:')) {
    const added = store.toggleTrainingSessionDrill(act.slice(23));
    toast(added ? 'Añadido a tu sesión de hoy' : 'Quitado de tu sesión de hoy', { durationMs: 1800 });
    return;
  }
  if (act.startsWith('training:speak:')) {
    const drill = getTrainingDrillById(act.slice(15));
    if (drill?.spokenIntro) {
      if (!voiceCoach.supported) {
        toast('Lectura por voz no disponible en este navegador', { durationMs: 2200 });
      } else {
        voiceCoach.say(drill.spokenIntro, { priority: 'query', force: true, key: `train_${drill.id}_${Date.now()}` });
        toast(`Leyendo: ${drill.code}`, { durationMs: 2000 });
      }
    }
    return;
  }
  if (act.startsWith('training:tab:')) {
    store.setTrainingPlannerTab(act.slice(13));
    return;
  }
  if (act === 'training:clearFilters') {
    store.setTrainingFilters({ query: '', maxPlayers: 'all', material: 'all' });
    return;
  }
  if (act === 'training:toggleVoice') {
    const on = store.toggleTrainingVoiceEnabled();
    toast(on ? 'Indicaciones por voz: activadas' : 'Indicaciones por voz: silenciadas', { durationMs: 1800 });
    return;
  }
  if (act === 'training:openConfig') {
    store.closeTrainingModal();
    store.setMode('config');
    return;
  }
  if (act === 'training:saveSession' || act === 'training:saveSessionNew') {
    const saved = store.saveCurrentTrainingSession({ asNew: act === 'training:saveSessionNew' });
    toast(`Sesión guardada: ${saved.name} (${saved.date})`, { durationMs: 2400 });
    return;
  }
  if (act.startsWith('training:loadSession:')) {
    const sess = store.loadSavedTrainingSession(act.slice(21));
    if (sess) {
      store.setTrainingPlannerTab('drills');
      toast(`Sesión cargada: ${sess.name}`, { durationMs: 2200 });
    }
    return;
  }
  if (act.startsWith('training:dupSession:')) {
    const copy = store.duplicateSavedTrainingSession(act.slice(20));
    if (copy) toast(`Sesión duplicada: ${copy.name}`, { durationMs: 2200 });
    return;
  }
  if (act.startsWith('training:delSession:')) {
    if (store.deleteSavedTrainingSession(act.slice(20))) {
      toast('Sesión eliminada', { durationMs: 1800 });
    }
    return;
  }
  if (act.startsWith('training:completeSession:')) {
    const done = store.toggleSavedTrainingSessionCompleted(act.slice(25));
    if (done !== null) toast(done ? 'Sesión marcada como entrenada' : 'Sesión marcada como pendiente', { durationMs: 1800 });
    return;
  }
  if (act.startsWith('training:scope:')) {
    store.setTrainingHistoryScope(act.slice(15));
    return;
  }
  if (act.startsWith('training:toggleAttend:')) {
    store.toggleTrainingAttendance(act.slice(22));
    return;
  }
  if (act.startsWith('training:attendAll:')) {
    const present = act.slice(19) === '1';
    store.setAllTrainingAttendance(present);
    toast(present ? 'Todos marcados presentes' : 'Asistencia reiniciada', { durationMs: 1600 });
    return;
  }
  if (act.startsWith('training:deleteNote:')) {
    if (store.deleteTrainingPlayerNote(act.slice(20))) {
      toast('Nota borrada', { durationMs: 1600 });
    }
    return;
  }
  if (act === 'training:exportPng') {
    try {
      const snap = store.getCurrentTrainingSessionSnapshot();
      const res = await exportTrainingSessionToPNG(snap, store.state.match.players, store.state.ui.trainingPlayerNotes);
      toast(res?.ok ? `Ficha PNG descargada: ${res.filename}` : 'No se pudo generar el PNG de la sesión', { durationMs: 2600 });
    } catch {
      toast('Error al exportar la ficha PNG', { durationMs: 2200 });
    }
    return;
  }
  if (act === 'training:exportText') {
    try {
      const snap = store.getCurrentTrainingSessionSnapshot();
      const text = formatTrainingSessionText(snap, store.state.match.players, store.state.ui.trainingPlayerNotes);
      if (navigator.share) {
        await navigator.share({ title: snap.name, text });
        toast('Ficha compartida', { durationMs: 2000 });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        toast('Ficha de sesión copiada al portapapeles', { durationMs: 2400 });
      } else {
        toast('Portapapeles no disponible en este navegador', { durationMs: 2200 });
      }
    } catch {
      try {
        const snap = store.getCurrentTrainingSessionSnapshot();
        const text = formatTrainingSessionText(snap, store.state.match.players, store.state.ui.trainingPlayerNotes);
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          toast('Ficha copiada al portapapeles', { durationMs: 2200 });
        }
      } catch {
        toast('No se pudo compartir la ficha', { durationMs: 2000 });
      }
    }
    return;
  }
  if (act === 'training:printSession') {
    try {
      const snap = store.getCurrentTrainingSessionSnapshot();
      const html = buildTrainingSessionPrintHtml(snap, store.state.match.players, store.state.ui.trainingPlayerNotes);
      const win = window.open('', '_blank', 'width=920,height=720');
      if (win) {
        win.document.open();
        win.document.write(html);
        win.document.close();
        win.focus();
        window.setTimeout(() => { try { win.print(); } catch {} }, 180);
      } else {
        toast('Permite ventanas emergentes para imprimir la ficha', { durationMs: 2600 });
      }
    } catch {
      toast('No se pudo abrir la vista de impresión', { durationMs: 2200 });
    }
    return;
  }
  if (act.startsWith('training:start:')) {
    stopPlayAnim();
    // v3.1: NUNCA arranca solo — queda listo en pizarra hasta pulsar «Iniciar»
    const active = store.startTrainingDrillOnPitch(act.slice(15), { autoStart: false });
    if (active) {
      toast(`Entreno cargado: ${active.drillTitle}`, { durationMs: 2400 });
    }
    return;
  }
  if (act === 'training:timerToggle') {
    const res = store.toggleTrainingTimer();
    if (res) {
      toast(res.running ? 'Serie en marcha' : 'Serie en pausa', { durationMs: 1400 });
      const active = store.state.ui.trainingActive;
      if (res.running && active?.timer && store.shouldSpeakTraining?.()) {
        const t = active.timer;
        const msg = t.phase === 'rest'
          ? `Descanso de ${Math.ceil(t.remainingSec)} segundos.`
          : `Empieza la serie ${t.currentSeries} de ${t.totalSeries}.`;
        voiceCoach.say(msg, { priority: 'high', force: true, key: `tr_go_${Date.now()}` });
      }
    }
    return;
  }
  if (act === 'training:timerSkip') {
    const active = store.state.ui.trainingActive;
    const sessionIds = Array.isArray(store.state.ui.trainingSessionIds) ? store.state.ui.trainingSessionIds : [];
    const hasNextDrill = Boolean(active && sessionIds.length > 1 && sessionIds.includes(active.drillId));
    if (active?.timer?.phase === 'done' && hasNextDrill) {
      const next = store.nextTrainingSessionDrill();
      if (next) toast(`Siguiente tarea lista: ${next.drillTitle}`, { durationMs: 2400 });
      return;
    }
    const cue = store.skipTrainingTimerPhase();
    if (cue?.speech && store.shouldSpeakTraining?.()) {
      voiceCoach.say(cue.speech, { priority: 'high', force: true, key: `tr_skip_${Date.now()}` });
    }
    return;
  }
  if (act === 'training:timerReset') {
    store.resetTrainingTimer();
    toast('Series reiniciadas', { durationMs: 1500 });
    return;
  }
  if (act === 'training:speakActive') {
    if (store.state.training?.speaking) {
      voiceCoach.stopAll?.();
      store.setTrainingSpeaking(false);
      toast('Lectura detenida', { durationMs: 1200 });
      return;
    }
    const active = store.state.ui.trainingActive;
    const drill = active ? getTrainingDrillById(active.drillId) : null;
    if (!active || !drill) {
      toast('Carga un ejercicio para usar la voz', { durationMs: 2000 });
      return;
    }
    if (!voiceCoach.supported) {
      toast('Lectura por voz no disponible en este navegador', { durationMs: 2200 });
      return;
    }
    const t = active.timer;
    const phaseNote = t ? `Serie ${t.currentSeries} de ${t.totalSeries}. ` : '';
    const speechText = `${phaseNote}${drill.spokenIntro || drill.title}`;
    store.setTrainingSpeaking(true);
    voiceCoach.say(speechText, {
      priority: 'query',
      force: true,
      key: `tr_demand_${drill.id}_${Date.now()}`,
      onDone: () => store.setTrainingSpeaking(false),
    });
    toast(`Voz: ${drill.code || drill.title}`, { durationMs: 1800 });
    return;
  }
  if (act === 'training:prevDrill') {
    const prev = store.prevTrainingSessionDrill();
    if (prev) toast(`Ejercicio ${prev.drillIndex + 1}/${prev.totalDrills}: ${prev.drillTitle}`, { durationMs: 2200 });
    return;
  }
  if (act === 'training:nextDrill') {
    const next = store.nextTrainingSessionDrill();
    if (next) toast(`Ejercicio ${(next.drillIndex ?? 0) + 1}/${next.totalDrills || 1}: ${next.drillTitle}`, { durationMs: 2400 });
    return;
  }
  if (act === 'training:exit') {
    voiceCoach.stopAll?.();
    store.exitTrainingMode();
    toast('Modo Partido activo', { durationMs: 2000 });
    return;
  }
  if (act === 'partsQuick:toggle') {
    store.togglePartsQuick();
    return;
  }
  if (act === 'partsQuick:close') {
    store.closePartsQuick();
    return;
  }
  if (act === 'partsQuick:openOverview') {
    store.openPartsOverview();
    return;
  }
  if (act === 'partsQuick:openLineup') {
    store.closePartsQuick();
    store.setDrawer('lineup');
    return;
  }
  if (act === 'overview:open') {
    store.openPartsOverview();
    return;
  }
  if (act === 'overview:close') {
    store.closePartsOverview();
    return;
  }
  if (act.startsWith('overview:goPart:')) {
    const pid = act.slice(16);
    store.closePartsOverview();
    if (PART_IDS.includes(pid)) {
      store.setMode(pid);
    }
    return;
  }
  if (act === 'overview:copyText') {
    try {
      const overview = buildPartsOverviewData(store);
      const txt = formatPartsOverviewText(overview);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(txt);
        toast('Extracto copiado al portapapeles');
      } else {
        toast('Portapapeles no disponible en este navegador');
      }
    } catch {
      toast('No se pudo copiar el extracto');
    }
    return;
  }
  if (act === 'overview:exportPng') {
    try {
      const overview = buildPartsOverviewData(store);
      const ok = await exportPartsOverviewToPNG(overview);
      toast(ok ? 'Lámina PNG de las partes descargada' : 'No se pudo generar la lámina PNG');
    } catch {
      toast('Error al exportar la lámina PNG');
    }
    return;
  }
  if (act === 'overview:scheduleSuggestedFinalSubs') {
    const overview = buildPartsOverviewData(store);
    const suggested = overview.finalPart?.subs?.suggested || [];
    const n = store.scheduleFinalPartSubs(suggested);
    toast(n > 0 ? `${n} cambio${n === 1 ? '' : 's'} fijado${n === 1 ? '' : 's'} en ${overview.finalPart?.shortLabel || 'última parte'}` : 'Sin cambios sugeridos para fijar');
    return;
  }
  if (act.startsWith('overview:applyFinalSubs:')) {
    const pid = act.slice(24);
    const n = store.applyPendingSubs(pid);
    toast(n > 0 ? `${n} cambio${n === 1 ? '' : 's'} aplicado${n === 1 ? '' : 's'}` : 'Sin cambios pendientes');
    return;
  }
  if (act.startsWith('overview:cancelFinalSub:')) {
    const [, , pid, subId] = act.split(':');
    if (pid && subId) {
      store.cancelPendingSub(pid, subId);
      toast('Cambio eliminado');
    }
    return;
  }
  if (act === 'video:open') {
    store.setDrawer(null);
    lineupVideoModal?.open();
    return;
  }
  if (act === 'action:exportPng') {
    store.setDrawer(null);
    await exportBoardToPNG(store, metrics);
    toast('PNG exportado');
    return;
  }
  if (act === 'data:exportJson') {
    try {
      const json = await store.exportBundleJSON();
      const kb = Math.max(1, Math.round(json.length / 1024));
      downloadJsonFile(`terrassa-f7-v2-backup-${new Date().toISOString().slice(0, 10)}.json`, json);
      toast(`Respaldo completo descargado (${kb} KB)`);
    } catch (err) {
      toast(`Error al exportar JSON: ${err?.message || 'desconocido'}`);
    }
    return;
  }
  if (act === 'data:resetAll') {
    if (window.confirm('¿Borrar TODO (incluyendo plantilla y biblioteca)?')) {
      await store.resetAll();
      toast('Borrado total completado');
    }
  }
});

// ---- Input / Change / Submit Listeners ----
document.addEventListener('input', (e) => {
  if (e.target?.dataset?.teField) {
    store.updateTeamEditorDraft({ [e.target.dataset.teField]: e.target.value });
    return;
  }
  if (e.target?.dataset?.mcField) {
    store.updateMatchCreateDraft({ [e.target.dataset.mcField]: e.target.value });
    return;
  }
  if (e.target?.dataset?.teSkillId) {
    const pid = e.target.dataset.teSkillId;
    const key = e.target.dataset.teSkillKey;
    const clamped = Math.max(1, Math.min(5, Math.round(Number(e.target.value) || 3)));
    const valEl = e.target.closest('.stg-skill-row')?.querySelector('[data-te-skill-val]');
    if (valEl) valEl.textContent = String(clamped);
    store.updateTeamEditorPlayer(pid, { skills: { [key]: clamped } }, { silent: true });
    return;
  }
  if (e.target?.dataset?.tePid && e.target?.dataset?.tePfield) {
    const pid = e.target.dataset.tePid;
    const field = e.target.dataset.tePfield;
    if (field === 'name' || field === 'fullName' || field === 'dorsal' || field === 'aliases') {
      const val = field === 'dorsal'
        ? Math.max(1, Math.min(99, Number(e.target.value) || 1))
        : field === 'aliases'
          ? e.target.value.split(',').map((a) => a.trim()).filter(Boolean)
          : e.target.value;
      store.updateTeamEditorPlayer(pid, { [field]: val }, { silent: field === 'aliases' });
    }
    return;
  }
  if (e.target?.matches?.('[data-training-search]')) {
    store.setTrainingFilters({ query: e.target.value });
    return;
  }
  if (e.target?.matches?.('[data-training-session-name]')) {
    store.setTrainingSessionMeta({ name: e.target.value });
    return;
  }
  if (e.target?.dataset?.playbookSearch === 'true') {
    store.setPlaybookSearch(e.target.value);
    return;
  }
  const notes = e.target.closest('textarea[data-notes-part]');
  if (notes) {
    store.updatePartNotes(notes.dataset.notesPart, notes.value);
    const cnt = document.getElementById('notes-count');
    if (cnt) cnt.textContent = `${notes.value.length} car.`;
    return;
  }
  if (e.target.dataset.pskillId) {
    const pid = e.target.dataset.pskillId;
    const key = e.target.dataset.pskillKey;
    const clamped = Math.max(1, Math.min(5, Math.round(Number(e.target.value) || 3)));
    const labelEl = e.target.closest('.skill-slider')?.querySelector('[data-pskill-val]');
    if (labelEl) labelEl.textContent = String(clamped);
    const cardEl = e.target.closest('[data-player-card-id]');
    const miniEl = cardEl?.querySelector(`.sk-mini[data-sk-key="${key}"]`);
    if (miniEl) {
      const prefix = String(miniEl.textContent || '').split(':')[0];
      miniEl.textContent = `${prefix}:${clamped}`;
    }
    store.updatePlayerSkill(pid, key, clamped, { silent: true });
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
    return;
  }
  if (e.target.dataset.clockPrewarn !== undefined) {
    store.state.match.preEndWarningSec = Math.max(0, Math.min(60, Math.round(Number(e.target.value) || 0)));
    store.state.match.preEndAnnounced = false;
    return;
  }
  if (e.target.dataset.syncField) {
    store.state.syncConfig = { ...(store.state.syncConfig || {}), [e.target.dataset.syncField]: e.target.value };
    supabaseAdapter.updateConfig(store.state.syncConfig);
  }
});

document.addEventListener('change', async (e) => {
  if (e.target?.dataset?.teField) {
    store.updateTeamEditorDraft({ [e.target.dataset.teField]: e.target.value });
    return;
  }
  if (e.target?.dataset?.teAddSec) {
    const pid = e.target.dataset.teAddSec;
    const pos = e.target.value;
    if (pos) {
      const pl = (store.state.ui.teamEditor?.draft?.players || []).find((p) => p.id === pid);
      if (pl) {
        const list = [...(pl.secondaryPos || [])];
        if (!list.includes(pos) && pos !== pl.primaryPos) {
          list.push(pos);
          store.updateTeamEditorPlayer(pid, { secondaryPos: list });
        }
      }
    }
    return;
  }
  if (e.target?.dataset?.tePid && e.target?.dataset?.tePfield) {
    const pid = e.target.dataset.tePid;
    const field = e.target.dataset.tePfield;
    const val = field === 'dorsal'
      ? Math.max(1, Math.min(99, Number(e.target.value) || 1))
      : field === 'aliases'
        ? e.target.value.split(',').map((a) => a.trim()).filter(Boolean)
        : e.target.value;
    store.updateTeamEditorPlayer(pid, { [field]: val });
    return;
  }
  if (e.target?.dataset?.teSkillId) {
    store.updateTeamEditorPlayer(e.target.dataset.teSkillId, {
      skills: { [e.target.dataset.teSkillKey]: Math.max(1, Math.min(5, Math.round(Number(e.target.value) || 3))) },
    });
    return;
  }
  if (e.target.matches('[data-training-voice-toggle]')) {
    const on = store.setTrainingVoiceEnabled(e.target.checked);
    toast(on ? 'Indicaciones por voz: activadas' : 'Indicaciones por voz: silenciadas', { durationMs: 1800 });
    return;
  }
  if (e.target.matches('[data-training-max-players]')) {
    store.setTrainingFilters({ maxPlayers: e.target.value });
    return;
  }
  if (e.target.matches('[data-training-material]')) {
    store.setTrainingFilters({ material: e.target.value });
    return;
  }
  if (e.target.matches('[data-training-session-date]')) {
    store.setTrainingSessionMeta({ date: e.target.value });
    return;
  }
  if (e.target.matches('[data-rival-notes]')) {
    store.setRivalNotes(e.target.value);
    toast('Debilidades del rival guardadas (entreno actualizado)', { durationMs: 2000 });
    return;
  }
  if (e.target.dataset.pskillId) {
    store.updatePlayerSkill(e.target.dataset.pskillId, e.target.dataset.pskillKey, e.target.value);
    return;
  }
  if (e.target.dataset.clockPrewarn !== undefined) {
    store.setPreEndWarningSec(e.target.value);
    return;
  }
  if (e.target.dataset.syncField) {
    await store.setSupabaseConfig({ [e.target.dataset.syncField]: e.target.value });
    supabaseAdapter.updateConfig(store.state.syncConfig);
    return;
  }
  if (e.target.matches('[data-training-note-drill]')) {
    const selOpt = e.target.selectedOptions?.[0];
    const previewEl = e.target.closest('label')?.querySelector('[data-training-note-drill-preview]');
    if (previewEl && selOpt) previewEl.textContent = selOpt.textContent || 'Nota general';
    return;
  }
  if (e.target.dataset.peditId) {
    const pid = e.target.dataset.peditId;
    const f = e.target.dataset.peditField;
    const val = f === 'dorsal'
      ? Number(e.target.value) || 1
      : f === 'aliases'
        ? e.target.value.split(',').map((a) => a.trim()).filter(Boolean)
        : e.target.value;
    store.updatePlayer(pid, { [f]: val });
    if (f === 'dorsal') {
      const conflict = store.getDuplicateDorsals().find((d) => Number(d.dorsal) === Number(val));
      if (conflict) {
        const names = conflict.players.map((pl) => pl.name).join(' y ');
        toast(`Aviso: dorsal #${conflict.dorsal} duplicado (${names})`, { durationMs: 4200 });
      }
    }
    return;
  }
  if (e.target.matches('[data-clock-autopaused]')) {
    store.setAutoPauseOnPeriodEnd(e.target.checked);
    toast(e.target.checked ? 'Auto-pausa al fin de parte: ON' : 'Auto-pausa: OFF (aviso con botón Fin parte)');
    return;
  }
  if (e.target.matches('[data-launch-pref-toggle]')) {
    store.setShowLaunchPickerPref(e.target.checked);
    toast(e.target.checked ? 'Selector al abrir la app: activado' : 'Selector al abrir la app: desactivado', { durationMs: 2000 });
    return;
  }
  if (e.target.matches('[data-history-include-tests]')) {
    store.setHistoryIncludeTests(e.target.checked);
    return;
  }
  if (e.target.matches('[data-sync-enabled]')) {
    await store.setSupabaseConfig({ enabled: e.target.checked });
    supabaseAdapter.updateConfig(store.state.syncConfig);
    toast(e.target.checked ? 'Sync Nube activada' : 'Sync Nube desactivada (solo local)');
    return;
  }
  if (e.target.dataset.pavailId) {
    const pid = e.target.dataset.pavailId;
    store.updatePlayer(pid, {
      available: e.target.checked,
      status: e.target.checked ? 'available' : 'injured',
    });
    return;
  }
  if (e.target.matches('[data-keep-rival-reset]')) {
    store.state.ui.keepRivalOnReset = e.target.checked;
    return;
  }
  if (e.target.matches('[data-ux-rail-labels]')) {
    const enabled = store.setShowRailLabels(e.target.checked);
    toast(enabled ? 'Texto activado en paneles laterales' : 'Paneles compactos (solo iconos)');
    return;
  }
  if (e.target.matches('[data-rival-visible-cfg]')) {
    store.setRivalVisible(e.target.checked);
    return;
  }
  if (e.target.matches('[data-team-formation]')) {
    store.applyFormation(e.target.value);
    toast(`Esquema ${e.target.value}`);
    return;
  }
  if (e.target.matches('[data-rival-formation]')) {
    store.setRivalFormation(e.target.value);
    const p = store.state.ui.lastRivalAnalysis?.proposal;
    toast(p ? `${p.headline} · ${p.actionLabel}` : `Rival ${e.target.value}`, { durationMs: 3200 });
    return;
  }
  if (e.target.matches('[data-voice-mute-explain]')) {
    store.state.voice.muteInExplain = e.target.checked;
    store._persistVoicePrefs?.();
    store.notify('voice', false);
    return;
  }
  if (e.target.matches('[data-voice-uri]')) {
    store.setVoiceURI(e.target.value);
    toast(e.target.value ? 'Voz seleccionada' : 'Voz automática natural');
    return;
  }
  if (e.target.matches('[data-quarter-alerts]')) {
    store.setQuarterAlertsEnabled(e.target.checked);
    toast(e.target.checked ? 'Avisos cada ¼ de parte activados' : 'Avisos cada ¼ de parte desactivados');
    return;
  }
  if (e.target.matches('[data-p4-subwin-enabled]')) {
    store.setP4SubWindowConfig({ enabled: e.target.checked });
    toast(e.target.checked ? `Ventana de cambios P${store.getPeriodCount()} activada` : `Ventana de cambios P${store.getPeriodCount()} desactivada`);
    return;
  }
  if (e.target.matches('[data-format-duration-sec]')) {
    const res = store.updateMatchFormatOverrides({ periodDurationSec: Number(e.target.value) });
    if (res) toast(`Duración parte: ${res.periodDurationSec} s`);
    return;
  }
  if (e.target.matches('[data-format-blue-locks]')) {
    store.updateMatchFormatOverrides({ blueCardLocksRest: e.target.checked });
    toast(e.target.checked ? 'Tarjeta azul bloquea el resto del partido' : 'Tarjeta azul no bloquea el resto del partido');
    return;
  }
  if (e.target.matches('[data-format-strict-normative]')) {
    store.updateMatchFormatOverrides({ strictNormative: e.target.checked });
    toast(e.target.checked ? 'Normativa estricta activada (NCR activo)' : 'Normativa flexible (sin penalización NCR)');
    return;
  }
  if (e.target.matches('[data-format-test-mode]')) {
    store.updateMatchFormatOverrides({ testMode: e.target.checked });
    toast(e.target.checked ? 'Modo Test activado' : 'Modo Test desactivado');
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
  if (e.target.dataset.roleLockPlay && e.target.dataset.roleLockRole) {
    const playId = e.target.dataset.roleLockPlay;
    const role = e.target.dataset.roleLockRole;
    const pid = e.target.value || null;
    store.setPlayRoleLock(playId, role, pid);
    toast(pid ? `Rol ${role} fijado 🔒` : `Rol ${role} en automático`);
    return;
  }
  if (e.target.dataset.rivalStyleSel) {
    store.updateRivalStyle({ [e.target.dataset.rivalStyleSel]: e.target.value });
    const p = store.state.ui.lastRivalAnalysis?.proposal;
    if (p) toast(`${p.headline} · ${p.actionLabel}`, { durationMs: 3000 });
    return;
  }
  if ((e.target.id === 'drawer-import-players' || e.target.id === 'cfg-import-players') && e.target.files?.[0]) {
    try {
      const count = await store.importPlayersJSON(await e.target.files[0].text());
      toast(`Plantilla importada (${count} jugadores)`);
    } catch (err) {
      toast(err.message);
    }
    return;
  }
  if (e.target.id === 'cfg-import-rival' && e.target.files?.[0]) {
    try {
      const r = store.importRivalJSON(await e.target.files[0].text());
      const p = store.state.ui.lastRivalAnalysis?.proposal;
      toast(p ? `Rival importado: ${r.name} · ${p.actionLabel}` : `Rival importado: ${r.name} (${r.formation})`, { durationMs: 3200 });
    } catch (err) {
      toast(err.message);
    }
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
  if (e.target?.matches?.('[data-training-note-form]')) {
    e.preventDefault();
    const fd = new FormData(e.target);
    const playerId = String(fd.get('playerId') || '').trim();
    const drillId = String(e.target.dataset.drillId || fd.get('drillId') || '').trim() || null;
    const text = String(fd.get('text') || '').trim();
    if (!playerId || !text) {
      toast('Escribe una nota rápida para guardar');
      return;
    }
    const saved = store.addTrainingPlayerNote({ playerId, drillId, text });
    if (saved) {
      toast(`Nota guardada para ${saved.playerName}`, { durationMs: 2200 });
    }
    return;
  }
  if (e.target.dataset.playMetaForm) {
    e.preventDefault();
    const pid = e.target.dataset.playMetaForm;
    const fd = new FormData(e.target);
    const code = String(fd.get('code') || '').trim().toUpperCase();
    const title = String(fd.get('title') || '').trim();
    if (code.length < 2) {
      toast('Código demasiado corto (mín. 2 caracteres)');
      return;
    }
    if (!title) {
      toast('El nombre de la jugada es obligatorio');
      return;
    }
    store.updatePlayMeta(pid, {
      code,
      title,
      phase: fd.get('phase'),
      notes: String(fd.get('notes') || '').trim(),
      explanation: String(fd.get('explanation') || '').trim(),
    });
    toast(`Datos actualizados: ${code}`);
    return;
  }
  if (e.target.id === 'save-play-form') {
    e.preventDefault();
    const fd = new FormData(e.target);
    const code = String(fd.get('code') || '').trim().toUpperCase();
    const title = String(fd.get('title') || '').trim();
    if (code.length < 2) {
      toast('Escribe un código de jugada válido (mín. 2 caracteres)');
      e.target.querySelector('[name="code"]')?.focus();
      return;
    }
    if (!title) {
      toast('Escribe un nombre para la jugada');
      e.target.querySelector('[name="title"]')?.focus();
      return;
    }
    const play = store.saveCurrentBoardAsPlay({
      code,
      title,
      phase: fd.get('phase'),
      notes: String(fd.get('notes') || '').trim(),
      explanation: String(fd.get('explanation') || '').trim(),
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
    const p = store.addPlayer({ name: fd.get('name'), dorsal: fd.get('number'), primaryPos: fd.get('primarySlot') });
    if (p) {
      const conflict = store.getDuplicateDorsals().find((d) => Number(d.dorsal) === Number(p.dorsal ?? p.number));
      if (conflict) {
        toast(`${p.name} añadido — aviso: dorsal #${conflict.dorsal} duplicado (${conflict.players.map((pl) => pl.name).join(' y ')})`, { durationMs: 4200 });
      } else {
        toast(`${p.name} añadido a plantilla`);
      }
    }
  }
});

// ---- Pointer Events: Tokens Drag & Double-Tap Menu (STRICT Home vs Rival separation) ----
const tokenGestures = createTokenGestureController({
  isLocked: () => isTouchLocked(),
  isExplainMode: () => Boolean(store.state.ui.explainMode),
  isMoveToolActive: () => store.state.tool.active === 'move',
  getBenchSwapPlayerId: () => store.state.ui.benchSwapPlayerId,
  onBenchSwapHome: ({ tokenId }) => {
    const board = store.getActiveBoard();
    if (PART_IDS.includes(store.state.mode)) {
      const res = store.handleHomeTokenSwap(tokenId, store.state.ui.benchSwapPlayerId);
      if (res) toast(res.mode === 'live' ? `Entra ${res.playerName}` : `Programado descanso: ${res.playerName} (pulsa Aplicar 1)`);
    } else {
      const tok = (board.homeTokens || []).find((t) => t.id === tokenId);
      if (tok) {
        store.pushHistory();
        tok.playerId = store.state.ui.benchSwapPlayerId;
        store.state.ui.benchSwapPlayerId = null;
        store.notify('swap');
        toast(`Cambio en pizarra: ${store.getPlayerById(tok.playerId)?.name || ''}`);
      }
    }
  },
  onBenchSwapCancel: () => {
    store.state.ui.benchSwapPlayerId = null;
    store.notify('bench', false);
  },
  getPitchSwapTokenId: () => store.state.ui.pitchSwapTokenId,
  onPitchSwapHome: ({ fromTokenId, toTokenId }) => {
    const res = store.swapHomeTokensOnPitch(fromTokenId, toTokenId);
    if (res?.ok) {
      toast(`Permuta: ${res.nameA} ↔ ${res.nameB}`, {
        undoAction: () => {
          store.undo();
          toast('Permuta deshecha');
        },
      });
    }
  },
  onPitchSwapCancel: () => {
    store.cancelPitchSwap();
  },
  onDragStart: ({ tokenId, el }) => {
    activeDraggingTokenId = tokenId || null;
    stopPlayAnim();
    cancelBoardTransition();
    if (store.state.ui.selectedTokenId || store.state.ui.selectedVectorId) {
      store.clearSelection();
    }
    el?.classList.add('is-dragging');
    store.pushHistory();
  },
  onDragMove: ({ tokenId, clientX, clientY, rect }) => {
    const pt = metrics.screenToPitch(clientX - rect.left, clientY - rect.top);
    store.moveToken(tokenId, pt.x, pt.y);
  },
  onDragEnd: ({ el }) => {
    activeDraggingTokenId = null;
    el?.classList.remove('is-dragging');
    const board = store.getActiveBoard();
    renderTokensLayer(dom.tokens, store.state, board, metrics, {
      animate: false,
      motionFrame: null,
      draggingTokenId: null,
    });
    lastBoardSnapshot = snapshotBoardForMotion(board);
  },
  onSingleTap: ({ tokenId }) => {
    // Single tap NEVER opens a token popover; close unrelated open popover if any
    if (store.state.ui.selectedTokenId && store.state.ui.selectedTokenId !== tokenId) {
      store.clearSelection();
    } else if (store.state.ui.selectedVectorId) {
      store.clearSelection();
    }
  },
  onDoubleTap: ({ tokenId, team }) => {
    if (!store.state.ui.explainMode && (team === 'home' || team === 'away')) {
      store.selectToken(tokenId, team);
    }
  },
});

dom.tokens.addEventListener('pointerdown', (e) => {
  if (isTouchLocked()) return;
  const el = e.target.closest('.pitch-token');
  if (!el || store.state.tool.active !== 'move') return;
  const hit = resolveTokenHit(el, store.getActiveBoard());
  if (!hit) return;
  e.preventDefault();
  e.stopPropagation();

  const rect = dom.stage.getBoundingClientRect();
  const res = tokenGestures.handlePointerDown({
    pointerId: e.pointerId,
    clientX: e.clientX,
    clientY: e.clientY,
    hit,
    el,
    rect,
  });
  if (res.handled && res.action === 'pointer_down') {
    el.setPointerCapture?.(e.pointerId);
  }
});

dom.tokens.addEventListener('pointermove', (e) => {
  tokenGestures.handlePointerMove({
    pointerId: e.pointerId,
    clientX: e.clientX,
    clientY: e.clientY,
  });
});

dom.tokens.addEventListener('pointerup', (e) => {
  tokenGestures.handlePointerUp({
    pointerId: e.pointerId,
    clientX: e.clientX,
    clientY: e.clientY,
  });
});

dom.tokens.addEventListener('pointercancel', (e) => {
  tokenGestures.handlePointerCancel({ pointerId: e.pointerId });
});

// ---- Pointer Events: Bench-to-Pitch Drag & Drop (STRICT home-only target) ----
let benchDragGhost = null;
let benchHoverEl = null;

function clearBenchDragVisuals() {
  if (benchHoverEl) {
    benchHoverEl.classList.remove('is-drop-hover');
    benchHoverEl = null;
  }
  if (benchDragGhost) {
    benchDragGhost.remove();
    benchDragGhost = null;
  }
}

function setBenchDropHover(tokenId) {
  if (benchHoverEl) {
    benchHoverEl.classList.remove('is-drop-hover');
    benchHoverEl = null;
  }
  if (tokenId && dom.tokens) {
    const nextEl = dom.tokens.querySelector(`.pitch-token.token-home[data-token-id="${CSS.escape(tokenId)}"]`);
    if (nextEl) {
      nextEl.classList.add('is-drop-hover');
      benchHoverEl = nextEl;
    }
  }
  if (benchDragGhost) {
    benchDragGhost.classList.toggle('is-over-target', Boolean(benchHoverEl));
  }
}

function resolveHomeBenchDropTarget(clientX, clientY) {
  if (!dom.tokens) return null;
  const board = store.getActiveBoard();
  const directEl = document.elementFromPoint(clientX, clientY)?.closest?.('.pitch-token');
  if (directEl) {
    const hit = resolveTokenHit(directEl, board);
    // Strict home vs rival isolation: if pointer is over a rival/ball/cone token, NEVER redirect to home
    return hit && hit.team === 'home' ? hit : null;
  }
  // Forgiving 36px touch radius ONLY across home tokens when hovering empty turf
  let best = null;
  let bestDist = 36;
  const homeEls = dom.tokens.querySelectorAll('.pitch-token.token-home');
  for (const el of homeEls) {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const d = Math.hypot(clientX - cx, clientY - cy);
    if (d <= bestDist) {
      const hit = resolveTokenHit(el, board);
      if (hit && hit.team === 'home') {
        bestDist = d;
        best = hit;
      }
    }
  }
  return best;
}

let benchDragPlayerId = null;

const benchDrag = createBenchDragController({
  isLocked: () => isTouchLocked(),
  isExplainMode: () => Boolean(store.state.ui.explainMode),
  resolveHomeDropTarget: (x, y) => resolveHomeBenchDropTarget(x, y),
  onDragStart: ({ playerId, dorsal, playerName, clientX, clientY }) => {
    clearBenchDragVisuals();
    benchDragPlayerId = playerId || null;
    store.setSubHoverPreview(null, null);
    if (store.state.ui.selectedTokenId || store.state.ui.selectedVectorId) {
      store.clearSelection();
    }
    const ghost = document.createElement('div');
    ghost.className = 'bench-drag-ghost';
    const disc = document.createElement('span');
    disc.className = 'bench-disc';
    disc.style.background = store.state.match.homeColor || '#c8102e';
    disc.textContent = String(dorsal || '');
    const nameEl = document.createElement('span');
    nameEl.className = 'bench-name';
    nameEl.textContent = String(playerName || '');
    ghost.append(disc, nameEl);
    ghost.style.left = `${clientX}px`;
    ghost.style.top = `${clientY}px`;
    document.body.appendChild(ghost);
    benchDragGhost = ghost;
  },
  onDragMove: ({ clientX, clientY }) => {
    if (benchDragGhost) {
      benchDragGhost.style.left = `${clientX}px`;
      benchDragGhost.style.top = `${clientY}px`;
    }
  },
  onHoverChange: (tokenId) => {
    setBenchDropHover(tokenId);
    store.setSubHoverPreview(tokenId, benchDragPlayerId);
  },
  onDropOnHome: ({ playerId, tokenId }) => {
    clearBenchDragVisuals();
    benchDragPlayerId = null;
    store.setSubHoverPreview(null, null);
    const board = store.getActiveBoard();
    if (PART_IDS.includes(store.state.mode)) {
      const res = store.handleHomeTokenSwap(tokenId, playerId);
      if (res) {
        toast(res.mode === 'live' ? `Entra ${res.playerName}` : `Programado descanso: ${res.playerName}`);
      }
    } else {
      const tok = (board.homeTokens || []).find((t) => t.id === tokenId);
      if (tok) {
        store.pushHistory();
        tok.playerId = playerId;
        store.state.ui.benchSwapPlayerId = null;
        store.notify('swap');
        toast(`Cambio en pizarra: ${store.getPlayerById(playerId)?.name || ''}`);
      }
    }
  },
  onDropCancel: () => {
    clearBenchDragVisuals();
    benchDragPlayerId = null;
    store.setSubHoverPreview(null, null);
    if (store.state.ui.benchSwapPlayerId) {
      store.state.ui.benchSwapPlayerId = null;
      store.notify('bench', false);
    }
  },
});

if (dom.hudBottom) {
  dom.hudBottom.addEventListener('pointerdown', (e) => {
    const chip = e.target.closest('[data-bench-player-id]');
    if (!chip || chip.disabled) return;
    if (isTouchLocked() || store.state.ui.explainMode || store.state.mode === 'config' || store.state.ui.activeDrawer) {
      return;
    }
    const benchTop = dom.hudBottom.getBoundingClientRect().top;
    benchDrag.handlePointerDown({
      pointerId: e.pointerId,
      playerId: chip.dataset.benchPlayerId,
      playerName: chip.dataset.benchName || '',
      dorsal: chip.dataset.benchDorsal || '',
      clientX: e.clientX,
      clientY: e.clientY,
      benchTop,
    });
  });
}

document.addEventListener('pointermove', (e) => {
  const res = benchDrag.handlePointerMove({
    pointerId: e.pointerId,
    clientX: e.clientX,
    clientY: e.clientY,
  });
  if (res.action === 'bench_drag_move') {
    e.preventDefault();
  }
}, { passive: false });

document.addEventListener('pointerup', (e) => {
  benchDrag.handlePointerUp({
    pointerId: e.pointerId,
    clientX: e.clientX,
    clientY: e.clientY,
  });
});

document.addEventListener('pointercancel', (e) => {
  benchDrag.handlePointerCancel({ pointerId: e.pointerId });
});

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

  if (activeTool === 'zone') {
    dom.vector.setPointerCapture(e.pointerId);
    zonePreview = {
      pointerId: e.pointerId,
      rect,
      zone: {
        x0: pt.x,
        y0: pt.y,
        x1: pt.x,
        y1: pt.y,
        color: store.state.tool.color || '#22c55e',
        label: store.state.ui.zoneLabel ?? '2×1',
        shape: store.state.ui.zoneShape || 'rect',
      },
    };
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
  if (zonePreview && e.pointerId === zonePreview.pointerId) {
    const pt = metrics.screenToPitch(e.clientX - zonePreview.rect.left, e.clientY - zonePreview.rect.top);
    zonePreview.zone.x1 = pt.x;
    zonePreview.zone.y1 = pt.y;
    renderPitchOverlays(dom.overlay, store.state, store.getActiveBoard(), metrics, zonePreview.zone);
    return;
  }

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
  if (zonePreview && e.pointerId === zonePreview.pointerId) {
    const z = zonePreview.zone;
    zonePreview = null;
    if (Math.abs(z.x1 - z.x0) > 0.04 && Math.abs(z.y1 - z.y0) > 0.05) {
      store.addZone(z);
      toast(z.label ? `Zona «${z.label}» añadida` : 'Zona añadida');
    } else {
      renderPitchOverlays(dom.overlay, store.state, store.getActiveBoard(), metrics, null);
    }
    return;
  }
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

dom.stage.addEventListener('pointerdown', (e) => {
  if (playAnimTimer) {
    stopPlayAnim();
    toast('Reproducción detenida');
  }
  if (e.target === dom.stage || e.target.closest('#pitch-layer')) {
    tokenGestures.reset();
    if (store.state.ui.benchSwapPlayerId) {
      store.state.ui.benchSwapPlayerId = null;
      store.notify('bench', false);
    }
    if (store.state.ui.pitchSwapTokenId) {
      store.cancelPitchSwap();
    }
    store.clearSelection();
  }
});

// Horizontal swipe gesture inside Charla de vestuario (v2.28)
if (dom.lockerBriefing) {
  let lbSwipe = null;
  dom.lockerBriefing.addEventListener('pointerdown', (e) => {
    if (!store.state.ui.lockerBriefingOpen) return;
    if (e.target.closest('button, input, select, textarea, a')) return;
    if (!e.target.closest('.lb-sheet')) return;
    lbSwipe = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: Date.now() };
  });
  const endLbSwipe = (e) => {
    if (!lbSwipe || e.pointerId !== lbSwipe.id) return;
    const dx = e.clientX - lbSwipe.x0;
    const dy = e.clientY - lbSwipe.y0;
    const dt = Date.now() - lbSwipe.t0;
    lbSwipe = null;
    if (!store.state.ui.lockerBriefingOpen) return;
    if (dt < 750 && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      if (lockerAnimTimer) {
        window.clearInterval(lockerAnimTimer);
        lockerAnimTimer = null;
      }
      const cur = store.state.ui.lockerBriefingSlide || 0;
      const next = dx < 0 ? Math.min(2, cur + 1) : Math.max(0, cur - 1);
      if (next !== cur) {
        store.setLockerBriefingSlide(next);
      }
    }
  };
  dom.lockerBriefing.addEventListener('pointerup', endLbSwipe);
  dom.lockerBriefing.addEventListener('pointercancel', () => { lbSwipe = null; });
}

document.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) store.redo(); else store.undo();
  } else if (e.key === 'Escape') {
    if (playAnimTimer) {
      stopPlayAnim();
      toast('Reproducción detenida');
      return;
    }
    if (lineupVideoModal?.isOpen) {
      lineupVideoModal.close();
      return;
    }
    if (store.state.ui.launchPickerOpen) {
      store.closeLaunchPicker();
      return;
    }
    if (store.state.ui.trainingOpen) {
      voiceCoach.stopAll?.();
      store.closeTrainingModal();
      return;
    }
    if (store.isBlockingStageScreenOpen()) {
      const st = store.getNavStage();
      if (st === 'match-create') store.openMatchMenu();
      else if (st === 'match-menu' || st === 'training-menu') store.openTeamHub();
      else if (st === 'team-editor' && !store.state.ui.teamEditor?.required) store.openTeamSelector();
      return;
    }
    if (store.state.ui.lockerBriefingOpen) {
      if (lockerAnimTimer) {
        window.clearInterval(lockerAnimTimer);
        lockerAnimTimer = null;
      }
      voiceCoach.stopAll?.();
      store.closeLockerBriefing();
      return;
    }
    if (store.state.ui.partsQuickOpen) {
      store.closePartsQuick();
      return;
    }
    if (store.state.ui.partsOverviewOpen) {
      store.closePartsOverview();
      return;
    }
    if (store.state.ui.gestureGuideOpen) {
      store.closeGestureGuide({ markSeen: true });
      return;
    }
    if (store.state.ui.setupWizard) {
      store.closeSetupWizard();
      return;
    }
    if (store.state.ui.explainMode) store.setExplainMode(false);
    else if (store.state.mode === 'config') store.closeConfig();
    else if (store.state.ui.activeDrawer) store.setDrawer(null);
    else if (store.state.ui.leftRailOpen) store.setLeftRailOpen(false);
    else if (store.state.ui.rightRailOpen) store.setRightRailOpen(false);
    else if (store.state.ui.notesOpen) store.setNotesOpen(false);
    else if (store.state.ui.pitchSwapTokenId) store.cancelPitchSwap();
    else if (store.state.ui.breakTimer) store.dismissBreakTimer();
    else store.clearSelection();
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && !isTouchLocked()) {
    if (store.state.ui.selectedVectorId) store.deleteVector(store.state.ui.selectedVectorId);
    else if (store.state.ui.selectedTokenId) store.deleteToken(store.state.ui.selectedTokenId);
  }
});

new ResizeObserver(() => render('resize')).observe(dom.stage);

function syncRightHandleIfNeeded() {
  if (store.isBlockingStageScreenOpen() || store.state.ui.rightRailOpen || store.state.ui.explainMode || store.state.ui.activeDrawer || store.state.ui.partsOverviewOpen || store.state.ui.partsQuickOpen || store.state.ui.lockerBriefingOpen || store.state.ui.trainingOpen || store.state.ui.launchPickerOpen || store.state.mode === 'config') return;
  const s = store.getRightRailAlertSummary();
  const key = `${s.hasCritical ? 1 : 0}:${s.hasSuggestion ? 1 : 0}:${s.alertCount}`;
  if (key !== lastHandleCriticalKey) {
    lastHandleCriticalKey = key;
    updateRightEdgeHandleOnly(store);
  }
}

function handleTrainingTimerTick() {
  if (!store.isTrainingMode() || !store.state.ui.trainingActive?.timer?.running) return;
  const res = store.tickTrainingTimerLive(Date.now());
  updateTrainingClockOnly(store);
  updateTrainingTimerPillOnly(store);
  if (res?.cue?.speech) {
    toast(res.cue.speech, { durationMs: 2600 });
    if (store.shouldSpeakTraining?.()) {
      voiceCoach.say(res.cue.speech, { priority: 'high', force: true, key: `tr_${res.cue.kind}_${Date.now()}` });
    }
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    wakeLock.handleVisibilityChange();
    if (store.isTrainingMode()) {
      handleTrainingTimerTick();
    } else {
      updateClockOnly(store.getLiveElapsedSec());
      updateMatchProgressOnly(store);
      handlePeriodEndCheck();
      handleBreakTimerTick();
      syncRightHandleIfNeeded();
    }
  }
});

window.setInterval(() => {
  if (store.isTrainingMode()) {
    if (store.state.ui.trainingActive?.timer?.running) {
      handleTrainingTimerTick();
    }
    return;
  }
  if (store.state.match.clock?.running) {
    updateClockOnly(store.getLiveElapsedSec());
    updateMatchProgressOnly(store);
    handlePeriodEndCheck();
    syncRightHandleIfNeeded();
  }
  if (store.state.ui.breakTimer) {
    handleBreakTimerTick();
  }
}, 250);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadingForSw) return;
    reloadingForSw = true;
    window.location.reload();
  });
  navigator.serviceWorker
    .register('./public/sw.js')
    .then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) {
        showSwUpdateBanner(reg.waiting);
      }
      reg.addEventListener('updatefound', () => {
        const next = reg.installing;
        if (!next) return;
        next.addEventListener('statechange', () => {
          if (next.state === 'installed' && navigator.serviceWorker.controller) {
            showSwUpdateBanner(next);
          }
        });
      });
    })
    .catch(() => {});
}

render('init');
store.hydrate().then(() => {
  supabaseAdapter.updateConfig(store.state.syncConfig);
  const startupStage = store.resolveStartupStage();
  if (!startupStage) {
    store.maybeShowGestureGuideOnFirstVisit();
  }
});
