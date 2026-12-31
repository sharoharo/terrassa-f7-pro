/**
 * z-26: Píldora flotante del Cronómetro de Series en Modo Entrenamiento (Terrassa F7 Pro v2.29).
 * Aparece sobre la parte superior del campo mientras un ejercicio está cargado en la pizarra.
 * Permite arrancar/pausar, saltar fase, reiniciar serie, pasar al siguiente ejercicio de la sesión
 * o restaurar intacto el partido anterior en 1 toque.
 */

import { formatTrainingClock } from '../engines/trainingEngine.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from './icons.js';

export function renderTrainingTimerPill(container, store) {
  if (!container) return;
  const { state } = store;
  const active = state.ui.trainingActive;
  const inTraining = typeof store.isTrainingMode === 'function' ? store.isTrainingMode() : Boolean(active);
  const blocked = Boolean(
    !inTraining ||
    !active ||
    state.ui.explainMode ||
    state.mode === 'config' ||
    state.ui.activeDrawer ||
    state.ui.trainingOpen ||
    state.ui.launchPickerOpen ||
    state.ui.lockerBriefingOpen ||
    state.ui.partsOverviewOpen ||
    state.ui.partsQuickOpen
  );

  if (blocked) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  const t = active.timer;
  const isWork = t.phase === 'work';
  const isRest = t.phase === 'rest';
  const isDone = t.phase === 'done';
  const isTransition = Boolean(active.isTransition);
  const isUrgent = !isDone && t.running && t.remainingSec > 0 && t.remainingSec <= 10;
  const phaseLabel = isDone ? 'COMPLETADO' : isWork ? (isTransition ? 'AGUA + F/H/V' : 'TRABAJO') : 'DESCANSO';
  const phaseCls = isDone ? 'is-done' : isWork ? (isTransition ? 'is-transition' : 'is-work') : 'is-rest';
  const sessionIds = Array.isArray(state.ui.trainingSessionIds) ? state.ui.trainingSessionIds : [];
  const hasNextInSession = sessionIds.length > 1 && sessionIds.includes(active.drillId);
  const voiceOn = state.ui.trainingVoiceEnabled !== false;
  const mainBtnLabel = isDone ? 'Repetir serie' : t.running ? 'Pausar serie' : 'Empezar serie';
  const badgePrefix = isTransition ? 'ENTRENO · 5M TRANSICIÓN' : 'ENTRENO';

  container.hidden = false;
  container.innerHTML = `
    <div class="tr-pill ${phaseCls} ${isUrgent ? 'is-urgent' : ''}" role="region" aria-label="Cronómetro de entrenamiento">
      <div class="tr-pill-top">
        <span class="tr-pill-badge">${badgePrefix} · S${t.currentSeries}/${t.totalSeries} · ${phaseLabel}</span>
        <strong id="training-clock-readout" class="tr-pill-time">${formatTrainingClock(t.remainingSec)}</strong>
      </div>
      <div class="tr-pill-sub">${escapeHtml(active.drillTitle)}</div>
      <div class="tr-pill-actions">
        <button type="button" class="tr-pbtn is-main ${t.running ? 'is-running' : ''}" data-action="training:timerToggle" title="${mainBtnLabel}" aria-label="${mainBtnLabel}">
          ${icon(t.running ? 'pause' : 'play', 'hud-ico-xs')}<span>${mainBtnLabel}</span>
        </button>
        <button type="button" class="tr-pbtn" data-action="training:timerSkip" ${isDone ? 'disabled' : ''} title="Saltar a la siguiente fase (trabajo/descanso)">
          ${icon('next', 'hud-ico-xs')}
        </button>
        <button type="button" class="tr-pbtn" data-action="training:timerReset" title="Reiniciar series de este ejercicio">
          ${icon('reset', 'hud-ico-xs')}
        </button>
        <button type="button" class="tr-pbtn ${voiceOn ? 'is-voice-on' : 'is-voice-off'}" data-action="training:toggleVoice" title="${voiceOn ? 'Indicaciones por voz activadas (toca para silenciar)' : 'Indicaciones por voz silenciadas (toca para activar)'}" aria-pressed="${voiceOn}">
          ${icon(voiceOn ? 'volume' : 'volumeMute', 'hud-ico-xs')}<span>${voiceOn ? 'Voz' : 'Sin voz'}</span>
        </button>
        ${
          hasNextInSession
            ? `<button type="button" class="tr-pbtn is-next" data-action="training:nextDrill" title="Cargar siguiente ejercicio de tu sesión"><span>Sig. ej.</span></button>`
            : ''
        }
        <button type="button" class="tr-pbtn" data-action="training:open" title="Abrir planificador de entrenamiento">
          ${icon('cone', 'hud-ico-xs')}
        </button>
        <button type="button" class="tr-pbtn is-exit" data-action="training:exit" title="Salir del entrenamiento y restaurar tu partido intacto">
          ${icon('close', 'hud-ico-xs')}
        </button>
      </div>
    </div>
  `;
}

export function updateTrainingTimerPillOnly(store) {
  const active = store.state.ui.trainingActive;
  if (!active) return;
  const el = document.getElementById('training-clock-readout');
  if (!el) return;
  el.textContent = formatTrainingClock(active.timer.remainingSec);
  const pill = el.closest('.tr-pill');
  if (pill) {
    const t = active.timer;
    pill.classList.toggle('is-urgent', t.phase !== 'done' && t.running && t.remainingSec > 0 && t.remainingSec <= 10);
  }
}
