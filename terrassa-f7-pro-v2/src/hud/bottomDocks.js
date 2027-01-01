/**
 * Franja inferior v2.3:
 *   - Barra limpia de `BANQUILLO` (cambios rápidos)
 *   - Botón `Mic` tap-to-talk (1 toque abre, otro cierra, swipe cancela)
 *   - Etiqueta discreta `v2.3` (o `TEST` cuando está activo el modo 4×90 s)
 */

import { APP_VERSION } from '../data/defaults.js';
import { PART_IDS, formatDurationShort } from '../state/store.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from './icons.js';

export function sortBenchByPriority(bench = [], getStats = () => ({ partsCount: 0, playedSec: 0 }), { strictNorm = true, minReq = 2 } = {}) {
  return [...bench].sort((a, b) => {
    const blockedA = a.available === false || a.status !== 'available';
    const blockedB = b.available === false || b.status !== 'available';
    if (blockedA !== blockedB) return blockedA ? 1 : -1;

    const stA = getStats(a.id) || { partsCount: 0, playedSec: 0 };
    const stB = getStats(b.id) || { partsCount: 0, playedSec: 0 };

    if (!blockedA && strictNorm && minReq > 0) {
      const needA = Math.max(0, minReq - (stA.partsCount || 0));
      const needB = Math.max(0, minReq - (stB.partsCount || 0));
      if (needA !== needB) return needB - needA;
    }

    if ((stA.partsCount || 0) !== (stB.partsCount || 0)) {
      return (stA.partsCount || 0) - (stB.partsCount || 0);
    }
    if ((stA.playedSec || 0) !== (stB.playedSec || 0)) {
      return (stA.playedSec || 0) - (stB.playedSec || 0);
    }
    return (Number(a.dorsal ?? a.number) || 99) - (Number(b.dorsal ?? b.number) || 99);
  });
}

