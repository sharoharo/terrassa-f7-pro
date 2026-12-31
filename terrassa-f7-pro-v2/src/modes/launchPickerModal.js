/**
 * z-48: Pantalla de inicio limpia (Entrenamiento / Partido) — Terrassa F7 Pro.
 * Diseño minimalista para móvil en vertical (portrait) al sol:
 *   - Cabecera discreta: TERRASSA FC S12C
 *   - 2 botones grandes: Entrenamiento y Partido (con indicador mínimo si hay partido en curso)
 *   - Sin subtítulos, sin contadores, sin checkbox (sigue en Ajustes) y sin botones secundarios.
 */

import { APP_VERSION } from '../data/defaults.js';
import {
  TRAINING_DRILLS,
  estimateSessionDurationMin,
} from '../engines/trainingEngine.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from '../hud/icons.js';

export function buildLaunchPickerData(store) {
  const { state } = store;
  const { match } = state;
  const score = store.getScore ? store.getScore() : { team: 0, rival: 0 };
  const elapsedSec = store.getLiveElapsedSec ? store.getLiveElapsedSec() : (match.clock?.elapsedSec || 0);
  const period = Math.max(1, Number(match.clock?.period) || 1);
  const periodCount = store.getPeriodCount ? store.getPeriodCount() : 4;
  const hasMatchProgress = elapsedSec > 0 || score.team > 0 || score.rival > 0 || period > 1;

  const sessionIds = Array.isArray(state.ui?.trainingSessionIds) ? state.ui.trainingSessionIds : [];
  const sessionDrills = sessionIds
    .map((id) => TRAINING_DRILLS.find((d) => d.id === id))
    .filter(Boolean);
  const mainBlocks = sessionDrills.filter((d) => !d.isTransition).length;
  const transitionBlocks = sessionDrills.filter((d) => d.isTransition).length;
  const sessionMin = estimateSessionDurationMin(sessionIds);

  return {
    version: APP_VERSION,
    homeName: match.homeName || 'TERRASSA',
    rivalName: match.rival?.name || 'RIVAL',
    homeColor: match.homeColor || '#d91b24',
    period,
    periodCount,
    scoreTeam: score.team,
    scoreRival: score.rival,
    hasMatchProgress,
    liveBadge: hasMatchProgress ? `P${period} · ${score.team}–${score.rival}` : '',
    matchSummary: hasMatchProgress
      ? `Continuar partido · P${period}/${periodCount} · ${score.team}–${score.rival}`
      : `${periodCount} partes · Pizarra en vivo, cambios y charla`,
    trainingCount: sessionDrills.length,
    mainBlocks,
    transitionBlocks,
    sessionMin,
    trainingSummary: sessionDrills.length
      ? `${mainBlocks} dinámicas + ${transitionBlocks} transiciones 5m · ~${sessionMin} min`
      : `${TRAINING_DRILLS.length} ejercicios F7 S12C · Sesiones de 75 min`,
    totalDrills: TRAINING_DRILLS.length,
    showOnLaunch: state.ui?.showLaunchPickerPref !== false,
  };
}

export function renderLaunchPickerModal(container, store) {
  if (!container) return;
  if (!store.state.ui.launchPickerOpen) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  const d = buildLaunchPickerData(store);

  container.hidden = false;
  container.innerHTML = `
    <div class="lp-backdrop"></div>
    <section class="lp-sheet is-clean" role="dialog" aria-modal="true" aria-label="Elegir modo">
      <header class="lp-head is-clean">
        <span class="lp-club-title" style="--club:${escapeHtml(d.homeColor)}">TERRASSA FC S12C</span>
      </header>

      <div class="lp-cards is-clean">
        <button type="button" class="lp-btn is-training" data-action="launch:training">
          <span class="lp-btn-ico is-training">${icon('cone', 'hud-ico')}</span>
          <span class="lp-btn-label">Entrenamiento</span>
          <span class="lp-btn-go">${icon('next', 'hud-ico-sm')}</span>
        </button>

        <button type="button" class="lp-btn is-match" data-action="launch:match">
          <span class="lp-btn-ico is-match">${icon('ball', 'hud-ico')}</span>
          <span class="lp-btn-main">
            <span class="lp-btn-label">Partido</span>
            ${d.hasMatchProgress ? `<span class="lp-live-pill" aria-label="Partido en curso">${escapeHtml(d.liveBadge)}</span>` : ''}
          </span>
          <span class="lp-btn-go">${icon('next', 'hud-ico-sm')}</span>
        </button>
      </div>
    </section>
  `;
}
