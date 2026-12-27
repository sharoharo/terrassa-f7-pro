/**
 * Barra superior v2.2 — fiel al boceto vertical permanente:
 *   Izquierda: Selector esquema propio + ojo (`teamVisible`) + indicador de parte/modo (`1, 2, 3, 4, P`)
 *   Centro:    `TERRASSA [X]-[Y] [RIVAL]` (clic para sumar/restar/anular gol) + Play/Pausa + `00:00` + Reinicio parte
 *   Derecha:   `RIVAL` + selector esquema rival + ojo (`rivalVisible`)
 */

import { FORMATIONS, RIVAL_FORMATION_IDS } from '../data/defaults.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from './icons.js';

export function formatClock(totalSec) {
  const s = Math.max(0, Math.floor(totalSec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function renderTopBar(container, store) {
  const { state } = store;

  if (state.ui.explainMode) {
    container.innerHTML = '';
    return;
  }

  const score = store.getScore();
  const elapsed = store.getLiveElapsedSec();
  const clock = state.match.clock;
  const board = store.getActiveBoard();
  const activeFormation = board.formationId || '3-3';
  const { rival } = state.match;
  const teamVisible = state.ui.teamVisible !== false;
  const rivalVisible = state.ui.rivalVisible !== false && !state.ui.rivalHidden;
  const modeBadge = store.getBoardModeBadge();

  const teamFormOpts = Object.values(FORMATIONS)
    .map((f) => `<option value="${f.id}" ${activeFormation === f.id ? 'selected' : ''}>${f.name}</option>`)
    .join('');

  const rivalFormOpts = RIVAL_FORMATION_IDS.map(
    (fid) => `<option value="${fid}" ${rival.formation === fid ? 'selected' : ''}>${fid === 'free' ? 'Libre' : fid}</option>`
  ).join('');

  container.innerHTML = `
    <div class="topbar-shell">
      <!-- Izquierda: Estrategia propia + Ojo + Indicador 1/2/3/4/P -->
      <div class="topbar-left">
        <div class="topbar-pill formation-pill">
          <select class="topbar-select" data-team-formation aria-label="Esquema de nuestro equipo">${teamFormOpts}</select>
          <button
            type="button"
            class="topbar-eye-btn ${!teamVisible ? 'is-off' : ''}"
            data-action="team:toggleVisible"
            title="${teamVisible ? 'Ocultar fichas de nuestro equipo' : 'Mostrar fichas de nuestro equipo'}"
            aria-label="${teamVisible ? 'Ocultar equipo' : 'Mostrar equipo'}"
          >
            ${icon(teamVisible ? 'eye' : 'eyeOff', 'hud-ico-xs')}
          </button>
        </div>

        <button
          type="button"
          class="topbar-mode-badge ${modeBadge === 'P' ? 'is-pizarra' : 'is-part'}"
          data-action="drawer:modePicker"
          title="Cambiar entre parte 1, 2, 3, 4 o modo Pizarra (P)"
          aria-label="Modo o parte activa: ${modeBadge}"
        >
          <span>${modeBadge}</span>
        </button>
      </div>

      <!-- Centro: Tiempo y marcador -->
      <div class="topbar-center">
        <div class="topbar-score-bar">
          <button
            type="button"
            class="score-tap-btn"
            data-action="drawer:score"
            title="Sumar, restar o anular goles"
            aria-label="Marcador ${escapeHtml(state.match.homeName)} ${score.team} a ${score.rival} ${escapeHtml(rival.name)}"
          >
            <span class="dot" style="background:${state.match.homeColor}"></span>
            <span class="team-abbr">${escapeHtml(state.match.homeName)}</span>
            <span class="score-num">${score.team}-${score.rival}</span>
            <span class="team-abbr">${escapeHtml(rival.name)}</span>
            <span class="dot" style="background:${rival.color}"></span>
          </button>

          <span class="topbar-sep" aria-hidden="true"></span>

          <button
            type="button"
            class="clock-play-btn ${clock.running ? 'is-running' : ''}"
            data-action="timer:toggle"
            title="${clock.running ? 'Pausar cronómetro' : 'Arrancar cronómetro'}"
            aria-label="${clock.running ? 'Pausar' : 'Iniciar'}"
          >
            ${icon(clock.running ? 'pause' : 'play', 'hud-ico-xs')}
          </button>
          <span class="clock-sm" id="hud-clock">${formatClock(elapsed)}</span>
          <button
            type="button"
            class="clock-reset-btn"
            data-action="timer:reset"
            title="Reiniciar reloj de parte"
            aria-label="Reiniciar parte"
          >
            ${icon('reset', 'hud-ico-xs')}
          </button>
        </div>
      </div>

      <!-- Derecha: Selector estrategia rival + Ojo -->
      <div class="topbar-right">
        <div class="topbar-pill formation-pill rival-pill">
          <span class="rival-lbl">RIVAL</span>
          <select class="topbar-select" data-rival-formation aria-label="Esquema del rival">${rivalFormOpts}</select>
          <button
            type="button"
            class="topbar-eye-btn ${!rivalVisible ? 'is-off' : ''}"
            data-action="rival:toggleVisible"
            title="${rivalVisible ? 'Ocultar fichas del rival' : 'Mostrar fichas del rival'}"
            aria-label="${rivalVisible ? 'Ocultar rival' : 'Mostrar rival'}"
          >
            ${icon(rivalVisible ? 'eye' : 'eyeOff', 'hud-ico-xs')}
          </button>
        </div>
      </div>
    </div>
  `;
}

export function updateClockOnly(seconds) {
  const el = document.getElementById('hud-clock');
  if (el) el.textContent = formatClock(seconds);
}