export function renderBottomDocks(container, store) {
  const { state } = store;

  if (store.isTrainingMode?.()) {
    renderTrainingBottomBar(container, store);
    return;
  }

  if (state.ui.explainMode) {
    renderExplainBottomBar(container, store);
    return;
  }

  const activePart = store.getCurrentPart();
  const board = store.getActiveBoard();
  const onPitch = new Set((board.homeTokens || []).map((t) => t.playerId).filter(Boolean));
  const rawBench = state.match.players.filter((p) => !onPitch.has(p.id));
  const selected = state.ui.benchSwapPlayerId;
  const pitchSwapId = state.ui.pitchSwapTokenId;
  const pendingCount = activePart?.pendingSubs?.length || 0;
  const isPart = PART_IDS.includes(state.mode);
  const isLive = activePart ? store.isCurrentSubWindowLive(activePart) : true;
  const periodCount = store.getPeriodCount ? store.getPeriodCount() : 4;
  const strictNorm = state.match.competitionRules?.strictNormative !== false && state.match.strictNormative !== false;
  const minReq = Math.min(periodCount, Math.max(0, Number(state.match.competitionRules?.minPeriodsPerPlayer ?? 2)));
  const testTag = state.match.testMode
    ? `TEST ${periodCount}×${formatDurationShort(store.getPeriodDurationSec())}`
    : APP_VERSION;

  const statsCache = new Map();
  const getStats = (pid) => {
    if (!statsCache.has(pid)) {
      statsCache.set(
        pid,
        store.getPlayerMatchStats ? store.getPlayerMatchStats(pid) : { partsCount: 0, realMinutes: 0, playedSec: 0, minReq }
      );
    }
    return statsCache.get(pid);
  };

  const bench = sortBenchByPriority(rawBench, getStats, { strictNorm, minReq });

  const benchChips = bench
    .map((p) => {
      const blocked = p.available === false || p.status !== 'available';
      const num = p.dorsal ?? p.number;
      const stats = getStats(p.id);
      const underMin = !blocked && strictNorm && minReq > 0 && stats.partsCount < minReq;
      const loadText = strictNorm && minReq > 0
        ? `${stats.partsCount}/${minReq}p`
        : stats.playedSec >= 60
          ? `${Math.round(stats.playedSec / 60)}m`
          : `${stats.partsCount}p`;
      const loadClass = underMin ? 'is-under' : stats.partsCount >= minReq && minReq > 0 ? 'is-met' : '';
      const minSummary = stats.playedSec > 0 ? ` · ${stats.realMinutes} min` : '';
      return `
        <button
          type="button"
          class="bench-chip ${selected === p.id ? 'is-selected' : ''} ${blocked ? 'is-locked' : ''} ${underMin ? 'is-need-min' : ''}"
          data-action="bench:select:${p.id}"
          ${blocked ? 'disabled' : `data-bench-player-id="${p.id}" data-bench-dorsal="${num}" data-bench-name="${escapeHtml(p.name)}"`}
          title="#${num} ${escapeHtml(p.name)} (${escapeHtml(p.primaryPos || p.primarySlot)}) · ${stats.partsCount}/${minReq}p${minSummary}${isPart && !isLive ? ' — cambio programado al descanso' : ' — arrastra al campo o toca para cambiar'}"
        >
          <span class="bench-disc" style="background:${state.match.homeColor}">${num}</span>
          <span class="bench-name">${escapeHtml(p.name)}</span>
          ${!blocked ? `<span class="bench-load ${loadClass}" aria-label="${stats.partsCount} de ${minReq} partes">${loadText}</span>` : ''}
          ${p.status === 'blue_card' ? '<span class="mini-tag is-blue">AZ</span>' : p.status === 'injured' ? '<span class="mini-tag is-inj">LES</span>' : p.available === false ? '<span class="mini-tag is-inj">AUS</span>' : p.status === 'red_card' ? '<span class="mini-tag is-red">R</span>' : ''}
        </button>
      `;
    })
    .join('');

  const leftLabelHtml = pitchSwapId
    ? `<button type="button" class="bench-label is-picking is-pitch-swap bench-cancel-btn" data-action="pitchSwap:cancel" title="Cancelar permuta de posiciones"><span>PERMUTAR?</span>${icon('close', 'hud-ico-2xs')}</button>`
    : selected
      ? `<button type="button" class="bench-label is-picking bench-cancel-btn" data-action="bench:cancel" title="Cancelar cambio"><span>TITULAR?</span>${icon('close', 'hud-ico-2xs')}</button>`
      : '<span class="bench-label">BANQUILLO</span>';

  const voiceMode = state.voice?.mode || 'alerts';
  const voiceStateMeta = {
    all:    { label: 'Activo',   icon: 'volume',    cls: 'is-voice-all',    title: 'Voz: Activo (todas las locuciones) — pulsa para cambiar a Alertas' },
    alerts: { label: 'Alertas',  icon: 'volume',    cls: 'is-voice-alerts', title: 'Voz: Alertas (solo avisos clave) — pulsa para silenciar' },
    off:    { label: 'Silencio', icon: 'volumeOff', cls: 'is-voice-off',    title: 'Voz: Silencio — pulsa para activar voz' },
  };
  const vMeta = voiceStateMeta[voiceMode] || voiceStateMeta.alerts;

  container.innerHTML = `
    <div class="bench-strip-wrap">
      <div class="bench-version-tag ${state.match.testMode ? 'is-test' : ''}" title="Terrassa F7 Pro ${APP_VERSION}">
        ${escapeHtml(testTag)}
      </div>

      <div class="bench-bar" role="region" aria-label="Banquillo y cambios">
        ${leftLabelHtml}
        <div class="bench-scroll">
          ${benchChips || '<span class="muted-xs">Sin suplentes</span>'}
        </div>
        ${pendingCount && activePart ? `<button type="button" class="apply-subs-btn" data-action="subs:apply:${activePart.id}">${icon('check', 'hud-ico-2xs')}<span>${pendingCount}</span></button>` : ''}
      </div>

      <button
        type="button"
        class="bottom-explain-btn"
        data-action="explain:toggle"
        title="Modo Explicación (charla al descanso)"
        aria-label="Modo Explicación"
      >
        ${icon('present', 'hud-ico-sm')}
      </button>

      <button
        type="button"
        class="bottom-voice-btn ${vMeta.cls}"
        data-action="voice:quickCycle"
        data-voice-state="${voiceMode}"
        title="${vMeta.title}"
        aria-label="Volumen de voz: ${vMeta.label}"
        aria-pressed="${voiceMode !== 'off'}"
      >
        ${icon(vMeta.icon, 'hud-ico-sm')}
        <span class="bottom-voice-lbl">${vMeta.label}</span>
        <span class="voice-dot dot-${voiceMode}" aria-hidden="true"></span>
      </button>

      <button
        type="button"
        class="bottom-mic-btn mic-btn ${state.voice.listening ? 'is-listening' : ''}"
        data-action="voice:mic"
        data-voice-tap="true"
        title="Tap-to-talk (1 toque abre, otro cierra, deslizar cancela)"
        aria-label="${state.voice.listening ? 'Detener voz' : 'Hablar comando de voz'}"
      >
        ${icon('mic', 'hud-ico-sm')}
      </button>
    </div>
  `;
}

