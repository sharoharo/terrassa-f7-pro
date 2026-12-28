/**
 * Telemetría táctica y métricas de impacto (`store: matchTelemetry`).
 * Registra: { id, team_id, matchId, period, trigger, suggestionId, priority,
 *             outcome: 'applied' | 'dismissed' | 'ignored' | 'undone_4s',
 *             voiceLatencyMs, sttConfidence, timestamp }
 *
 * Calcula al cierre (o en tiempo real):
 *   - TRR: Tasa de Respuesta Rápida / Reacción (%)
 *   - TAR: Tasa de Aceptación (`applied / (applied + dismissed + ignored + undone_4s)`) (%)
 *   - TTD: Tiempo medio de Decisión / latencia voz (ms)
 *   - NCR: Tasa de Ruido / Descarte (`dismissed / total`) (%)
 *   - VSR: Voice Success Rate (`voice OK / voice total`) (%)
 *   - IIT: Índice de Impacto Táctico (0–100)
 *
 * Cooldown adaptativo:
 *   Si `>= 60%` de las alertas suaves en la parte actual son `dismissed`,
 *   sube un **50%** el cooldown de alertas suaves (multiplicador 1.5x).
 */

import { DEFAULT_TEAM_ID, uuidv4 } from '../utils/ids.js';

export function createTelemetryEvent({
  matchId,
  teamId = DEFAULT_TEAM_ID,
  period = 1,
  trigger = 'manual',
  suggestionId = null,
  priority = 'soft',
  outcome = 'ignored',
  voiceLatencyMs = null,
  sttConfidence = null,
}) {
  return {
    id: uuidv4(),
    team_id: teamId,
    matchId: matchId || 'unknown',
    period: Number(period) || 1,
    trigger,
    suggestionId,
    priority,
    outcome, // 'applied' | 'dismissed' | 'ignored' | 'undone_4s'
    voiceLatencyMs: voiceLatencyMs !== null && Number.isFinite(Number(voiceLatencyMs))
      ? Math.round(Number(voiceLatencyMs))
      : null,
    sttConfidence: sttConfidence !== null && Number.isFinite(Number(sttConfidence))
      ? Math.round(Number(sttConfidence) * 100) / 100
      : null,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Devuelve multiplicador de cooldown para alertas suaves en la parte activa:
 * 1.5 (+50%) si >= 60% de las alertas suaves de la parte fueron descartadas.
 */
export function getSoftCooldownMultiplier(events = [], period = 1) {
  const softInPeriod = (events || []).filter(
    (e) => Number(e.period) === Number(period) && e.priority === 'soft' && ['applied', 'dismissed', 'ignored', 'undone_4s'].includes(e.outcome)
  );
  if (softInPeriod.length < 2) return 1.0;
  const dismissed = softInPeriod.filter((e) => e.outcome === 'dismissed').length;
  return dismissed / softInPeriod.length >= 0.6 ? 1.5 : 1.0;
}

export function shouldBoostSoftCooldown(events = [], period = 1) {
  return getSoftCooldownMultiplier(events, period) > 1.0;
}

/**
 * Calcula TRR, TAR, TTD, NCR, VSR e IIT (0–100) sobre un array de eventos de telemetría.
 */
export function computeTacticalMetrics(events = []) {
  const list = Array.isArray(events) ? events : [];
  const suggestionEvents = list.filter((e) => e.suggestionId || ['blue_card', 'injury', 'conceded_streak', 'final_window', 'multi_threat', 'period_end'].includes(e.trigger));
  const totalSug = suggestionEvents.length;

  const applied = suggestionEvents.filter((e) => e.outcome === 'applied').length;
  const dismissed = suggestionEvents.filter((e) => e.outcome === 'dismissed').length;
  const undone4s = suggestionEvents.filter((e) => e.outcome === 'undone_4s').length;
  const responded = applied + dismissed + undone4s;

  const voiceEvents = list.filter((e) => String(e.trigger || '').startsWith('voice:') || e.voiceLatencyMs !== null);
  const voiceOk = voiceEvents.filter((e) => e.outcome === 'applied').length;

  const latencies = list.map((e) => e.voiceLatencyMs).filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);
  const avgLatencyMs = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0;

  const trr = totalSug > 0 ? Math.round((responded / totalSug) * 100) : 0;
  const tar = totalSug > 0 ? Math.round((applied / totalSug) * 100) : 0;
  const ncr = totalSug > 0 ? Math.round((dismissed / totalSug) * 100) : 0;
  const vsr = voiceEvents.length > 0 ? Math.round((voiceOk / voiceEvents.length) * 100) : 0;
  const ttd = avgLatencyMs; // ms

  // Índice de Impacto Táctico (0–100)
  const rawIIT = totalSug === 0 && voiceEvents.length === 0
    ? 0
    : Math.round(
        tar * 0.42 +
        trr * 0.20 +
        vsr * 0.23 +
        Math.max(0, 100 - ncr) * 0.15 -
        Math.min(20, undone4s * 5)
      );
  const iit = Math.max(0, Math.min(100, rawIIT));

  return {
    totalEvents: list.length,
    totalSuggestions: totalSug,
    applied,
    dismissed,
    undone4s,
    TRR: trr,
    TAR: tar,
    TTD: ttd,
    NCR: ncr,
    VSR: vsr,
    IIT: iit,
  };
}
