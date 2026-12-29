/**
 * Reglas puras de automatización táctica sobre el partido actual (sin cajas negras).
 * Evalúa:
 *   1. Racha de goles en contra (2+ goles seguidos del rival o ≥2 en la parte actual)
 *   2. Últimos 90–120 s de las partes 1–3 (en modo prueba 90 s: últimos 25 s)
 *   3. Tarjeta azul o lesión activa → sugerencia de relevo (min 2 partes → primaryPos → secondaryPos → skill)
 *   4. 2+ rivales marcados con Peligro
 *   5. Fin de parte alcanzado (`elapsedSec >= periodDurationSec` y `!periodEndAnnounced`)
 */

import {
  suggestBlueCardReplacement,
  buildPlayedCountsBeforePart,
  suggestFinalPeriodBalanceSubs,
  getRulesPeriodCount,
} from '../engines/lineupEngine.js';
import { getConcededStreakPlan } from '../engines/strategyEngine.js';
import { speechTemplates } from './speechTemplates.js';

export function evaluateMatchAutomations({
  match,
  mode,
  liveElapsedSec = 0,
  dismissedIds = new Set(),
}) {
  if (!match) return [];
  const suggestions = [];
  const rules = match.competitionRules || {};
  const periodCount = Math.max(
    1,
    Math.min(4, Math.round(Number(match.periodCount ?? rules.periodCount ?? rules.periodsCount ?? 4) || 4))
  );
  const effectiveRules = {
    ...rules,
    periodCount,
    periodsCount: periodCount,
    blueCardLocksRest: match.blueCardLocksRest !== undefined ? match.blueCardLocksRest : rules.blueCardLocksRest,
    strictNormative: match.strictNormative !== undefined ? match.strictNormative : rules.strictNormative,
  };
  const clock = match.clock || { period: 1, elapsedSec: 0, running: false };
  const rawPeriod = mode?.startsWith('part') ? Number(mode.replace('part', '')) : (clock.period || 1);
  const periodNum = Math.max(1, Math.min(periodCount, Number(rawPeriod) || 1));
  const periodId = `part${periodNum}`;
  const part = match.parts?.[periodId];
  const durationSec = Number(match.periodDurationSec) || (match.testMode ? 90 : 900);
  const remainingSec = Math.max(0, durationSec - liveElapsedSec);
  const events = match.score?.events || [];
  const isFinalPeriod = periodNum >= periodCount;

  // 1. Fin de parte alcanzado (aviso único controlado por periodEndAnnounced)
  if (clock.running && liveElapsedSec >= durationSec && !match.periodEndAnnounced) {
    suggestions.push({
      id: `period_end_${periodNum}`,
      trigger: 'period_end',
      priority: 'critical',
      headline: isFinalPeriod ? 'Tiempo cumplido · Final de partido' : `Tiempo cumplido · Fin Parte ${periodNum}`,
      detail: isFinalPeriod
        ? speechTemplates.periodEndFinal(match.score?.team || 0, match.score?.rival || 0)
        : speechTemplates.periodEndBreak(periodNum, part?.pendingSubs?.length || 0),
      speech: isFinalPeriod
        ? speechTemplates.periodEndFinal(match.score?.team || 0, match.score?.rival || 0)
        : speechTemplates.periodEndBreak(periodNum, part?.pendingSubs?.length || 0),
      actionType: 'end_period',
      actionLabel: isFinalPeriod ? 'Cerrar partido' : `Ir a Parte ${periodNum + 1}`,
    });
  }

  // 2. Tarjeta azul o lesión en un titular en cancha
  if (part) {
    const affectedTokens = (part.homeTokens || []).filter((t) => {
      if (!t.playerId) return false;
      const p = (match.players || []).find((pl) => pl.id === t.playerId);
      return p && (p.status === 'blue_card' || p.status === 'injured' || p.status === 'red_card');
    });
    if (affectedTokens.length > 0) {
      const tok = affectedTokens[0];
      const locked = match.players.find((pl) => pl.id === tok.playerId);
      const onPitch = new Set((part.homeTokens || []).map((t) => t.playerId).filter(Boolean));
      const benchIds = match.players.filter((p) => !onPitch.has(p.id)).map((p) => p.id);
      const history = buildPlayedCountsBeforePart(match.parts, Math.max(0, periodNum - 1), periodCount);
      const sug = suggestBlueCardReplacement({
        lockedPlayerId: locked.id,
        slot: tok.slot,
        benchIds,
        players: match.players,
        matrix: match.matrix,
        history,
        rules: effectiveRules,
        weights: match.lineupWeights,
      });
      const id = `sanction_${locked.id}_${periodNum}`;
      if (!dismissedIds.has(id)) {
        suggestions.push({
          id,
          trigger: locked.status === 'injured' ? 'injury' : 'blue_card',
          priority: 'critical',
          headline: `${locked.status === 'injured' ? 'Lesión' : 'Tarjeta azul'}: #${locked.dorsal ?? locked.number} ${locked.name}`,
          detail: sug.reason,
          speech: locked.status === 'injured'
            ? speechTemplates.injury(locked.name, sug.suggestedPlayer?.name, tok.slot)
            : speechTemplates.blueCard(locked.name, sug.suggestedPlayer?.name, tok.slot),
          replacement: sug.suggestedPlayer
            ? { tokenId: tok.id, outPlayerId: locked.id, inPlayerId: sug.suggestedPlayer.id, inName: sug.suggestedPlayer.name, slot: tok.slot }
            : null,
          actionType: sug.suggestedPlayer ? 'apply_replacement' : 'open_players',
          actionLabel: sug.suggestedPlayer ? `Meter a ${sug.suggestedPlayer.name}` : 'Ver banquillo',
        });
      }
    }
  }

  // 3. Racha de goles en contra (2+ consecutivos rival o ≥2 recibidos en la parte actual)
  //    Fuente única de verdad compartida con `strategyEngine.getConcededStreakPlan`.
  const lastTwo = events.slice(-2);
  const consecutiveAway = lastTwo.length === 2 && lastTwo.every((ev) => ev.team === 'away');
  const partAwayCount = (part?.goals || []).filter((g) => g.team === 'away').length;
  if (consecutiveAway || partAwayCount >= 2) {
    const id = `conceded_streak_${periodNum}_${events.length}`;
    if (!dismissedIds.has(id)) {
      const diff = (match.score?.team || 0) - (match.score?.rival || 0);
      const plan = getConcededStreakPlan({ diff, periodNum, periodCount, objective: match.objective || 'win' });
      suggestions.push({
        id,
        trigger: 'conceded_streak',
        priority: 'high',
        headline: `Racha en contra · ${plan.headline}`,
        detail: plan.detail,
        speech: plan.speech,
        applyPayload: plan.applyPayload,
        actionType: 'apply_strategy',
        actionLabel: plan.actionLabel,
      });
    }
  }

  // 4. Ventana de cambios en vivo en la última parte (Parte N: 1, 2, 3 o 4) para equilibrar minutos
  const finalWinEnabled = match.p4SubWindowEnabled !== false;
  const finalFraction = Number(match.p4SubWindowFraction ?? 0.5);
  const finalTriggerSec = Math.round(durationSec * Math.max(0.15, Math.min(0.85, finalFraction)));
  const changesMode = match.changesMode || rules.changesMode || 'normativa';
  const lastSubWin = String(rules.subWindows?.[periodCount - 1] || `live_${periodCount}`);
  const finalWindowAllowed = changesMode === 'libres' || changesMode === 'ventana' || lastSubWin.startsWith('live');
  if (
    periodNum === periodCount &&
    finalWinEnabled &&
    finalWindowAllowed &&
    part &&
    liveElapsedSec >= finalTriggerSec &&
    !match.periodEndAnnounced
  ) {
    const balance = suggestFinalPeriodBalanceSubs({
      part,
      allParts: match.parts,
      players: match.players,
      matrix: match.matrix,
      rules: effectiveRules,
      maxSubs: 2,
      periodIndex: periodCount - 1,
      liveElapsedSec,
    });
    const id = periodCount === 4
      ? `p4_sub_window_${Math.round(finalFraction * 100)}`
      : `p${periodCount}_sub_window_${Math.round(finalFraction * 100)}`;
    if (balance.pairs.length > 0 && !dismissedIds.has(id)) {
      const first = balance.pairs[0];
      suggestions.push({
        id,
        trigger: 'p4_sub_window',
        priority: 'high',
        partId: periodId,
        headline: `Ventana de cambios P${periodNum} (${Math.round(finalFraction * 100)}%)`,
        detail: `Equilibrar minutos: ${balance.summary}.`,
        speech: `Ventana de cambios en Parte ${periodNum}. Sugiero meter a ${first.inName} por ${first.outName} para equilibrar minutos.`,
        balancePairs: balance.pairs,
        actionType: 'apply_p4_balance',
        actionLabel: balance.pairs.length > 1 ? `Aplicar ${balance.pairs.length} cambios P${periodNum}` : `Meter a ${first.inName}`,
      });
    }
  }

  // 5. Últimos 90–120 s de partes previas al cierre (1..periodCount-1; en testMode 90 s: últimos 25 s)
  const windowThreshold = match.testMode ? 25 : 120;
  const minReq = Math.min(getRulesPeriodCount(effectiveRules), Math.max(0, Number(effectiveRules.minPeriodsPerPlayer ?? 2)));
  const strictNorm = effectiveRules.strictNormative !== false;
  if (
    periodNum >= 1 &&
    periodNum < periodCount &&
    clock.running &&
    remainingSec > 0 &&
    remainingSec <= windowThreshold &&
    !match.periodEndAnnounced
  ) {
    const pendingCount = part?.pendingSubs?.length || 0;
    const id = `final_window_${periodNum}`;
    if (!dismissedIds.has(id)) {
      suggestions.push({
        id,
        trigger: 'final_window',
        priority: 'soft',
        headline: `Últimos ${Math.ceil(remainingSec)} s de Parte ${periodNum}`,
        detail: pendingCount > 0
          ? `Preparar ${pendingCount} cambio(s) programado(s) para el descanso.`
          : strictNorm && minReq > 0
            ? `Revisa rotaciones y jugadores por debajo del mínimo de ${minReq} ${minReq === 1 ? 'parte' : 'partes'}.`
            : 'Revisa rotaciones para el siguiente tramo.',
        speech: speechTemplates.finalWindow(periodNum, Math.ceil(remainingSec), pendingCount),
        actionType: 'open_lineup',
        actionLabel: pendingCount > 0 ? `Aplicar ${pendingCount} cambio(s)` : 'Revisar partes',
      });
    }
  }

  // 6. 2+ rivales marcados con Peligro
  const threats = match.rival?.threats || [];
  if (threats.length >= 2) {
    const id = `threats_multi_${periodNum}_${threats.length}`;
    if (!dismissedIds.has(id)) {
      suggestions.push({
        id,
        trigger: 'multi_threat',
        priority: 'soft',
        headline: `${threats.length} focos de Peligro rival activos`,
        detail: 'Activar capa Presión / Red y fijar vigilancias en transición defensiva (T-DF).',
        speech: speechTemplates.multiThreat(threats.length),
        applyPayload: {
          phaseId: 'T-DF',
          overlayBlock: true,
          overlayPress: true,
          overlayLanes: false,
        },
        actionType: 'apply_strategy',
        actionLabel: 'Activar T-DF + Red',
      });
    }
  }

  const rank = { critical: 3, high: 2, soft: 1 };
  return suggestions.sort((a, b) => (rank[b.priority] || 0) - (rank[a.priority] || 0));
}
