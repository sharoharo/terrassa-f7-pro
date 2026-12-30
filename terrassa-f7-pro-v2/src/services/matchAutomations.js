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

/**
 * Construye la tarjeta "Charla de Descanso (60 s)" entre partes:
 *  - Quién entra (`entering`) y quién sale (`leaving`)
 *  - Alertas de normativa de partes mínimas (respetando `strictNormative` y `periodCount`)
 *  - Principal consigna táctica (`evaluateLineupMatchups`)
 *  - 1 jugada recomendada contra el rival actual adaptada al 7 de la siguiente parte
 *  - Guion hablado sin abreviaturas listo para `voiceCoach`
 */
export function buildHalfTimeBriefing({
  match,
  playbook = [],
  fromPeriod = 1,
  nextPeriod = 2,
  rankPlaysFn = null,
  normalizeSpeechFn = null,
} = {}) {
  if (!match) return null;
  const rules = match.competitionRules || {};
  const periodCount = getRulesPeriodCount({
    ...rules,
    periodCount: match.periodCount ?? rules.periodCount ?? rules.periodsCount,
  });
  const fromP = Math.max(1, Math.min(periodCount, Number(fromPeriod) || 1));
  const nextP = Math.max(1, Math.min(periodCount, Number(nextPeriod) || Math.min(periodCount, fromP + 1)));
  const fromPart = match.parts?.[`part${fromP}`];
  const nextPart = match.parts?.[`part${nextP}`];
  const players = Array.isArray(match.players) ? match.players : [];
  const byId = new Map(players.map((p) => [p.id, p]));

  const fromTokens = (fromPart?.homeTokens || []).filter((t) => t.playerId);
  const nextTokens = (nextPart?.homeTokens || []).filter((t) => t.playerId);
  const fromIds = new Set(fromTokens.map((t) => t.playerId));
  const nextIds = new Set(nextTokens.map((t) => t.playerId));

  // Consider pendingSubs scheduled on fromPart if not yet applied to nextPart
  const pendingSubs = Array.isArray(fromPart?.pendingSubs) ? fromPart.pendingSubs : [];
  const simulatedNextTokens = nextTokens.map((t) => ({ ...t }));
  if (pendingSubs.length > 0) {
    pendingSubs.forEach((sub) => {
      const idx = simulatedNextTokens.findIndex((t) => t.id === sub.outTokenId || t.playerId === sub.outPlayerId);
      if (idx >= 0 && sub.inPlayerId) {
        simulatedNextTokens[idx].playerId = sub.inPlayerId;
      }
    });
  }
  const effectiveNextIds = new Set(simulatedNextTokens.map((t) => t.playerId).filter(Boolean));

  const entering = simulatedNextTokens
    .filter((t) => t.playerId && !fromIds.has(t.playerId))
    .map((t) => {
      const p = byId.get(t.playerId);
      return p
        ? { playerId: p.id, dorsal: p.dorsal ?? p.number, name: p.name, slot: t.slot }
        : null;
    })
    .filter(Boolean);

  const leaving = fromTokens
    .filter((t) => t.playerId && !effectiveNextIds.has(t.playerId))
    .map((t) => {
      const p = byId.get(t.playerId);
      return p
        ? { playerId: p.id, dorsal: p.dorsal ?? p.number, name: p.name, slot: t.slot }
        : null;
    })
    .filter(Boolean);

  // Estado de normativa (partes mínimas)
  const strictNorm = match.strictNormative !== false && rules.strictNormative !== false;
  const minReq = Math.min(periodCount, Math.max(0, Number(rules.minPeriodsPerPlayer ?? 2)));
  const normativeAlerts = [];
  if (strictNorm && minReq > 0) {
    const remainingPartsAfter = Math.max(0, periodCount - nextP + 1);
    players
      .filter((p) => p.available !== false && p.status === 'available')
      .forEach((p) => {
        let playedSoFar = 0;
        for (let k = 1; k <= fromP; k += 1) {
          const pt = match.parts?.[`part${k}`];
          if ((pt?.homeTokens || []).some((t) => t.playerId === p.id)) playedSoFar += 1;
        }
        const plannedNext = effectiveNextIds.has(p.id) ? 1 : 0;
        const stillNeeded = Math.max(0, minReq - playedSoFar);
        if (stillNeeded > 0 && (stillNeeded >= remainingPartsAfter || !plannedNext)) {
          normativeAlerts.push({
            playerId: p.id,
            dorsal: p.dorsal ?? p.number,
            name: p.name,
            playedSoFar,
            minReq,
            plannedNext: Boolean(plannedNext),
            urgent: stillNeeded >= remainingPartsAfter && !plannedNext,
          });
        }
      });
  }

  // Emparejamiento y consigna clave para el 7 de la siguiente parte
  const matchup = evaluateLineupMatchups({
    homeTokens: simulatedNextTokens,
    awayTokens: nextPart?.awayTokens || fromPart?.awayTokens || [],
    players,
    rival: match.rival,
  });
  const topGap = matchup?.gaps?.[0] || null;
  const topMatchupCue = topGap
    ? {
        shortReason: topGap.shortReason,
        detail: topGap.detail,
        severity: topGap.severity,
        score: matchup.score,
      }
    : {
        shortReason: 'Bloque equilibrado para la siguiente parte',
        detail: 'Sin desajustes críticos detectados en los duelos actuales.',
        severity: 'ok',
        score: matchup?.score ?? 100,
      };

  // Jugada recomendada contra el rival actual (priorizando Plan de partido si existe)
  let recommendedPlay = null;
  if (typeof rankPlaysFn === 'function' && Array.isArray(playbook) && playbook.length > 0) {
    const ranked = rankPlaysFn(playbook, match.rival || {}, {
      activeStarters: [...effectiveNextIds],
      players,
    });
    const planSet = new Set(Array.isArray(match.matchPlanPlayIds) ? match.matchPlanPlayIds : []);
    const best = ranked.find((r) => planSet.has(r.play.id) && !r.hasKeyRoleIssue)
      || ranked.find((r) => r.matchesRival && !r.hasKeyRoleIssue)
      || ranked[0];
    if (best?.play) {
      recommendedPlay = {
        id: best.play.id,
        code: best.play.code,
        title: best.play.title,
        phase: best.play.phase,
        reason: best.matchReasons?.join(' · ') || best.play.rivalTip || 'Mejor encaje con el siete actual',
      };
    }
  }

  // Análisis de eventos clave registrados en la parte recién terminada (v2.28)
  const allKeyEvents = Array.isArray(match.keyEvents) ? match.keyEvents : [];
  const periodEvents = allKeyEvents.filter((e) => Number(e.period) === fromP);
  const eventSummary = {
    chance_home: 0,
    save_gk: 0,
    corner_home: 0,
    abp_danger: 0,
    total: periodEvents.length,
  };
  periodEvents.forEach((e) => {
    if (Object.prototype.hasOwnProperty.call(eventSummary, e.type)) {
      eventSummary[e.type] += 1;
    }
  });
  const homeGoalsInPeriod = (fromPart?.goals || []).filter((g) => g.team === 'home').length;
  const eventInsights = [];
  if (eventSummary.corner_home >= 2 && homeGoalsInPeriod === 0) {
    eventInsights.push(`${eventSummary.corner_home} córners a favor sin gol: ataca el segundo palo y el rechace.`);
  }
  if (eventSummary.save_gk >= 2) {
    eventInsights.push(`${eventSummary.save_gk} paradas del portero: cierra más rápido la frontal del área.`);
  }
  if (eventSummary.abp_danger >= 2) {
    eventInsights.push(`${eventSummary.abp_danger} faltas peligrosas concedidas: temporiza sin hacer falta cerca del área.`);
  }
  if (eventSummary.chance_home >= 3 && homeGoalsInPeriod === 0) {
    eventInsights.push(`${eventSummary.chance_home} ocasiones claras creadas: calma y precisión en el último toque.`);
  }

  // Guion hablado de 60 segundos sin abreviaturas
  const speechParts = [`Descanso antes de la parte ${nextP}.`];
  if (entering.length > 0) {
    speechParts.push(`Entran ${entering.map((e) => e.name).join(', ')}.`);
  }
  if (leaving.length > 0) {
    speechParts.push(`Descansan ${leaving.map((l) => l.name).join(', ')}.`);
  }
  if (topGap?.shortReason) {
    speechParts.push(`Consigna clave: ${topGap.shortReason}.`);
  }
  if (eventInsights.length > 0) {
    speechParts.push(`Dato de la parte ${fromP}: ${eventInsights[0]}`);
  }
  if (normativeAlerts.some((a) => a.urgent)) {
    const urg = normativeAlerts.filter((a) => a.urgent).map((a) => a.name).join(', ');
    speechParts.push(`Atención normativa: ${urg} necesita minutos para el mínimo de partes.`);
  }
  if (recommendedPlay) {
    speechParts.push(`Jugada recomendada: ${recommendedPlay.title}.`);
  }

  const rawSpeech = speechParts.join(' ');
  const spokenScript = typeof normalizeSpeechFn === 'function' ? normalizeSpeechFn(rawSpeech) : rawSpeech;

  return {
    fromPeriod: fromP,
    nextPeriod: nextP,
    entering,
    leaving,
    pendingSubsCount: pendingSubs.length,
    normativeAlerts,
    topMatchupCue,
    recommendedPlay,
    eventSummary,
    eventInsights,
    spokenScript,
  };
}

