/**
 * Telemetría táctica y métricas de impacto (`store: matchTelemetry`).
 * Registra: { id, team_id, matchId, period, trigger, suggestionId, priority,
 *             outcome: 'applied' | 'dismissed' | 'ignored' | 'undone_4s',
 *             voiceLatencyMs, sttConfidence, timestamp }
 *
 * Métricas unificadas (sin ambigüedad):
 *   - TRR:       Tasa de Respuesta Rápida / Reacción (%)
 *   - TAR:       Tasa de Aceptación (`applied / totalSuggestions`) (%)
 *   - noiseRate: Tasa de Ruido / Descarte de sugerencias (`dismissed / totalSuggestions`) (%)
 *   - NCR:       Cumplimiento Normativo Real (% convocados que alcanzan o pueden alcanzar el mín. de partes)
 *   - VSR:       Voice Success Rate (`voice OK / voice total`) (%) — independiente del IIT
 *   - TTD:       Tiempo medio de Decisión / latencia voz (ms)
 *   - IIT:       Índice de Impacto Táctico (0–100) — usa TAR, TRR, NCR y noiseRate (separado de VSR)
 *
 * Cooldown adaptativo:
 *   Si `>= 60%` de las alertas suaves en la parte actual son `dismissed`,
 *   sube un **50%** el cooldown de alertas suaves (multiplicador 1.5x, redondeado a entero en s: 38 s).
 *   Nunca afecta a alertas `critical`.
 */

import { getPlayersAtMinPeriodsRisk } from '../engines/lineupEngine.js';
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
 * Devuelve el cooldown adaptativo de alertas suaves redondeado a segundos enteros (ej. 25 s o 38 s).
 */
export function getRoundedSoftCooldownSec(events = [], period = 1, baseSec = 25) {
  const mult = getSoftCooldownMultiplier(events, period);
  return Math.round(baseSec * mult);
}

/**
 * Calcula NCR real: % de jugadores convocados elegibles que alcanzan o pueden
 * alcanzar el mínimo reglamentario de partes (`minPeriodsPerPlayer`).
 * Cuando `strictNormative === false` (p. ej. formato Amistoso), nunca penaliza `NCR`.
 */
export function computeNormativeComplianceRate(match = null) {
  if (!match || !Array.isArray(match.players) || match.players.length === 0) {
    return { NCR: 100, compliant: 0, total: 0, atRiskCount: 0, hasContext: false, strictNormative: true };
  }
  const rules = match.competitionRules || {};
  const strictNormative = rules.strictNormative !== false && match.strictNormative !== false;
  if (!strictNormative) {
    const eligibleCount = match.players.filter(
      (p) => p.available !== false && p.status !== 'injured' && p.status !== 'red_card'
    ).length;
    return {
      NCR: 100,
      compliant: eligibleCount,
      total: eligibleCount,
      atRiskCount: 0,
      hasContext: true,
      strictNormative: false,
    };
  }

  const totalPeriods = Math.max(
    1,
    Math.min(4, Math.round(Number(match.periodCount ?? rules.periodCount ?? rules.periodsCount ?? 4) || 4))
  );
  const period = Math.max(1, Math.min(totalPeriods, Number(match.clock?.period) || 1));
  const mergedRules = {
    ...rules,
    periodCount: totalPeriods,
    periodsCount: totalPeriods,
    strictNormative: true,
  };
  const res = getPlayersAtMinPeriodsRisk({
    parts: match.parts,
    players: match.players,
    rules: mergedRules,
    currentPeriod: period,
  });
  if (res.total === 0) {
    return { NCR: 100, compliant: 0, total: 0, atRiskCount: 0, hasContext: true, strictNormative: true };
  }
  return {
    NCR: Math.round((res.compliant / res.total) * 100),
    compliant: res.compliant,
    total: res.total,
    atRiskCount: res.atRisk.length,
    hasContext: true,
    strictNormative: true,
  };
}

/**
 * Calcula TRR, TAR, TTD, noiseRate, NCR (normativo real), VSR (separado) e IIT (0–100).
 */
export function computeTacticalMetrics(events = [], matchContext = null) {
  const list = Array.isArray(events) ? events : [];
  const suggestionEvents = list.filter(
    (e) => e.suggestionId || ['blue_card', 'injury', 'conceded_streak', 'final_window', 'multi_threat', 'period_end', 'rival_change'].includes(e.trigger)
  );
  const totalSug = suggestionEvents.length;

  const applied = suggestionEvents.filter((e) => e.outcome === 'applied').length;
  const dismissed = suggestionEvents.filter((e) => e.outcome === 'dismissed').length;
  const undone4s = suggestionEvents.filter((e) => e.outcome === 'undone_4s').length;
  const responded = applied + dismissed + undone4s;

  const voiceEvents = list.filter(
    (e) => String(e.trigger || '').startsWith('voice:') || (typeof e.voiceLatencyMs === 'number' && Number.isFinite(e.voiceLatencyMs))
  );
  const voiceOk = voiceEvents.filter((e) => e.outcome === 'applied').length;

  const latencies = list.map((e) => e.voiceLatencyMs).filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);
  const avgLatencyMs = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0;

  const trr = totalSug > 0 ? Math.round((responded / totalSug) * 100) : 0;
  const tar = totalSug > 0 ? Math.round((applied / totalSug) * 100) : 0;
  const noiseRate = totalSug > 0 ? Math.round((dismissed / totalSug) * 100) : 0;
  const vsr = voiceEvents.length > 0 ? Math.round((voiceOk / voiceEvents.length) * 100) : 0;
  const ttd = avgLatencyMs; // ms

  const norm = computeNormativeComplianceRate(matchContext);
  const ncr = norm.NCR;

  // Índice de Impacto Táctico (0–100):
  //   Usa explícitamente NCR (normativa real) y noiseRate (descarte).
  //   Desacoplado de VSR (captura de voz) para que el ruido de grada no hunda el índice táctico.
  const rawIIT = totalSug === 0 && !norm.hasContext
    ? 0
    : Math.round(
        tar * 0.35 +
        trr * 0.20 +
        ncr * 0.30 +
        Math.max(0, 100 - noiseRate) * 0.15 -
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
    noiseRate,
    NCR: ncr,
    VSR: vsr,
    IIT: iit,
    normativeAtRisk: norm.atRiskCount,
    strictNormative: norm.strictNormative !== false,
  };
}

