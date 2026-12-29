/**
 * Reglas puras de automatización táctica sobre el partido actual (sin historiales previos ni cajas negras).
 * Evalúa:
 *   1. Fin de parte alcanzado (`period_end`)
 *   2. Sanción/lesión en campo con efecto dominó (`evaluateSanctionDomino`) y fusión de crisis simultánea (`crisis_fused`)
 *   3. Racha de goles en contra (`conceded_streak`)
 *   4. Ventana de cambios en última parte con validador de impacto futuro (`validateSubFutureImpact`)
 *   5. Emparejamientos y huecos del 7 actual (`evaluateLineupMatchups` -> `matchupScore`)
 *   6. Ventana final de partes 1..N-1 y múltiples focos de Peligro rival
 *   7. Supresor anti-bucle intra-partido (>=2 descartes/reversiones no críticas en la misma parte)
 *   8. Priorización explícita por `urgencia × impacto × reversibilidad`
 */

import {
  evaluateLineupMatchups,
  evaluateSanctionDomino,
  validateSubFutureImpact,
  suggestFinalPeriodBalanceSubs,
  getRulesPeriodCount,
} from '../engines/lineupEngine.js';
import { getConcededStreakPlan } from '../engines/strategyEngine.js';
import { speechTemplates } from './speechTemplates.js';

/**
 * Calcula la prioridad táctica explícita: `urgencia × impacto × reversibilidad`.
 */
export function scoreSuggestionPriority(sug) {
  if (!sug) return { urgency: 1, impact: 1, reversibility: 1, priorityScore: 1 };
  const byTrigger = {
    period_end:      { urgency: 5.0, impact: 5.0, reversibility: 1.2 },
    crisis_fused:    { urgency: 5.0, impact: 5.0, reversibility: 1.4 },
    blue_card:       { urgency: 4.8, impact: 4.6, reversibility: 1.4 },
    red_card:        { urgency: 4.9, impact: 4.8, reversibility: 1.3 },
    injury:          { urgency: 4.8, impact: 4.6, reversibility: 1.4 },
    conceded_streak: { urgency: 3.9, impact: 4.2, reversibility: 1.6 },
    p4_sub_window:   { urgency: 3.6, impact: 3.8, reversibility: 1.4 },
    matchup_gap:     { urgency: sug.priority === 'high' ? 3.4 : 2.2, impact: sug.priority === 'high' ? 3.8 : 2.8, reversibility: 1.6 },
    rival_change:    { urgency: 3.0, impact: 3.3, reversibility: 1.7 },
    final_window:    { urgency: 2.8, impact: 3.2, reversibility: 1.5 },
    multi_threat:    { urgency: 2.5, impact: 3.0, reversibility: 1.6 },
  };
  const base = byTrigger[sug.trigger] || { urgency: 2.5, impact: 2.5, reversibility: 1.4 };
  const gkBoost = sug.domino?.isGKImpact ? 0.5 : 0;
  const urgency = Math.min(5, base.urgency + gkBoost);
  const impact = Math.min(5, base.impact + gkBoost);
  const reversibility = base.reversibility;
  const priorityScore = Math.round(urgency * impact * reversibility * 10) / 10;
  return { urgency, impact, reversibility, priorityScore };
}

/**
 * Supresor anti-bucle intra-partido:
 * Si una sugerencia NO crítica fue descartada o revertida (`undone_4s`) >= 2 veces
 * en la misma parte desde el último `rivalEpoch` (`rival_change`), se suprime hasta
 * que cambie la parte o se produzca un cambio relevante del rival.
 */
export function isSuggestionSuppressed(suggestion, sessionDecisions, periodNum = 1) {
  if (!suggestion || suggestion.priority === 'critical') return false;
  if (!sessionDecisions || typeof sessionDecisions !== 'object') return false;

  const key = suggestion.suppressionKey || suggestion.trigger;
  if (!key) return false;
  const curPeriod = Number(periodNum) || 1;
  const curEpoch = Number(sessionDecisions.rivalEpoch) || 0;

  const explicit = sessionDecisions.suppressed?.[key];
  if (explicit && explicit.period === curPeriod && explicit.rivalEpoch === curEpoch) {
    return true;
  }

  const entries = Array.isArray(sessionDecisions.entries) ? sessionDecisions.entries : [];
  const negativeCount = entries.filter(
    (e) =>
      e &&
      e.key === key &&
      e.period === curPeriod &&
      (Number(e.rivalEpoch) || 0) === curEpoch &&
      (e.outcome === 'dismissed' || e.outcome === 'undone_4s')
  ).length;

  return negativeCount >= 2;
}