function renderExplainBottomBar(container, store) {
  const { state } = store;
  const stepInfo = store.getActivePlayStepInfo();
  const hasSteps = Boolean(stepInfo && stepInfo.total > 1);
  const locked = state.ui.explainLocked;
  const notesOpen = state.ui.explainNotesOpen;
  const noteText = store.getCurrentExplainNote();
  const activeP = Math.max(1, Number(state.match.clock?.period) || 1);
  const stepBadge = stepInfo
    ? `Paso ${stepInfo.index + 1}/${stepInfo.total}`
    : state.mode.startsWith('part')
      ? `PARTE ${state.mode.replace('part', '')}`
      : `PARTE ${activeP}`;

  const notesDrawer = notesOpen
    ? `
      <div class="explain-notes-pop" role="region" aria-label="Notas del entrenador">
        <div class="explain-notes-head">
          <span class="ico-inline">${icon('notebook', 'hud-ico-sm')}<span>Chuleta entrenador ${stepInfo ? `· ${escapeHtml(stepInfo.step?.label || stepBadge)}` : ''}</span></span>
          <button type="button" class="icon-btn-xs" data-action="explain:toggleNotes" aria-label="Cerrar notas">${icon('close', 'hud-ico-xs')}</button>
        </div>
        <p class="explain-notes-text">${escapeHtml(noteText)}</p>
      </div>
    `
    : '';

  const isPlaying = Boolean(state.ui.playAnimPlaying);
  const isGuided = Boolean(state.ui.guidedBriefingActive);
  const isMirrored = Boolean(state.ui.activePlayMirrored);

  container.innerHTML = `
    <div class="explain-dock-wrap">
      ${notesDrawer}
      <div class="explain-bar" role="toolbar" aria-label="Controles de Modo Explicación">
        <button type="button" class="explain-btn-lg ${notesOpen ? 'is-active' : ''}" data-action="explain:toggleNotes" title="Notas del entrenador" aria-label="Notas del entrenador">
          ${icon('note', 'hud-ico')}
        </button>

        <button type="button" class="explain-btn-lg" data-action="step:prev" ${hasSteps ? '' : 'disabled'} title="Paso anterior" aria-label="Paso anterior">
          ${icon('prev', 'hud-ico')}
        </button>

        ${
          hasSteps
            ? `<button type="button" class="explain-btn-lg ${isPlaying ? 'is-active' : ''}" data-action="play:toggleAnim" title="${isPlaying ? 'Detener secuencia' : 'Reproducir secuencia en bucle'}" aria-label="${isPlaying ? 'Detener' : 'Reproducir'}">
                 ${icon(isPlaying ? 'stop' : 'play', 'hud-ico')}
               </button>`
            : ''
        }

        <div class="explain-step-indicator" aria-live="polite">
          <strong>${escapeHtml(stepBadge)}</strong>
          ${stepInfo?.step?.label ? `<span>${escapeHtml(stepInfo.step.label)}</span>` : ''}
        </div>

        <button type="button" class="explain-btn-lg" data-action="step:next" ${hasSteps ? '' : 'disabled'} title="Paso siguiente" aria-label="Paso siguiente">
          ${icon('next', 'hud-ico')}
        </button>

        <button type="button" class="explain-btn-lg ${isMirrored ? 'is-active' : ''}" data-action="play:mirror" title="Espejo izquierda ↔ derecha" aria-label="Espejo">
          ${icon('flip', 'hud-ico')}
        </button>

        ${
          state.ui.activePlaybookId
            ? `<button type="button" class="explain-btn-lg ${isGuided ? 'is-active' : ''}" data-action="play:toggleGuided" title="${isGuided ? 'Detener charla guiada paso a paso' : 'Charla guiada paso a paso con voz y halo'}" aria-label="${isGuided ? 'Detener charla guiada' : 'Charla guiada'}">
                 ${icon(isGuided ? 'stop' : 'present', 'hud-ico')}
               </button>
               <button type="button" class="explain-btn-lg ${state.ui.speakingPlayId === state.ui.activePlaybookId ? 'is-active' : ''}" data-action="play:speakActive" title="${state.ui.speakingPlayId === state.ui.activePlaybookId ? 'Detener lectura' : 'Leer jugada en voz alta'}" aria-label="${state.ui.speakingPlayId === state.ui.activePlaybookId ? 'Detener voz' : 'Leer jugada'}">
                 ${icon(state.ui.speakingPlayId === state.ui.activePlaybookId ? 'stop' : 'volume', 'hud-ico')}
               </button>`
            : ''
        }

        <button type="button" class="explain-btn-lg ${locked ? 'is-locked-on' : 'is-unlocked'}" data-action="explain:toggleLock" title="${locked ? 'Desbloquear arrastre' : 'Bloquear arrastre'}" aria-label="${locked ? 'Desbloquear táctil' : 'Bloquear táctil'}">
          ${icon(locked ? 'lock' : 'unlock', 'hud-ico')}
        </button>

        <button type="button" class="explain-btn-lg mic-btn ${state.voice.listening ? 'is-listening' : ''}" data-action="voice:mic" data-voice-tap="true" title="Tap-to-talk" aria-label="Comando de voz">
          ${icon('mic', 'hud-ico')}
        </button>

        <button type="button" class="explain-btn-lg is-exit" data-action="explain:exit" title="Salir de Modo Explicación" aria-label="Salir">
          ${icon('exit', 'hud-ico-sm')}
          <span>Salir</span>
        </button>
      </div>
    </div>
  `;
}

