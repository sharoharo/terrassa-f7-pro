/**
 * Píldora colapsable y explicable del `strategyEngine`.
 * Nunca es un modal que tape el campo: vive como una píldora flotante
 * en la esquina superior izquierda (bajo la barra top) con botón "Aplicar a pizarra".
 */

import { computeStrategyRecommendation } from '../engines/strategyEngine.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from './icons.js';

export function renderStrategyPill(container, store) {
  const { state } = store;
  if (state.mode === 'config' || state.ui.explainMode) {
    container.innerHTML = '';
    return;
  }

  const scores = store.getTotalScores();
  const rec = computeStrategyRecommendation({
    scores,
    mode: state.mode,
    timerSeconds: store.getLiveElapsedSec(),
    rival: state.match.rival,
    objective: state.match.objective,
    activeFormation: store.getActiveBoard().formationId,
    warningsCount: store.getWarnings().length,
  });

  if (!state.ui.strategyExpanded) {
    container.innerHTML = `
      <button type="button" class="strategy-pill" data-action="strategy:toggle" title="Ver recomendación estratégica explicable">
        ${icon('sparkles', 'hud-ico-xs')}
        <span><strong>${rec.recommendedFormation}</strong> · ${rec.recommendedPhase}</span>
        <span class="strategy-tag">${rec.priorityTag}</span>
      </button>
    `;
    return;
  }

  container.innerHTML = `
    <aside class="strategy-card" role="region" aria-label="Sugerencia estratégica">
      <div class="strategy-head">
        <div>
          <span class="strategy-tag">${rec.priorityTag} · ${Math.round(rec.confidence * 100)}%</span>
          <h4>${escapeHtml(rec.headline)}</h4>
        </div>
        <button type="button" class="icon-btn-sm" data-action="strategy:toggle" aria-label="Contraer">${icon('close', 'hud-ico-sm')}</button>
      </div>
      <ul class="strategy-list">
        ${rec.adjustments.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}
      </ul>
      <div class="strategy-foot">
        <span class="strategy-rec">Sugiere <strong>${rec.recommendedFormation}</strong> · fase <strong>${rec.recommendedPhase}</strong></span>
        <button type="button" class="ctx-btn-primary" data-action="strategy:apply">Aplicar a pizarra</button>
      </div>
    </aside>
  `;
}

export function getLatestStrategyPayload(store) {
  const { state } = store;
  const rec = computeStrategyRecommendation({
    scores: store.getTotalScores(),
    mode: state.mode,
    timerSeconds: store.getLiveElapsedSec(),
    rival: state.match.rival,
    objective: state.match.objective,
    activeFormation: store.getActiveBoard().formationId,
    warningsCount: store.getWarnings().length,
  });
  return rec.applyPayload;
}
