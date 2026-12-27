/**
 * Barra superior flotante — compacta, cero duplicados y cero etiquetas truncadas.
 * En Portrait (móvil), agrupa controles de forma limpia sin desbordar ni encoger el campo.
 */

import { FORMATIONS, RIVAL_FORMATION_IDS } from '../data/defaults.js';
import { PART_IDS } from '../state/store.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from './icons.js';

export function formatClock(totalSec) {
  const s = Math.max(0, Math.floor(totalSec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function renderTopBar(container, store) {
  const { state } = store;
  const scores = store.getTotalScores();
  const isPart = PART_IDS.includes(state.mode);
  const currentPart = store.getCurrentPart();
  const isPortrait = state.orientation === 'portrait';
  const warnings = store.getWarnings();
  const { rival } = state.match;

  const rivalFormOpts = RIVAL_FORMATION_IDS.map(
    (fid) => `<option value="${fid}" ${rival.formation === fid ? 'selected' : ''}>${fid === 'free' ? 'Libre' : fid}</option>`
  ).join('');

  const modeLabel = isPart && currentPart ? currentPart.label : 'P';
  const modeSub = isPart ? '2× clic → P' : 'PIZARRA';

  const homeFormBtns = Object.values(FORMATIONS)
    .slice(0, isPortrait ? 2 : 4)
    .map((f) => {
      const active = store.getActiveBoard().formationId === f.id;
      return `<button type="button" class="pill-btn form-chip ${active ? 'is-active' : ''}" data-action="formation:${f.id}">${f.name}</button>`;
    })
    .join('');

  if (isPortrait) {
    container.innerHTML = `
      <div class="hud-top-row is-portrait">
        <div class="hud-pill compact-score">
          <span class="dot" style="background:${state.match.homeColor}"></span>
          <span class="score-num">${scores.home}–${scores.away}</span>
          <span class="dot" style="background:${rival.color}"></span>
          <button type="button" class="icon-btn-sm ${state.timer.running ? 'is-running' : ''}" data-action="timer:toggle" aria-label="Cronómetro">${icon(state.timer.running ? 'pause' : 'play', 'hud-ico-xs')}</button>
          <span class="clock-sm" id="hud-clock">${formatClock(state.timer.seconds)}</span>
        </div>

        <button type="button" class="mode-pill ${isPart ? 'is-part' : 'is-tactic'}" data-action="mode:central" title="Doble clic vuelve a Pizarra (P)">
          <span class="mode-main">${modeLabel}</span>
          ${warnings.length ? `<span class="warn-dot" title="${warnings.length} aviso(s)">${warnings.length}</span>` : ''}
        </button>

        <div class="hud-pill compact-right">
          <button type="button" class="icon-btn-sm" data-action="history:undo" ${store.canUndo() ? '' : 'disabled'} aria-label="Deshacer">${icon('undo', 'hud-ico-sm')}</button>
          <button type="button" class="icon-btn-sm" data-action="drawer:rivalStyle" title="Rival ${escapeHtml(rival.formation)}">${icon('sliders', 'hud-ico-sm')}</button>
          <button type="button" class="icon-btn-sm" data-action="mode:config" aria-label="Configuración">${icon('gear', 'hud-ico-sm')}</button>
        </div>
      </div>
    `;
    return;
  }

  // Landscape top bar (tablet horizontal / PC)
  const partGoalsHtml = isPart && currentPart
    ? `
      <div class="hud-divider"></div>
      <div class="top-goals">
        ${currentPart.goals.slice(0, 4).map((g) => `
          <button type="button" class="goal-chip ${g.team === 'away' ? 'is-away' : ''}" data-action="goal:remove:${currentPart.id}:${g.id}" title="Quitar gol">
            ${escapeHtml(g.playerName)} ${g.minute}'
          </button>
        `).join('')}
        <button type="button" class="goal-add" data-action="drawer:goal" title="Registrar gol">+ Gol</button>
      </div>
    `
    : '';

  container.innerHTML = `
    <div class="hud-top-row is-landscape">
      <!-- Left: Scoreboard + clock (or Part goals) -->
      <div class="hud-pill score-pill">
        <span class="dot" style="background:${state.match.homeColor}"></span>
        <span class="team-abbr">${escapeHtml(state.match.homeName)}</span>
        <span class="score-num">${scores.home}–${scores.away}</span>
        <span class="team-abbr">${escapeHtml(rival.name)}</span>
        <span class="dot" style="background:${rival.color}"></span>
        ${partGoalsHtml || `
          <div class="hud-divider"></div>
          <button type="button" class="icon-btn-sm ${state.timer.running ? 'is-running' : ''}" data-action="timer:toggle" title="${state.timer.running ? 'Pausar' : 'Iniciar'}">${icon(state.timer.running ? 'pause' : 'play', 'hud-ico-xs')}</button>
          <span class="clock-sm" id="hud-clock">${formatClock(state.timer.seconds)}</span>
          <button type="button" class="icon-btn-sm" data-action="timer:reset" title="Reiniciar reloj">${icon('reset', 'hud-ico-xs')}</button>
        `}
      </div>

      <!-- Center: Active mode pill (P or PARTE 1-4) -->
      <button type="button" class="mode-pill ${isPart ? 'is-part' : 'is-tactic'}" data-action="mode:central" title="Doble clic vuelve a Pizarra táctica (P)">
        <span class="mode-main">${modeLabel}</span>
        <span class="mode-sub">${modeSub}</span>
        ${warnings.length ? `<span class="warn-dot" title="${warnings.length} aviso(s) normativa">${warnings.length}</span>` : ''}
      </button>

      <!-- Right: Home formations + Rival quick selector + Undo/Redo -->
      <div class="hud-top-right">
        <div class="hud-pill form-pill" role="group" aria-label="Sistema propio">
          ${homeFormBtns}
        </div>
        <div class="hud-pill rival-pill" role="group" aria-label="Lectura rival">
          <span class="pill-tag">RIVAL</span>
          <select class="rival-select" data-rival-formation aria-label="Dibujo rival">${rivalFormOpts}</select>
          <button type="button" class="icon-btn-sm" data-action="rival:flip" title="Voltear orientación rival">${icon('flip', 'hud-ico-sm')}</button>
          <button type="button" class="icon-btn-sm ${state.ui.activeDrawer === 'rivalStyle' ? 'is-active' : ''}" data-action="drawer:rivalStyle" title="Bloque y estilo rival">${icon('sliders', 'hud-ico-sm')}</button>
        </div>
        <div class="hud-pill hist-pill">
          <button type="button" class="icon-btn-sm" data-action="history:undo" ${store.canUndo() ? '' : 'disabled'} title="Deshacer">${icon('undo', 'hud-ico-sm')}</button>
          <button type="button" class="icon-btn-sm" data-action="history:redo" ${store.canRedo() ? '' : 'disabled'} title="Rehacer">${icon('redo', 'hud-ico-sm')}</button>
        </div>
      </div>
    </div>
  `;
}

export function updateClockOnly(seconds) {
  const el = document.getElementById('hud-clock');
  if (el) el.textContent = formatClock(seconds);
}
