/**
 * z-48: Selector inicial de modo (Modo Partido vs Modo Entrenamiento 75 min) — Terrassa F7 Pro v2.30.
 * Se muestra al abrir la app en 100dvh (salvo si el reloj de un partido en curso está corriendo
 * o si el entrenador desactiva «Mostrar selector al abrir» en Ajustes).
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
    <section class="lp-sheet" role="dialog" aria-modal="true" aria-label="Elegir modo de trabajo">
      <header class="lp-head">
        <span class="lp-club-badge" style="--club:${escapeHtml(d.homeColor)}">TERRASSA FC S12C · ${escapeHtml(d.version)}</span>
        <h1>¿Qué toca hoy, míster?</h1>
        <p class="lp-sub">Elige tu modo en 1 toque. Podrás cambiar entre ambos en cualquier momento.</p>
      </header>

      <div class="lp-cards">
        <button type="button" class="lp-card is-match" data-action="launch:match">
          <div class="lp-card-ico is-match">${icon('ball', 'hud-ico')}</div>
          <div class="lp-card-body">
            <span class="lp-card-kicker">${d.hasMatchProgress ? 'PARTIDO EN CURSO' : 'DÍA DE PARTIDO'}</span>
            <strong>Modo Partido</strong>
            <span class="lp-card-desc">${escapeHtml(d.matchSummary)}</span>
            <span class="lp-card-meta">${escapeHtml(d.homeName)} vs ${escapeHtml(d.rivalName)}</span>
          </div>
          <span class="lp-card-go">${icon('next', 'hud-ico-sm')}</span>
        </button>

        <button type="button" class="lp-card is-training" data-action="launch:training">
          <div class="lp-card-ico is-training">${icon('cone', 'hud-ico')}</div>
          <div class="lp-card-body">
            <span class="lp-card-kicker">SESIÓN 1 H 15 MIN · ${d.totalDrills} EJERCICIOS</span>
            <strong>Modo Entrenamiento</strong>
            <span class="lp-card-desc">${escapeHtml(d.trainingSummary)}</span>
            <span class="lp-card-meta">Bloques 12–15 min + transiciones 5 min (agua y F/H/V)</span>
          </div>
          <span class="lp-card-go">${icon('next', 'hud-ico-sm')}</span>
        </button>
      </div>

      <div class="lp-quick-row">
        <button type="button" class="lp-quick-btn" data-action="launch:locker">
          ${icon('present', 'hud-ico-xs')}<span>Charla de vestuario</span>
        </button>
        <button type="button" class="lp-quick-btn" data-action="launch:callup">
          ${icon('squad', 'hud-ico-xs')}<span>Convocatoria rápida</span>
        </button>
      </div>

      <footer class="lp-foot">
        <label class="lp-pref-toggle">
          <input type="checkbox" data-launch-pref-toggle ${d.showOnLaunch ? 'checked' : ''} />
          <span>Mostrar esta pantalla al abrir la app</span>
        </label>
      </footer>
    </section>
  `;
}
