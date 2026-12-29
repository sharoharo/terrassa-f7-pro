/**
 * Slice puro de telemetría táctica y automatizaciones (`matchTelemetry`).
 */

import { evaluateMatchAutomations } from '../../services/matchAutomations.js';
import { computeTacticalMetrics, createTelemetryEvent } from '../../services/tacticalMetrics.js';

export function recordTelemetryEntry(state, storage, payload = {}) {
  const ev = createTelemetryEvent({
    matchId: state.match.id,
    teamId: state.match.team_id,
    period: state.match.clock?.period || 1,
    ...payload,
  });
  if (!Array.isArray(state.telemetry)) state.telemetry = [];
  state.telemetry.push(ev);
  storage.addTelemetryEvent?.(ev).catch(() => {});
  return ev;
}

export function getMetricsSummary(state) {
  return computeTacticalMetrics(state.telemetry || [], state.match);
}

export function getAutomationsList(state, liveElapsedSec) {
  const dismissed = new Set(state.ui.dismissedSuggestionIds || []);
  return evaluateMatchAutomations({
    match: state.match,
    mode: state.mode,
    liveElapsedSec,
    dismissedIds: dismissed,
    sessionDecisions: state.ui.sessionDecisions || null,
    activeMoment: state.overlays?.activeMoment || null,
  });
}
