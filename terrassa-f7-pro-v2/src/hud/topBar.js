/**
 * Barra superior flotante — siempre pensada para orientación vertical permanente.
 * Se oculta completamente en Modo Explicación.
 * Incluye selector rápido Voz (Off / Alertas / Todo), botón Mic (push-to-talk)
 * y toggle a Modo Explicación.
 */

import { APP_VERSION, FORMATIONS, RIVAL_FORMATION_IDS } from '../data/defaults.js';
import { PART_IDS } from '../state/store.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from './icons.js';

export function formatClock(totalSec) {
  const s = Math.max(0, Math.floor(totalSec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

const VOICE_LABELS = {
  off: 'Off',
  alerts: 'Alertas',
  all: 'Todo',
};

export function renderTopBar(container, store) {
  const { state } = store;

  // En Modo Explicación se oculta toda barra superior
  if (state.ui.explainMode) {
    container.innerHTML = '';
    return;
  }

  const score = store.getScore();
  const elapsed = store.getLiveElapsedSec();
  const clock = state.match.clock;
  const isPart = PART_IDS.includes(state.mode);
  const currentPart = store.getCurrentPart();
  const isCompact = window.innerWidth < 600;
  const warnings = store.getWarnings();
  const { rival } = state.match;
  const voiceMode = state.voice.mode || 'alerts';

  const modeLabel = isPart && currentPart ? currentPart.label : 'P';

  if (isCompact) {
    container.innerHTML = `
      <div class="hud-top-row is-compact">
        <div class="hud-pill compact-score">
          <span class="dot" style="background:${state.match.homeColor}"></span>
          <span class="score-num">${score.team}–${score.rival}</span>
          <span class="dot" style="background:${rival.color}"></span>
          <button type="button" class="icon-btn-sm ${clock.running ? 'is-running' : ''}" data-action="timer:toggle" aria-label="Cronómetro">${icon(clock.running ? 'pause' : 'play', 'hud-ico-xs')}</button>
          <span class="clock-sm" id="hud-clock">${formatClock(elapsed)}</span>
        </div>

        <button type="button" class="mode-pill ${isPart ? 'is-part' : 'is-tactic'}" data-action="mode:central" title="Terrassa F7 Pro ${APP_VERSION} — doble clic vuelve a Pizarra (P)">
          <span class="mode-main">${modeLabel}</span>
          <span class="mode-sub">${isPart ? `P${clock.period}` : APP_VERSION}</span>
          ${warnings.length ? `<span class="warn-dot" title="${warnings.length} aviso(s)">${warnings.length}</span>` : ''}
        </button>

        <div class="hud-pill compact-right">
          <button type="button" class="icon-btn-sm mic-btn ${state.voice.listening ? 'is-listening' : ''}" data-action="voice:mic" title="Micrófono (push-to-talk)" aria-label="Comando de voz">${icon('mic', 'hud-ico-sm')}</button>
          <button type="button" class="icon-btn-sm" data-action="explain:toggle" title="Modo Explicación" aria-label="Modo Explicación">${icon('present', 'hud-ico-sm')}</button>
          <button type="button" class="icon-btn-sm" data-action="mode:config" title="Configuración" aria-label="Configuración">${icon('gear', 'hud-ico-sm')}</button>
        </div>
      </div>
    `;
    return;
  }

  // Tablet / Desktop vertical top bar (clean density scaling, zero truncation)
  const formBtns = Object.values(FORMATIONS)
    .slice(0, 4)
    .map((f) => {
      const active = store.getActiveBoard().formationId === f.id;
      return `<button type="button" class="pill-btn form-chip ${active ? 'is-active' : ''}" data-action="formation:${f.id}">${f.name}</button>`;
    })
    .join('');

  const rivalFormOpts = RIVAL_FORMATION_IDS.map(
    (fid) => `<option value="${fid}" ${rival.formation === fid ? 'selected' : ''}>${fid === 'free' ? 'Libre' : fid}</option>`
  ).join('');

  container.innerHTML = `
    <div class="hud-top-row is-tablet">
      <div class="hud-pill score-pill">
        <span class="dot" style="background:${state.match.homeColor}"></span>
        <span class="team-abbr">${escapeHtml(state.match.homeName)}</span>
        <span class="score-num">${score.team}–${score.rival}</span>
        <span class="team-abbr">${escapeHtml(rival.name)}</span>
        <span class="dot" style="background:${rival.color}"></span>
        <div class="hud-divider"></div>
        <button type="button" class="icon-btn-sm ${clock.running ? 'is-running' : ''}" data-action="timer:toggle" title="${clock.running ? 'Pausar' : 'Iniciar'}">${icon(clock.running ? 'pause' : 'play', 'hud-ico-xs')}</button>
        <span class="clock-sm" id="hud-clock">${formatClock(elapsed)}</span>
        <button type="button" class="icon-btn-sm" data-action="timer:reset" title="Reiniciar reloj">${icon('reset', 'hud-ico-xs')}</button>
      </div>

      <button type="button" class="mode-pill ${isPart ? 'is-part' : 'is-tactic'}" data-action="mode:central" title="Terrassa F7 Pro ${APP_VERSION} — doble clic vuelve a Pizarra (P)">
        <span class="mode-main">${modeLabel}</span>
        <span class="mode-sub">P${clock.period} · ${APP_VERSION}</span>
        ${warnings.length ? `<span class="warn-dot" title="${warnings.length} aviso(s)">${warnings.length}</span>` : ''}
      </button>

      <div class="hud-top-right">
        <div class="hud-pill voice-pill" role="group" aria-label="Asistente de voz">
          <button type="button" class="pill-btn voice-cycle" data-action="voice:cycle" title="Cambiar modo de voz">
            ${icon(voiceMode === 'off' ? 'volumeOff' : 'volume', 'hud-ico-xs')}
            <span>Voz: ${VOICE_LABELS[voiceMode]}</span>
          </button>
          <button type="button" class="icon-btn-sm mic-btn ${state.voice.listening ? 'is-listening' : ''}" data-action="voice:mic" title="Micrófono (push-to-talk)" aria-label="Comando de voz">${icon('mic', 'hud-ico-sm')}</button>
          <button type="button" class="icon-btn-sm" data-action="drawer:voiceHelp" title="Guía de comandos de voz" aria-label="Ayuda de comandos de voz">${icon('help', 'hud-ico-sm')}</button>
        </div>

        <button type="button" class="hud-pill explain-btn" data-action="explain:toggle" title="Entrar en Modo Explicación">
          ${icon('present', 'hud-ico-sm')}<span>Explicar</span>
        </button>

        <div class="hud-pill hist-pill">
          <button type="button" class="icon-btn-sm" data-action="history:undo" ${store.canUndo() ? '' : 'disabled'} title="Deshacer">${icon('undo', 'hud-ico-sm')}</button>
          <button type="button" class="icon-btn-sm" data-action="history:redo" ${store.canRedo() ? '' : 'disabled'} title="Rehacer">${icon('redo', 'hud-ico-sm')}</button>
          <button type="button" class="icon-btn-sm" data-action="drawer:rivalStyle" title="Rival ${escapeHtml(rival.formation)}">${icon('sliders', 'hud-ico-sm')}</button>
          <button type="button" class="icon-btn-sm" data-action="mode:config" title="Configuración">${icon('gear', 'hud-ico-sm')}</button>
        </div>
      </div>
    </div>

    <div class="hud-sub-strip">
      <div class="hud-pill mini-strip">
        ${formBtns}
        <div class="hud-divider"></div>
        <span class="pill-tag">RIVAL</span>
        <select class="rival-select" data-rival-formation aria-label="Dibujo rival">${rivalFormOpts}</select>
        <button type="button" class="icon-btn-xs ${state.ui.rivalHidden ? 'is-active' : ''}" data-action="rival:toggleHide" title="${state.ui.rivalHidden ? 'Mostrar rival' : 'Ocultar rival'}">${icon(state.ui.rivalHidden ? 'eyeOff' : 'eye', 'hud-ico-xs')}</button>
      </div>
    </div>
  `;
}

export function updateClockOnly(seconds) {
  const el = document.getElementById('hud-clock');
  if (el) el.textContent = formatClock(seconds);
}