/**
 * Previsualización inteligente de un cambio en 1 toque ANTES de confirmarlo:
 *  1) Delta de `matchupScore` (duelos y huecos del 7 antes vs después)
 *  2) Validador de impacto futuro en mínimo de partes (`validateSubFutureImpact`)
 *  3) Cobertura de especialista en balón parado (`balonParado`) / lanzador fijado
 */
export function previewLiveSubstitutionImpact({
  match,
  mode = 'part1',
  outTokenId,
  inPlayerId,
  activePlay = null,
} = {}) {
  if (!match || !outTokenId || !inPlayerId) return null;
  const players = Array.isArray(match.players) ? match.players : [];
  const rules = match.competitionRules || {};
  const periodCount = getRulesPeriodCount({
    ...rules,
    periodCount: match.periodCount ?? rules.periodCount ?? rules.periodsCount,
  });
  const isPart = typeof mode === 'string' && mode.startsWith('part');
  const fallbackPeriod = Math.max(1, Math.min(periodCount, Number(match.clock?.period) || 1));
  const periodNum = isPart ? Math.max(1, Math.min(periodCount, Number(mode.replace('part', '')) || 1)) : fallbackPeriod;
  const board = match.parts?.[`part${periodNum}`] || match.parts?.part1 || match.tacticBoard;
  if (!board) return null;

  const outToken = (board.homeTokens || []).find((t) => t.id === outTokenId);
  const inPlayer = players.find((p) => p.id === inPlayerId);
  const outPlayer = outToken?.playerId ? players.find((p) => p.id === outToken.playerId) : null;
  if (!outToken || !inPlayer) return null;

  const simulatedTokens = (board.homeTokens || []).map((t) =>
    t.id === outTokenId ? { ...t, playerId: inPlayerId } : { ...t }
  );

  // 1) Impacto en matchupScore
  const beforeMatchup = evaluateLineupMatchups({
    homeTokens: board.homeTokens || [],
    awayTokens: board.awayTokens || [],
    players,
    rival: match.rival,
  });
  const afterMatchup = evaluateLineupMatchups({
    homeTokens: simulatedTokens,
    awayTokens: board.awayTokens || [],
    players,
    rival: match.rival,
  });
  const deltaScore = Math.round(((afterMatchup?.score ?? 100) - (beforeMatchup?.score ?? 100)) * 10) / 10;
  const beforeGapKeys = new Set((beforeMatchup?.gaps || []).map((g) => g.key));
  const afterGapKeys = new Set((afterMatchup?.gaps || []).map((g) => g.key));
  const resolvedGaps = (beforeMatchup?.gaps || []).filter((g) => !afterGapKeys.has(g.key));
  const addedGaps = (afterMatchup?.gaps || []).filter((g) => !beforeGapKeys.has(g.key));

  let matchupChip;
  if (deltaScore >= 4 || resolvedGaps.length > 0) {
    const label = resolvedGaps[0] ? `Cubre ${resolvedGaps[0].shortReason.split(':')[0]}` : `Mejora duelos (+${deltaScore})`;
    matchupChip = { kind: 'good', text: `✓ ${label}` };
  } else if (deltaScore <= -6 || addedGaps.length > 0) {
    const label = addedGaps[0] ? addedGaps[0].shortReason : `Baja duelo (${deltaScore})`;
    matchupChip = { kind: deltaScore <= -10 ? 'risk' : 'warn', text: `⚠ ${label}` };
  } else {
    // Compare specific slot skill (ritmo / defensa / pase) for crisp feedback
    const skOut = outPlayer?.skills || {};
    const skIn = inPlayer.skills || {};
    const ritmoDiff = (Number(skIn.ritmo) || 3) - (Number(skOut.ritmo) || 3);
    const defDiff = (Number(skIn.defensa) || 3) - (Number(skOut.defensa) || 3);
    if (ritmoDiff >= 2) matchupChip = { kind: 'good', text: '✓ +Ritmo en campo' };
    else if (defDiff >= 2) matchupChip = { kind: 'good', text: '✓ +Solidez defensiva' };
    else matchupChip = { kind: 'info', text: '= Duelo equilibrado' };
  }

  // 2) Impacto futuro en normativa de mínimo de partes
  let normative = { safe: true, atRiskPlayers: [], chipText: '✓ Normativa OK' };
  const strictNorm = match.strictNormative !== false && rules.strictNormative !== false;
  const minReq = Math.min(periodCount, Math.max(0, Number(rules.minPeriodsPerPlayer ?? 2)));
  if (isPart && strictNorm && minReq > 0 && outPlayer) {
    const validation = validateSubFutureImpact({
      parts: match.parts,
      players,
      rules: { ...rules, periodCount, periodsCount: periodCount, strictNormative: true, minPeriodsPerPlayer: minReq },
      currentPeriod: periodNum,
      outPlayerId: outPlayer.id,
      inPlayerId: inPlayer.id,
    });
    const atRisk = validation?.atRiskPlayers || [];
    normative = {
      safe: validation?.safe !== false,
      atRiskPlayers: atRisk,
      chipText: validation?.safe === false
        ? `⚠ Mínimo partes: ${atRisk[0]?.name || outPlayer.name}`
        : '✓ Mínimo partes OK',
    };
  }

  // 3) Impacto en especialista de Balón Parado (ABP)
  const outAbp = Number(outPlayer?.skills?.balonParado) || 0;
  const isLockedTaker = Boolean(outPlayer && activePlay?.lockedRoles?.LANZADOR_ABP === outPlayer.id);
  const afterStarters = simulatedTokens
    .map((t) => players.find((p) => p.id === t.playerId))
    .filter(Boolean);
  const bestAfterAbp = [...afterStarters].sort((a, b) => (Number(b.skills?.balonParado) || 0) - (Number(a.skills?.balonParado) || 0))[0] || null;
  const bestAfterVal = Number(bestAfterAbp?.skills?.balonParado) || 0;
  const lostSpecialist = Boolean((outAbp >= 4 || isLockedTaker) && bestAfterVal < 4);
  const abpChanged = Boolean((outAbp >= 4 || isLockedTaker) && outPlayer && bestAfterAbp && bestAfterAbp.id !== outPlayer.id);
  let abpChip = null;
  if (lostSpecialist) {
    abpChip = {
      kind: 'warn',
      text: `⚠ Sale lanzador ABP${bestAfterAbp ? ` (cubre #${bestAfterAbp.dorsal ?? bestAfterAbp.number})` : ''}`,
    };
  } else if (abpChanged) {
    abpChip = {
      kind: 'info',
      text: `✓ ABP cubierto (#${bestAfterAbp.dorsal ?? bestAfterAbp.number} ${bestAfterAbp.name})`,
    };
  }

  const chips = [
    matchupChip,
    { kind: normative.safe ? 'good' : 'risk', text: normative.chipText },
    ...(abpChip ? [abpChip] : []),
  ];

  const tone = !normative.safe || matchupChip.kind === 'risk'
    ? 'risk'
    : lostSpecialist || matchupChip.kind === 'warn'
      ? 'warn'
      : 'good';

  return {
    outPlayer: outPlayer ? { id: outPlayer.id, dorsal: outPlayer.dorsal ?? outPlayer.number, name: outPlayer.name } : null,
    inPlayer: { id: inPlayer.id, dorsal: inPlayer.dorsal ?? inPlayer.number, name: inPlayer.name },
    slot: outToken.slot,
    tone,
    deltaScore,
    beforeScore: beforeMatchup?.score ?? 100,
    afterScore: afterMatchup?.score ?? 100,
    resolvedGaps,
    addedGaps,
    normative,
    abpImpact: {
      lostSpecialist,
      bestAfter: bestAfterAbp ? { id: bestAfterAbp.id, dorsal: bestAfterAbp.dorsal ?? bestAfterAbp.number, name: bestAfterAbp.name, balonParado: bestAfterVal } : null,
    },
    chips,
    summary: chips.map((c) => c.text).join(' · '),
  };
}