export function evaluateMatchAutomations({
  match,
  mode,
  liveElapsedSec = 0,
  dismissedIds = new Set(),
  sessionDecisions = null,
  activeMoment = null,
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
  const activeBoard = part || match.tacticBoard;
  const durationSec = Number(match.periodDurationSec) || (match.testMode ? 90 : 900);
  const remainingSec = Math.max(0, durationSec - liveElapsedSec);
  const events = match.score?.events || [];
  const isFinalPeriod = periodNum >= periodCount;

  // 1. Fin de parte alcanzado (aviso único controlado por periodEndAnnounced)
  if (clock.running && liveElapsedSec >= durationSec && !match.periodEndAnnounced) {
    suggestions.push({
      id: `period_end_${periodNum}`,
      trigger: 'period_end',
      suppressionKey: 'period_end',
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

  // 2. Tarjeta azul / roja / lesión en titular en cancha (con efecto dominó y validador futuro)
  let sanctionSug = null;
  if (part) {
    const affectedTokens = (part.homeTokens || []).filter((t) => {
      if (!t.playerId) return false;
      const p = (match.players || []).find((pl) => pl.id === t.playerId);
      return p && (p.status === 'blue_card' || p.status === 'injured' || p.status === 'red_card');
    });
    if (affectedTokens.length > 0) {
      const tok = affectedTokens[0];
      const locked = match.players.find((pl) => pl.id === tok.playerId);
      const domino = evaluateSanctionDomino({
        part,
        parts: match.parts,
        players: match.players,
        matrix: match.matrix,
        rules: effectiveRules,
        currentPeriod: periodNum,
        lockedPlayerId: locked.id,
        slot: tok.slot,
        weights: match.lineupWeights,
      });
      const id = `sanction_${locked.id}_${periodNum}`;
      if (!dismissedIds.has(id)) {
        const statusLabel = locked.status === 'injured' ? 'Lesión' : locked.status === 'red_card' ? 'Tarjeta roja' : 'Tarjeta azul';
        const triggerKey = locked.status === 'injured' ? 'injury' : locked.status === 'red_card' ? 'red_card' : 'blue_card';
        sanctionSug = {
          id,
          trigger: triggerKey,
          suppressionKey: triggerKey,
          priority: 'critical',
          headline: `${statusLabel}: #${locked.dorsal ?? locked.number} ${locked.name}`,
          detail: domino.reason,
          speech: locked.status === 'injured'
            ? speechTemplates.injury(locked.name, domino.suggestedPlayer?.name, tok.slot)
            : speechTemplates.blueCard(locked.name, domino.suggestedPlayer?.name, tok.slot),
          domino,
          futureImpact: domino.futureImpact,
          replacement: domino.suggestedPlayer
            ? { tokenId: tok.id, outPlayerId: locked.id, inPlayerId: domino.suggestedPlayer.id, inName: domino.suggestedPlayer.name, slot: tok.slot }
            : null,
          actionType: domino.suggestedPlayer ? 'apply_replacement' : 'open_players',
          actionLabel: domino.suggestedPlayer ? `Meter a ${domino.suggestedPlayer.name}` : 'Ver banquillo',
        };
      }
    }
  }

  // 3. Racha de goles en contra (2+ consecutivos rival o ≥2 recibidos en la parte actual)
  let streakSug = null;
  const lastTwo = events.slice(-2);
  const consecutiveAway = lastTwo.length === 2 && lastTwo.every((ev) => ev.team === 'away');
  const partAwayCount = (part?.goals || []).filter((g) => g.team === 'away').length;
  if (consecutiveAway || partAwayCount >= 2) {
    const id = `conceded_streak_${periodNum}_${events.length}`;
    if (!dismissedIds.has(id)) {
      const diff = (match.score?.team || 0) - (match.score?.rival || 0);
      const plan = getConcededStreakPlan({ diff, periodNum, periodCount, objective: match.objective || 'win' });
      streakSug = {
        id,
        trigger: 'conceded_streak',
        suppressionKey: 'conceded_streak',
        priority: 'high',
        headline: `Racha en contra · ${plan.headline}`,
        detail: plan.detail,
        speech: plan.speech,
        applyPayload: plan.applyPayload,
        actionType: 'apply_strategy',
        actionLabel: plan.actionLabel,
      };
    }
  }

  // Fusión de crisis simultánea (sanción/lesión + racha de goles en contra -> 1 sola acción secuencial)
  if (sanctionSug && streakSug) {
    const fusedId = `crisis_${sanctionSug.id}_${streakSug.id}`;
    if (!dismissedIds.has(fusedId)) {
      const repLabel = sanctionSug.replacement ? `1) Meter a ${sanctionSug.replacement.inName} (${sanctionSug.replacement.slot})` : '1) Cubrir hueco en campo';
      const stratLabel = `2) ${streakSug.actionLabel}`;
      const dominoExtra = sanctionSug.domino?.nextAbpOwner
        ? ` · ABP → ${sanctionSug.domino.nextAbpOwner.name}`
        : '';
      suggestions.push({
        id: fusedId,
        trigger: 'crisis_fused',
        suppressionKey: 'crisis_fused',
        priority: 'critical',
        headline: `Plan de crisis: ${sanctionSug.headline} + racha en contra`,
        detail: `${repLabel} → ${stratLabel}${dominoExtra}.`,
        speech: `Plan de crisis: ${sanctionSug.replacement ? `mete a ${sanctionSug.replacement.inName}` : 'cubre el hueco'} y ${streakSug.actionLabel}.`,
        steps: [repLabel, stratLabel],
        replacement: sanctionSug.replacement,
        domino: sanctionSug.domino,
        futureImpact: sanctionSug.futureImpact,
        applyPayload: streakSug.applyPayload,
        actionType: 'apply_crisis_plan',
        actionLabel: 'Aplicar plan secuencial (2 pasos)',
      });
    }
  } else {
    if (sanctionSug) suggestions.push(sanctionSug);
    if (streakSug) suggestions.push(streakSug);
  }

  // 4. Ventana de cambios en vivo en la última parte (Parte N: 1, 2, 3 o 4) con validador de impacto futuro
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
      const futureImpact = validateSubFutureImpact({
        parts: match.parts,
        players: match.players,
        rules: effectiveRules,
        currentPeriod: periodNum,
        outPlayerId: first.outPlayerId,
        inPlayerId: first.inPlayerId,
        isLive: true,
      });
      const riskNote = !futureImpact.ok && futureImpact.reason ? ` · ⚠ ${futureImpact.reason}` : '';
      suggestions.push({
        id,
        trigger: 'p4_sub_window',
        suppressionKey: 'p4_sub_window',
        priority: 'high',
        partId: periodId,
        headline: `Ventana de cambios P${periodNum} (${Math.round(finalFraction * 100)}%)`,
        detail: `Equilibrar minutos: ${balance.summary}${riskNote}.`,
        speech: `Ventana de cambios en Parte ${periodNum}. Sugiero meter a ${first.inName} por ${first.outName} para equilibrar minutos.`,
        balancePairs: balance.pairs,
        futureImpact,
        actionType: 'apply_p4_balance',
        actionLabel: balance.pairs.length > 1 ? `Aplicar ${balance.pairs.length} cambios P${periodNum}` : `Meter a ${first.inName}`,
      });
    }
  }

  // 5. Motor de emparejamientos y huecos del XI actual (`matchupScore`)
  if (activeBoard && (activeBoard.homeTokens || []).some((t) => t.playerId)) {
    const matchup = evaluateLineupMatchups({
      homeTokens: activeBoard.homeTokens,
      awayTokens: activeBoard.awayTokens,
      players: match.players,
      threats: match.rival?.threats || [],
      rival: match.rival || {},
      activeMoment,
    });
    if (matchup.topAlert) {
      const alert = matchup.topAlert;
      const id = `${alert.id}_p${periodNum}`;
      if (!dismissedIds.has(id)) {
        suggestions.push({
          id,
          trigger: 'matchup_gap',
          suppressionKey: alert.key,
          priority: alert.severity === 'high' ? 'high' : 'soft',
          headline: alert.shortCue,
          detail: `${alert.detail} (Ajuste XI: ${matchup.matchupScore}/100)`,
          speech: alert.shortCue,
          matchupScore: matchup.matchupScore,
          matchupAlert: alert,
          applyPayload: alert.applyPayload || { phaseId: 'T-DF', overlayBlock: true },
          actionType: 'apply_strategy',
          actionLabel: alert.applyPayload?.phaseId ? `Ajustar ${alert.applyPayload.phaseId}` : 'Ajustar pizarra',
        });
      }
    }
  }

  // 6. Últimos 90–120 s de partes previas al cierre (1..periodCount-1; en testMode 90 s: últimos 25 s)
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
        suppressionKey: 'final_window',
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

  // 7. 2+ rivales marcados con Peligro
  const threats = match.rival?.threats || [];
  if (threats.length >= 2) {
    const id = `threats_multi_${periodNum}_${threats.length}`;
    if (!dismissedIds.has(id)) {
      suggestions.push({
        id,
        trigger: 'multi_threat',
        suppressionKey: 'multi_threat',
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

  // Filtrado anti-bucle intra-partido + puntuación `urgencia × impacto × reversibilidad`
  const active = suggestions
    .filter((sug) => !isSuggestionSuppressed(sug, sessionDecisions, periodNum))
    .map((sug) => {
      const scoring = scoreSuggestionPriority(sug);
      return { ...sug, ...scoring };
    });

  const rank = { critical: 3, high: 2, soft: 1 };
  return active.sort((a, b) => {
    const tierDiff = (rank[b.priority] || 0) - (rank[a.priority] || 0);
    if (tierDiff !== 0) return tierDiff;
    return (b.priorityScore || 0) - (a.priorityScore || 0);
  });
}