function renderTrainingBottomBar(container, store) {
  const { state } = store;
  const active = state.ui.trainingActive;
  const t = active?.timer || null;
  const hasTimer = Boolean(t);
  const isRunning = Boolean(t?.running);
  const isDone = Boolean(t?.phase === 'done');
  const drillIndex = Number(active?.drillIndex ?? state.ui.trainingDrillIndex ?? 0);
  const totalDrills = Number(active?.totalDrills || state.ui.resolvedTraining?.drills?.length || state.ui.trainingSessionIds?.length || 1);
  const hasMultiDrills = totalDrills > 1;
  const canPrevDrill = hasMultiDrills && drillIndex > 0;
  const canNext = hasTimer && (!isDone || hasMultiDrills);
  const speaking = Boolean(state.training?.speaking);
  const mainLabel = isRunning ? 'Pausar' : 'Iniciar';
  const mainIcon = isRunning ? 'pause' : 'play';

  container.innerHTML = `
    <div class="tr-bottom-wrap" role="region" aria-label="Controles del Ejecutor de Entreno">
      <div class="bench-version-tag is-training-ver" title="Terrassa F7 Pro ${APP_VERSION}">
        ${escapeHtml(APP_VERSION)}
      </div>

      <div class="tr-bottom-controls ${hasMultiDrills ? 'has-stepper' : ''}" role="toolbar" aria-label="Controles de ejercicio y series">
        ${
          hasMultiDrills
            ? `<button
                type="button"
                class="tr-ctrl-btn is-step"
                data-action="training:prevDrill"
                ${canPrevDrill ? '' : 'disabled'}
                title="Ejercicio anterior de la sesión"
                aria-label="Ejercicio anterior"
              >
                ${icon('prev', 'hud-ico-xs')}
              </button>`
            : ''
        }

        <button
          type="button"
          class="tr-ctrl-btn is-primary ${isRunning ? 'is-running' : ''}"
          data-action="training:timerToggle"
          ${hasTimer ? '' : 'disabled'}
          title="${isRunning ? 'Pausar cronómetro de serie' : isDone ? 'Iniciar de nuevo las series' : 'Iniciar cronómetro de serie'}"
          aria-label="${mainLabel} serie"
        >
          ${icon(mainIcon, 'hud-ico-xs')}
          <span>${mainLabel}</span>
        </button>

        <button
          type="button"
          class="tr-ctrl-btn"
          data-action="training:timerSkip"
          ${canNext ? '' : 'disabled'}
          title="${isDone && hasMultiDrills ? 'Cargar siguiente ejercicio de la sesión' : 'Pasar a la siguiente fase o serie'}"
          aria-label="Siguiente fase o serie"
        >
          ${icon('next', 'hud-ico-xs')}
          <span>Siguiente</span>
        </button>

        <button
          type="button"
          class="tr-ctrl-btn"
          data-action="training:timerReset"
          ${hasTimer ? '' : 'disabled'}
          title="Repetir / reiniciar series de esta tarea"
          aria-label="Repetir serie"
        >
          ${icon('reset', 'hud-ico-xs')}
          <span>Repetir</span>
        </button>

        <button
          type="button"
          class="tr-ctrl-btn is-voice ${speaking ? 'is-speaking' : ''}"
          data-action="training:speakActive"
          ${active ? '' : 'disabled'}
          aria-pressed="${speaking}"
          title="${speaking ? 'Detener lectura por voz' : 'Leer consignas de la tarea por voz (bajo demanda)'}"
          aria-label="${speaking ? 'Detener voz' : 'Voz bajo demanda'}"
        >
          ${icon(speaking ? 'stop' : 'volume', 'hud-ico-xs')}
          <span>Voz</span>
        </button>

        ${
          hasMultiDrills
            ? `<button
                type="button"
                class="tr-ctrl-btn is-step is-next-drill"
                data-action="training:nextDrill"
                title="Siguiente ejercicio de la sesión (${drillIndex + 1}/${totalDrills})"
                aria-label="Siguiente ejercicio"
              >
                <span>Ej.</span>${icon('next', 'hud-ico-2xs')}
              </button>`
            : ''
        }
      </div>
    </div>
  `;
}
