/**
 * Motor puro de alineaciones (sin cajas negras) — Terrassa F7 Pro v2.3.
 * Prioridad estricta tanto en generación como en relevos por tarjeta azul/lesión:
 *   1) Mínimo de 2 partes (equidad / urgencia reglamentaria)
 *   2) Posición principal (`primaryPos`)
 *   3) Posición secundaria (`secondaryPos[]`)
 *   4) Habilidad clave de la posición (`skills` 1–5)
 */

import { FORMATIONS, DEFAULT_LINEUP_WEIGHTS } from '../data/defaults.js';

export const POSITION_KEY_SKILL = {
  P:  ['defensa', 'pase'],
  DD: ['defensa', 'ritmo'],
  DI: ['defensa', 'ritmo'],
  C:  ['defensa', 'pase'],
  BD: ['ritmo', 'pase'],
  BI: ['ritmo', 'pase'],
  MC: ['pase', 'defensa'],
  ED: ['ritmo', 'unoVsUno'],
  EI: ['ritmo', 'unoVsUno'],
  DC: ['gol', 'unoVsUno'],
};

function clampSkill(val, fallback = 3) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(5, Math.round(n)));
}

export function getPlayerKeySkillScore(player, slot) {
  const keys = POSITION_KEY_SKILL[slot] || ['pase', 'defensa'];
  if (player?.skills) {
    const vals = keys.map((k) => clampSkill(player.skills[k], 3));
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length; // 1..5
    const abpBonus = clampSkill(player.skills.balonParado, 3) >= 4 ? 0.25 : 0;
    return Math.min(5, Math.round((avg + abpBonus) * 10) / 10);
  }
  // Fallback legacy traits (1..10 -> 1..5)
  const t = player?.traits || {};
  const map = {
    ritmo: (t.velocidad || 6) / 2,
    gol: (t.finalizacion || 6) / 2,
    defensa: (t.intensidad_def || 6) / 2,
    pase: (t.salida || 6) / 2,
    unoVsUno: ((t.velocidad || 6) + (t.vision || 6)) / 4,
    balonParado: (t.balon_parado || 6) / 2,
  };
  const vals = keys.map((k) => map[k] || 3);
  return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
}

export function getPositionMatchRank(player, slot) {
  const pPos = player?.primaryPos || player?.primarySlot || '';
  const sec = Array.isArray(player?.secondaryPos) ? player.secondaryPos : [];
  if (pPos === slot) return 2; // exact primaryPos
  if (sec.includes(slot)) return 1; // secondaryPos
  return 0;
}

export function getSecondaryPositionIndex(player, slot) {
  const sec = Array.isArray(player?.secondaryPos) ? player.secondaryPos : [];
  return sec.indexOf(slot);
}

export function scorePlayerForSlot({
  player,
  matrix,
  slot,
  playedCount = 0,
  benchedLast = false,
  weights = DEFAULT_LINEUP_WEIGHTS,
}) {
  const posRank = getPositionMatchRank(player, slot); // 2 | 1 | 0
  const secIndex = posRank === 1 ? getSecondaryPositionIndex(player, slot) : -1;
  const keySkill = getPlayerKeySkillScore(player, slot); // 1..5
  const apt = Number(matrix?.[player.id]?.[slot]) || (posRank === 2 ? 10 : posRank === 1 ? Math.max(6, 8 - Math.min(2, secIndex)) : 4);
  const fairness = Math.max(1, 10 - playedCount * 2.3) + (benchedLast ? 2.8 : 0);

  // Explicit strict hierarchy weighting:
  //   primaryPos (+14), secondaryPos (+7 + orden en secondaryPos[]), keySkill (1..5 -> up to +5), fairness/apt tiebreak
  const secOrderBonus = posRank === 1 && secIndex >= 0 ? Math.max(0, 1.5 - secIndex * 0.25) : 0;
  const posBonus = posRank === 2 ? 14 : posRank === 1 ? 7 + secOrderBonus : 0;
  const total =
    posBonus +
    keySkill * 1.15 +
    apt * (weights.aptitude ?? 0.35) +
    fairness * (weights.fairness ?? 0.35);

  return {
    total: Math.round(total * 100) / 100,
    posRank,
    secIndex,
    keySkill,
    apt,
    trait: keySkill,
    fairness: Math.round(fairness * 10) / 10,
  };
}

export function getRulesPeriodCount(rules) {
  const raw = rules?.periodCount ?? rules?.periodsCount;
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return 4;
  return Math.max(1, Math.min(4, n));
}

export function doesBlueCardLockRest(rules) {
  if (rules?.blueCardLocksRest !== undefined) return Boolean(rules.blueCardLocksRest);
  if (rules?.blueCard?.locksRestOfMatch !== undefined) return Boolean(rules.blueCard.locksRestOfMatch);
  return true;
}

export function isNaturalGK(player) {
  return Boolean(player && (player.isGK || (player.primaryPos || player.primarySlot) === 'P'));
}

export function isPlayerSelectable(player, rules, { periodIndex = null } = {}) {
  if (!player) return false;
  if (player.available === false) return false;
  if (player.callupStatus === 'absent') return false;
  if (player.callupStatus === 'late' && periodIndex === 0 && getRulesPeriodCount(rules) >= 2) {
    return false;
  }
  if (player.status === 'injured' || player.status === 'red_card') return false;
  if (player.status === 'blue_card' && doesBlueCardLockRest(rules)) return false;
  return true;
}

/**
 * Devuelve los jugadores convocados y seleccionables que ya no alcanzan o están
 * en riesgo de no alcanzar el mínimo reglamentario de partes (`minPeriodsPerPlayer`).
 */
export function getPlayersAtMinPeriodsRisk({ parts, players, rules, currentPeriod = 1 }) {
  const totalPeriods = getRulesPeriodCount(rules);
  const strictNormative = rules?.strictNormative !== false;
  const rawMin = Number(rules?.minPeriodsPerPlayer ?? 2);
  const minReq = Math.max(0, Math.min(totalPeriods, Number.isFinite(rawMin) ? rawMin : 2));
  const safePeriod = Math.max(1, Math.min(totalPeriods, Number(currentPeriod) || 1));
  const remainingAfterCurrent = Math.max(0, totalPeriods - safePeriod);

  if (!strictNormative || minReq <= 0) {
    return { compliant: 0, total: 0, atRisk: [], minReq, remaining: remainingAfterCurrent, strictNormative };
  }

  const partList = ['part1', 'part2', 'part3', 'part4'].slice(0, totalPeriods);
  const counts = {};
  (players || []).forEach((p) => { counts[p.id] = 0; });

  // Count assigned parts up through totalPeriods (for planning compliance) and played up to currentPeriod (for feasibility)
  const playedSoFar = {};
  (players || []).forEach((p) => { playedSoFar[p.id] = 0; });

  partList.forEach((pid, idx) => {
    const part = parts?.[pid];
    if (!part) return;
    const seen = new Set((part.homeTokens || []).map((t) => t.playerId).filter(Boolean));
    (part.stints || []).forEach((st) => {
      if (st?.playerId) seen.add(st.playerId);
    });
    seen.forEach((id) => {
      counts[id] = (counts[id] || 0) + 1;
      if (idx + 1 <= safePeriod) playedSoFar[id] = (playedSoFar[id] || 0) + 1;
    });
  });

  const eligible = (players || []).filter((p) => isPlayerSelectable(p, rules));
  const atRisk = [];
  let compliant = 0;

  eligible.forEach((p) => {
    const planned = counts[p.id] || 0;
    const played = playedSoFar[p.id] || 0;
    const maxReachable = played + remainingAfterCurrent;
    const isCompliant = planned >= minReq || (safePeriod < totalPeriods && maxReachable >= minReq && planned === 0 && safePeriod === 1);
    const cannotReach = maxReachable < minReq;
    const underPlanned = planned < minReq;
    if (cannotReach || (safePeriod >= 2 && underPlanned)) {
      atRisk.push({ player: p, played, planned, minReq, cannotReach });
    } else if (isCompliant || !underPlanned) {
      compliant += 1;
    } else {
      atRisk.push({ player: p, played, planned, minReq, cannotReach });
    }
  });

  return {
    compliant,
    total: eligible.length,
    atRisk,
    minReq,
    remaining: remainingAfterCurrent,
    strictNormative,
  };
}

/**
 * Genera una alineación óptima y explicable para un tramo dado:
 * 0) Portero natural fijado en `P` (salvo exclusión por estado/lesión/sanción)
 * 1) mínimo 2 partes, 2) primaryPos, 3) secondaryPos, 4) habilidad clave.
 */
export function generateLineup({
  players,
  matrix,
  formation = '3-3',
  periodIndex = 0,
  rules,
  history = {},
  weights = DEFAULT_LINEUP_WEIGHTS,
}) {
  const formObj = typeof formation === 'string' ? FORMATIONS[formation] || FORMATIONS['3-3'] : formation;
  const slots = formObj.positions.map((p) => p.slot);
  const eligible = (players || []).filter((p) => isPlayerSelectable(p, rules, { periodIndex }));
  const warnings = [];
  const rationale = [];

  if (eligible.length < slots.length) {
    warnings.push(`Solo hay ${eligible.length} jugadores disponibles para ${slots.length} puestos.`);
  }
  if (slots.includes('P') && !eligible.some((p) => isNaturalGK(p))) {
    warnings.push(`P${periodIndex + 1}: sin portero natural disponible (se asigna jugador de campo en portería).`);
  }

  const playedCounts = history.playedCounts || {};
  const lastBenchedSet = new Set(history.lastBenchedIds || []);
  const totalPeriods = getRulesPeriodCount(rules);
  const remainingPeriods = Math.max(1, totalPeriods - periodIndex);
  const rawMin = Number(rules?.minPeriodsPerPlayer ?? 2);
  const minReq = Math.max(0, Math.min(totalPeriods, Number.isFinite(rawMin) ? rawMin : 2));

  const chosenIds = new Set();
  const starters = {};

  // Order slots: GK first, then spine (C, MC, DC), then flanks (DI/DD, BI/BD, EI/ED)
  const orderedSlots = [...slots].sort((a, b) => {
    const prio = { P: 0, C: 1, MC: 2, DC: 3, DI: 4, DD: 5, BI: 6, BD: 7, EI: 8, ED: 9 };
    return (prio[a] ?? 12) - (prio[b] ?? 12);
  });

  orderedSlots.forEach((slot) => {
    const candidates = eligible
      .filter((p) => !chosenIds.has(p.id))
      .map((p) => {
        const played = Number(playedCounts[p.id] || 0);
        const need = Math.max(0, minReq - played);
        const gk = isNaturalGK(p);
        const doubtful = p.callupStatus === 'doubtful';
        // Priority #1: min periods (strictly dominates outfield position bonuses when player is falling behind)
        const minTier = need >= remainingPeriods ? 3 : need > 0 ? 2 : 0;
        const score = scorePlayerForSlot({
          player: p,
          matrix,
          slot,
          playedCount: played,
          benchedLast: lastBenchedSet.has(p.id),
          weights,
        });
        return {
          player: p,
          need,
          minTier,
          gk,
          doubtful,
          score,
        };
      })
      .sort((a, b) => {
        // 0) Portero natural fijado en P (y jugadores de campo prioritarios fuera de P)
        if (slot === 'P' && a.gk !== b.gk) return a.gk ? -1 : 1;
        if (slot !== 'P' && a.gk !== b.gk) return a.gk ? 1 : -1;
        // 1) Mínimo de partes (urgencia)
        if (b.minTier !== a.minTier) return b.minTier - a.minTier;
        if (b.need !== a.need) return b.need - a.need;
        // 2) primaryPos (2) > secondaryPos (1) > other (0)
        if (b.score.posRank !== a.score.posRank) return b.score.posRank - a.score.posRank;
        // 2b) Orden explícito dentro de secondaryPos[] (menor índice = mayor prioridad antes de skills/equidad)
        if (a.score.posRank === 1 && b.score.posRank === 1 && a.score.secIndex !== b.score.secIndex) {
          return a.score.secIndex - b.score.secIndex;
        }
        // 3) Habilidad clave de la posición (1..5)
        if (b.score.keySkill !== a.score.keySkill) return b.score.keySkill - a.score.keySkill;
        // 3b) Dosificar ligeramente a jugadores marcados como Tocado en igualdad de condiciones
        if (a.doubtful !== b.doubtful) return a.doubtful ? 1 : -1;
        // 4) Tiebreak por equidad / aptitud
        return b.score.total - a.score.total;
      });

    if (candidates.length > 0) {
      const pick = candidates[0];
      chosenIds.add(pick.player.id);
      starters[slot] = pick.player.id;
      const posTxt = pick.score.posRank === 2
        ? 'pos.1ª'
        : pick.score.posRank === 1
          ? `pos.2ª #${pick.score.secIndex + 1}`
          : 'poliv.';
      const reasonParts = [posTxt, `hab ${pick.score.keySkill}/5`];
      if (pick.minTier >= 3 && minReq > 0) reasonParts.push(`urg. mín. ${minReq}p`);
      else if (pick.need > 0) reasonParts.push(`faltan ${pick.need}p`);
      rationale.push(`${slot}: ${pick.player.name} (${reasonParts.join(', ')})`);
    } else {
      starters[slot] = null;
    }
  });

  const bench = (players || [])
    .filter((p) => !chosenIds.has(p.id))
    .map((p) => p.id);

  if (minReq > 0 && rules?.strictNormative !== false) {
    const periodsAfterThis = Math.max(0, totalPeriods - (periodIndex + 1));
    bench.forEach((pid) => {
      const p = players.find((pl) => pl.id === pid);
      if (!p || !isPlayerSelectable(p, rules)) return;
      const played = Number(playedCounts[pid] || 0);
      if (played + periodsAfterThis < minReq) {
        warnings.push(`${p.name} quedaría por debajo del mínimo (${minReq} ${minReq === 1 ? 'parte' : 'partes'}).`);
      }
    });
  }

  return { starters, bench, warnings, rationale };
}

/**
 * Sugiere en 1 toque el mejor suplente ante Tarjeta Azul o Lesión.
 * Prioridad estricta:
 *   1) Mínimo de partes, 2) primaryPos, 3) orden en secondaryPos[], 4) habilidad clave.
 */
export function suggestBlueCardReplacement({
  lockedPlayerId,
  slot,
  benchIds,
  players,
  matrix,
  history = {},
  rules = { minPeriodsPerPlayer: 2 },
  weights = DEFAULT_LINEUP_WEIGHTS,
}) {
  const totalPeriods = getRulesPeriodCount(rules);
  const rawMin = Number(rules?.minPeriodsPerPlayer ?? 2);
  const minReq = Math.max(0, Math.min(totalPeriods, Number.isFinite(rawMin) ? rawMin : 2));
  const candidates = (benchIds || [])
    .map((id) => players.find((p) => p.id === id))
    .filter((p) => p && p.id !== lockedPlayerId && isPlayerSelectable(p, rules))
    .map((p) => {
      const played = Number(history.playedCounts?.[p.id] || 0);
      const need = Math.max(0, minReq - played);
      const score = scorePlayerForSlot({
        player: p,
        matrix,
        slot: slot || p.primaryPos || p.primarySlot || 'C',
        playedCount: played,
        benchedLast: false,
        weights,
      });
      return { player: p, played, need, score };
    })
    .sort((a, b) => {
      if (b.need !== a.need) return b.need - a.need;
      if (b.score.posRank !== a.score.posRank) return b.score.posRank - a.score.posRank;
      if (a.score.posRank === 1 && b.score.posRank === 1 && a.score.secIndex !== b.score.secIndex) {
        return a.score.secIndex - b.score.secIndex;
      }
      if (b.score.keySkill !== a.score.keySkill) return b.score.keySkill - a.score.keySkill;
      return b.score.total - a.score.total;
    });

  const best = candidates[0] || null;
  const posLabel = best
    ? (best.score.posRank === 2
      ? 'pos. principal'
      : best.score.posRank === 1
        ? `pos. secundaria #${best.score.secIndex + 1}`
        : 'polivalente')
    : '';
  const needLabel = best?.need > 0 ? `necesita ${best.need}p · ` : '';
  return {
    suggestedPlayer: best?.player || null,
    rankedCandidates: candidates,
    reason: best
      ? `Relevo óptimo en ${slot}: ${needLabel}${posLabel} · hab. clave ${best.score.keySkill}/5`
      : 'No hay suplentes disponibles en el banquillo.',
  };
}

/**
 * Evalúa avisos de normativa en todas las partes activas (1..periodCount, sin bloquear al cuerpo técnico).
 */
export function evaluateMatchWarnings({ parts, players, rules }) {
  const warnings = [];
  const totalPeriods = getRulesPeriodCount(rules);
  const strictNormative = rules?.strictNormative !== false;
  const rawMin = Number(rules?.minPeriodsPerPlayer || 0);
  const minReq = Math.max(0, Math.min(totalPeriods, Number.isFinite(rawMin) ? rawMin : 0));
  const blueLocks = doesBlueCardLockRest(rules);
  const partList = ['part1', 'part2', 'part3', 'part4'].slice(0, totalPeriods);

  const counts = {};
  (players || []).forEach((p) => { counts[p.id] = 0; });

  partList.forEach((pid, idx) => {
    const part = parts?.[pid];
    if (!part) return;
    const seen = new Set();
    (part.homeTokens || []).forEach((t) => {
      if (!t.playerId) return;
      const p = players.find((pl) => pl.id === t.playerId);
      if (p) {
        if (p.status === 'injured' || p.status === 'red_card') {
          warnings.push(`P${idx + 1}: ${p.name} está marcado como ${p.status === 'injured' ? 'lesionado' : 'tarjeta roja'}.`);
        } else if (p.status === 'blue_card' && blueLocks && idx > 0) {
          if (part.blueCardOriginPart !== pid) {
            warnings.push(`P${idx + 1}: ${p.name} tiene tarjeta azul y está bloqueado.`);
          }
        } else if (p.available === false || p.callupStatus === 'absent') {
          warnings.push(`P${idx + 1}: ${p.name} no está convocado/disponible.`);
        } else if (p.callupStatus === 'late' && idx === 0 && totalPeriods >= 2) {
          warnings.push(`P1: ${p.name} llega tarde (convocado desde P2).`);
        }
        seen.add(p.id);
      }
    });
    (part.stints || []).forEach((st) => {
      if (st?.playerId) seen.add(st.playerId);
    });
    seen.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
  });

  if (strictNormative && minReq > 0) {
    (players || []).forEach((p) => {
      if (p.available === false || p.callupStatus === 'absent' || p.status === 'injured' || p.status === 'red_card') return;
      if (p.status === 'blue_card' && blueLocks) return;
      if ((counts[p.id] || 0) < minReq) {
        warnings.push(`${p.name}: ${counts[p.id] || 0}/${minReq} ${minReq === 1 ? 'parte planificada' : 'partes planificadas'} (bajo mínimo).`);
      }
    });
  }

  return [...new Set(warnings)];
}

export function buildPlayedCountsBeforePart(parts, beforeIndex, periodCount = 4) {
  const maxP = Math.max(1, Math.min(4, Number(periodCount) || 4));
  const limit = Math.max(0, Math.min(Number(beforeIndex) || 0, maxP));
  const partList = ['part1', 'part2', 'part3', 'part4'].slice(0, maxP);
  const counts = {};
  let lastBenchedIds = [];
  for (let i = 0; i < limit; i++) {
    const part = parts?.[partList[i]];
    if (!part) continue;
    const starters = new Set((part.homeTokens || []).map((t) => t.playerId).filter(Boolean));
    (part.stints || []).forEach((st) => {
      if (st?.playerId) starters.add(st.playerId);
    });
    starters.forEach((id) => {
      counts[id] = (counts[id] || 0) + 1;
    });
    if (i === limit - 1) {
      lastBenchedIds = part.lastBenchSnapshot || [];
    }
  }
  return { playedCounts: counts, lastBenchedIds };
}

function sumRecordedStintSec(allParts, playerId, maxPeriods, liveElapsedSec = 0) {
  const partList = ['part1', 'part2', 'part3', 'part4'].slice(0, maxPeriods);
  let total = 0;
  let hasAny = false;
  partList.forEach((pid, idx) => {
    const stints = allParts?.[pid]?.stints;
    if (!Array.isArray(stints) || !stints.length) return;
    hasAny = true;
    stints.forEach((st) => {
      if (st?.playerId !== playerId) return;
      const start = Math.max(0, Number(st.inSec) || 0);
      if (st.outSec !== null && st.outSec !== undefined) {
        total += Math.max(0, Number(st.outSec) - start);
      } else if (idx === maxPeriods - 1 && liveElapsedSec > start) {
        total += Math.max(0, liveElapsedSec - start);
      }
    });
  });
  return hasAny ? Math.round(total) : null;
}

/**
 * Propone cambios en vivo durante la última parte (Parte N, 1..4) para equilibrar minutos:
 * empareja suplentes con menos partes/minutos jugados (priorizando bajo el mínimo)
 * con jugadores de campo en cancha que acumulan más partes/minutos, respetando al portero natural.
 */
export function suggestFinalPeriodBalanceSubs({
  part,
  allParts,
  players = [],
  matrix = {},
  rules = { minPeriodsPerPlayer: 2 },
  maxSubs = 2,
  periodIndex = undefined,
  liveElapsedSec = 0,
}) {
  if (!part) return { pairs: [], summary: '' };
  const totalPeriods = getRulesPeriodCount(rules);
  const finalIdx = periodIndex !== undefined
    ? Math.max(0, Math.min(totalPeriods - 1, Number(periodIndex) || 0))
    : totalPeriods - 1;
  const rawMin = Number(rules?.minPeriodsPerPlayer ?? 2);
  const minReq = Math.max(0, Math.min(totalPeriods, Number.isFinite(rawMin) ? rawMin : 2));
  const { playedCounts: beforeCounts } = buildPlayedCountsBeforePart(allParts, finalIdx, totalPeriods);
  const onPitchTokens = (part.homeTokens || []).filter((t) => t.playerId);
  const onPitchIds = new Set(onPitchTokens.map((t) => t.playerId));

  // Total parts including current final period start
  const totalParts = (pid) => (beforeCounts[pid] || 0) + (onPitchIds.has(pid) ? 1 : 0);

  const benchCandidates = players
    .filter((p) => !onPitchIds.has(p.id) && isPlayerSelectable(p, rules))
    .map((p) => {
      const realSec = sumRecordedStintSec(allParts, p.id, totalPeriods, liveElapsedSec);
      return {
        player: p,
        played: beforeCounts[p.id] || 0,
        playedSec: realSec ?? (beforeCounts[p.id] || 0) * 900,
        need: Math.max(0, minReq - (beforeCounts[p.id] || 0)),
        gk: isNaturalGK(p),
      };
    })
    .sort((a, b) => b.need - a.need || a.played - b.played || a.playedSec - b.playedSec);

  if (!benchCandidates.length) return { pairs: [], summary: '' };

  const outCandidates = onPitchTokens
    .map((tok) => {
      const p = players.find((pl) => pl.id === tok.playerId);
      if (!p) return null;
      const realSec = sumRecordedStintSec(allParts, p.id, totalPeriods, liveElapsedSec);
      return {
        tok,
        player: p,
        played: totalParts(p.id),
        playedSec: realSec ?? totalParts(p.id) * 900,
        gk: isNaturalGK(p),
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.played - a.played || b.playedSec - a.playedSec);

  const pairs = [];
  const usedOutIds = new Set();
  const usedInIds = new Set();

  for (const cand of benchCandidates) {
    if (pairs.length >= maxSubs) break;
    // Match against an eligible on-pitch player who has strictly more played parts / load
    const viableOuts = outCandidates
      .filter((o) => {
        if (usedOutIds.has(o.tok.id)) return false;
        // Protect natural GK in P unless incoming player is also a natural GK
        if (o.tok.slot === 'P' && o.gk && !cand.gk) return false;
        // In 1-part matches, allow bench (0p) to replace starter (1p) so everyone gets minutes
        if (totalPeriods === 1) return o.played >= 1 && cand.played === 0;
        // In 2-part matches, allow bench with need (0p) to replace starter with >= 2p (or >= 1p if none has 2p)
        if (totalPeriods === 2) return cand.need > 0 ? o.played >= 2 : o.played >= cand.played + 1;
        // In 3-4 part matches, preserve existing strict balance threshold
        return cand.need > 0 ? o.played >= 2 : o.played >= cand.played + 2;
      })
      .sort((a, b) => {
        const ra = getPositionMatchRank(cand.player, a.tok.slot);
        const rb = getPositionMatchRank(cand.player, b.tok.slot);
        if (b.played !== a.played) return b.played - a.played;
        if (b.playedSec !== a.playedSec) return b.playedSec - a.playedSec;
        if (rb !== ra) return rb - ra;
        return getPlayerKeySkillScore(cand.player, b.tok.slot) - getPlayerKeySkillScore(cand.player, a.tok.slot);
      });

    const chosenOut = viableOuts[0];
    if (!chosenOut) continue;
    usedOutIds.add(chosenOut.tok.id);
    usedInIds.add(cand.player.id);
    const posRank = getPositionMatchRank(cand.player, chosenOut.tok.slot);
    const posTag = posRank === 2 ? 'pos.1ª' : posRank === 1 ? 'pos.2ª' : 'poliv.';
    pairs.push({
      tokenId: chosenOut.tok.id,
      slot: chosenOut.tok.slot,
      outPlayerId: chosenOut.player.id,
      outName: chosenOut.player.name,
      outParts: chosenOut.played,
      outSec: chosenOut.playedSec,
      inPlayerId: cand.player.id,
      inName: cand.player.name,
      inParts: cand.played,
      inSec: cand.playedSec,
      reason: `${posTag} · ${chosenOut.player.name} (${chosenOut.played}p) → ${cand.player.name} (${cand.played}p)`,
    });
  }

  return {
    pairs,
    summary: pairs.map((pr) => `${pr.outName} (${pr.outParts}p) → ${pr.inName} (${pr.inParts}p)`).join(' · '),
  };
}

// Backwards-compatible alias
export function suggestPeriod4BalanceSubs(opts) {
  return suggestFinalPeriodBalanceSubs(opts);
}

// ---- v2.18: Motor de emparejamientos (matchupScore), validador futuro y efecto dominó ----

function getSkillVal(player, key, fallback = 3) {
  if (player?.skills && player.skills[key] !== undefined) {
    return clampSkill(player.skills[key], fallback);
  }
  return fallback;
}

function resolveZoneFromY(y, explicitZone = '') {
  if (explicitZone === 'Izq.' || explicitZone === 'Der.' || explicitZone === 'Centro') {
    return explicitZone;
  }
  const ny = Number(y);
  if (!Number.isFinite(ny)) return 'Centro';
  if (ny < 0.36) return 'Izq.';
  if (ny > 0.64) return 'Der.';
  return 'Centro';
}

function zoneToPhrase(zone) {
  if (zone === 'Der.') return 'banda derecha';
  if (zone === 'Izq.') return 'banda izquierda';
  return 'eje central';
}

/**
 * Cruza los 7 titulares en campo (`skills` + posición) con los rivales visibles
 * y sus etiquetas de peligro (`Velocidad`, `Gol`, `1v1`, `ABP`, `Peligro`),
 * detectando desajustes reales y huecos estructurales del XI actual.
 * No consulta historiales de partidos previos.
 */
export function evaluateLineupMatchups({
  homeTokens = [],
  awayTokens = [],
  players = [],
  threats = [],
  rival = {},
  activeMoment = null,
} = {}) {
  const starters = (homeTokens || [])
    .map((tok) => ({
      token: tok,
      player: tok.playerId ? (players || []).find((p) => p.id === tok.playerId) : null,
    }))
    .filter((entry) => Boolean(entry.player));

  if (!starters.length) {
    return { matchupScore: 100, mismatches: [], xiGaps: [], topAlert: null };
  }

  const outfield = starters.filter((s) => s.token.slot !== 'P' && !isNaturalGK(s.player));
  const pool = outfield.length ? outfield : starters;
  const mismatches = [];
  const xiGaps = [];
  let penalty = 0;

  // 1) Emparejamientos directos frente a rivales marcados con etiquetas de peligro
  const threatList = Array.isArray(threats) && threats.length ? threats : (rival?.threats || []);
  for (const th of threatList) {
    const awayTok = (awayTokens || []).find((t) => t.id === th.pieceId) || null;
    const zone = resolveZoneFromY(awayTok?.y, th.zone);
    const tags = Array.isArray(th.tags) ? th.tags : [];
    const zoneText = zoneToPhrase(zone);

    // Buscar el marcador más cercano en campo (priorizando defensores del carril correspondiente)
    const preferredSlots = zone === 'Der.' ? ['DD', 'ED', 'C'] : zone === 'Izq.' ? ['DI', 'EI', 'C'] : ['C', 'DI', 'DD'];
    const rankedMarkers = pool
      .map((s) => {
        const dist = awayTok
          ? Math.hypot((s.token.x - awayTok.x), (s.token.y - awayTok.y))
          : (preferredSlots.includes(s.token.slot) ? 0.15 : 0.45);
        const slotBonus = preferredSlots[0] === s.token.slot ? -0.14 : preferredSlots.includes(s.token.slot) ? -0.06 : 0;
        return { ...s, effDist: dist + slotBonus };
      })
      .sort((a, b) => a.effDist - b.effDist);

    const marker = rankedMarkers[0];
    if (!marker) continue;

    const ritmo = getSkillVal(marker.player, 'ritmo', 3);
    const defensa = getSkillVal(marker.player, 'defensa', 3);
    const unoVsUno = getSkillVal(marker.player, 'unoVsUno', 3);
    const isForwardRival = Boolean(awayTok && (awayTok.slot === 'DC' || awayTok.x <= 0.45));

    if (tags.includes('Velocidad') && ritmo <= 2) {
      penalty += 22;
      const cue = zone === 'Centro'
        ? 'Protege espalda central: rival rápido en punta'
        : `Cierra ${zoneText}: rival rápido ${isForwardRival ? 'en punta' : 'en banda'}`;
      mismatches.push({
        id: `matchup_vel_${th.pieceId}_${zone}`,
        key: `matchup_vel_${zone}`,
        tag: 'Velocidad',
        zone,
        severity: 'high',
        shortCue: cue,
        detail: `${marker.player.name} (${marker.token.slot}, ritmo ${ritmo}/5) emparejado con rival rápido en ${zoneText}.`,
        rivalPieceId: th.pieceId,
        homeTokenId: marker.token.id,
        applyPayload: { phaseId: 'T-DF', overlayPress: true, overlayBlock: true },
      });
    } else if (tags.includes('1v1') && (defensa <= 2 || (defensa + unoVsUno) / 2 <= 2.5)) {
      penalty += 18;
      mismatches.push({
        id: `matchup_1v1_${th.pieceId}_${zone}`,
        key: `matchup_1v1_${zone}`,
        tag: '1v1',
        zone,
        severity: 'high',
        shortCue: `Ayuda en ${zoneText}: rival 1v1 peligroso`,
        detail: `${marker.player.name} (def ${defensa}/5) expuesto al 1v1 en ${zoneText}; acerca cobertura.`,
        rivalPieceId: th.pieceId,
        homeTokenId: marker.token.id,
        applyPayload: { phaseId: 'DEF', overlayBlock: true, overlayPress: true },
      });
    } else if (tags.includes('Gol') && defensa <= 2) {
      penalty += 18;
      mismatches.push({
        id: `matchup_gol_${th.pieceId}_${zone}`,
        key: `matchup_gol_${zone}`,
        tag: 'Gol',
        zone,
        severity: 'high',
        shortCue: `Fija marca en ${zoneText}: rival goleador`,
        detail: `${marker.player.name} (def ${defensa}/5) sufre frente al rematador rival en ${zoneText}.`,
        rivalPieceId: th.pieceId,
        homeTokenId: marker.token.id,
        applyPayload: { phaseId: 'DEF', overlayBlock: true },
      });
    } else if (tags.includes('ABP')) {
      const avgDef = pool.reduce((acc, s) => acc + getSkillVal(s.player, 'defensa', 3), 0) / pool.length;
      if (avgDef < 3) {
        penalty += 14;
        mismatches.push({
          id: `matchup_abp_${th.pieceId}`,
          key: 'matchup_abp_rival',
          tag: 'ABP',
          zone,
          severity: 'soft',
          shortCue: 'Refuerza marcas ABP: rival fuerte arriba',
          detail: `Defensa media del 7 actual (${avgDef.toFixed(1)}/5) justa ante balón parado rival.`,
          rivalPieceId: th.pieceId,
          homeTokenId: marker.token.id,
          applyPayload: { phaseId: 'DEF', overlayBlock: true },
        });
      }
    } else if (tags.includes('Peligro') && defensa <= 2) {
      penalty += 14;
      mismatches.push({
        id: `matchup_pel_${th.pieceId}_${zone}`,
        key: `matchup_pel_${zone}`,
        tag: 'Peligro',
        zone,
        severity: 'soft',
        shortCue: `Dobla vigilancia en ${zoneText}: rival peligroso`,
        detail: `${marker.player.name} (def ${defensa}/5) necesita ayuda cercana en ${zoneText}.`,
        rivalPieceId: th.pieceId,
        homeTokenId: marker.token.id,
        applyPayload: { phaseId: 'T-DF', overlayBlock: true },
      });
    }
  }

  // 2) Huecos estructurales reales del 7 actual (skills del bloque en campo)
  const buildUpPool = pool.filter((s) => ['C', 'DI', 'DD'].includes(s.token.slot));
  const passGroup = buildUpPool.length ? buildUpPool : pool;
  const maxPass = Math.max(...pool.map((s) => getSkillVal(s.player, 'pase', 3)));
  const avgBackPass = passGroup.reduce((acc, s) => acc + getSkillVal(s.player, 'pase', 3), 0) / passGroup.length;
  const rivalHighPress = rival?.style?.block === 'high';
  if (maxPass <= 2 || ((rivalHighPress || activeMoment === 'SAL') && avgBackPass < 2.6)) {
    penalty += 16;
    xiGaps.push({
      id: 'gap_pass_buildup',
      key: 'gap_pass_buildup',
      gapType: 'pase',
      severity: rivalHighPress ? 'high' : 'soft',
      shortCue: 'Falta pase atrás: refuerza salida limpia',
      detail: `Pase medio atrás ${avgBackPass.toFixed(1)}/5${rivalHighPress ? ' ante presión alta rival' : ''}.`,
      applyPayload: { phaseId: 'SAL', overlayLanes: true },
    });
  }

  const maxAbp = Math.max(...pool.map((s) => getSkillVal(s.player, 'balonParado', 3)));
  if (maxAbp <= 2 || (activeMoment === 'ABP' && maxAbp <= 3)) {
    penalty += 14;
    xiGaps.push({
      id: 'gap_abp_taker',
      key: 'gap_abp_taker',
      gapType: 'balonParado',
      severity: activeMoment === 'ABP' ? 'high' : 'soft',
      shortCue: 'Sin especialista ABP: mete lanzador fijo',
      detail: `Mejor balón parado en campo es ${maxAbp}/5; considera un lanzador especialista.`,
      applyPayload: { phaseId: 'ABP' },
    });
  }

  const maxGol = Math.max(...pool.map((s) => getSkillVal(s.player, 'gol', 3)));
  if (maxGol <= 2) {
    penalty += 12;
    xiGaps.push({
      id: 'gap_finisher',
      key: 'gap_finisher',
      gapType: 'gol',
      severity: 'soft',
      shortCue: 'Poco gol arriba: mete rematador',
      detail: `Máxima finalización del 7 actual es ${maxGol}/5.`,
      applyPayload: { phaseId: 'ATA' },
    });
  }

  const allAlerts = [...mismatches, ...xiGaps].sort((a, b) => {
    const sr = { high: 2, soft: 1 };
    return (sr[b.severity] || 0) - (sr[a.severity] || 0);
  });

  return {
    matchupScore: Math.max(0, Math.min(100, Math.round(100 - penalty))),
    mismatches,
    xiGaps,
    topAlert: allAlerts[0] || null,
  };
}

/**
 * Valida el impacto futuro en normativa de un relevo/cambio propuesto:
 * comprueba si `outPlayerId` o algún jugador seleccionable del banquillo queda
 * sin ventanas restantes para alcanzar `minPeriodsPerPlayer`.
 */
export function validateSubFutureImpact({
  parts = {},
  players = [],
  rules = { minPeriodsPerPlayer: 2 },
  currentPeriod = 1,
  outPlayerId = null,
  inPlayerId = null,
  isLive = false,
} = {}) {
  const totalPeriods = getRulesPeriodCount(rules);
  const strictNormative = rules?.strictNormative !== false;
  const rawMin = Number(rules?.minPeriodsPerPlayer ?? 2);
  const minReq = Math.max(0, Math.min(totalPeriods, Number.isFinite(rawMin) ? rawMin : 2));
  const safePeriod = Math.max(1, Math.min(totalPeriods, Number(currentPeriod) || 1));
  const remainingAfterCurrent = Math.max(0, totalPeriods - safePeriod);

  if (!strictNormative || minReq <= 0) {
    return { ok: true, riskLevel: 'none', atRiskPlayers: [], minReq, remainingAfterCurrent, reason: '' };
  }

  const partList = ['part1', 'part2', 'part3', 'part4'].slice(0, totalPeriods);
  const playedThroughCurrent = {};
  (players || []).forEach((p) => { playedThroughCurrent[p.id] = 0; });

  for (let i = 0; i < safePeriod; i += 1) {
    const pid = partList[i];
    const part = parts?.[pid];
    if (!part) continue;
    const seen = new Set((part.homeTokens || []).map((t) => t.playerId).filter(Boolean));
    (part.stints || []).forEach((st) => {
      if (st?.playerId) seen.add(st.playerId);
    });
    if (i + 1 === safePeriod) {
      if (!isLive && outPlayerId) seen.delete(outPlayerId);
      if (inPlayerId) seen.add(inPlayerId);
    }
    seen.forEach((id) => {
      playedThroughCurrent[id] = (playedThroughCurrent[id] || 0) + 1;
    });
  }

  const atRiskPlayers = [];
  (players || []).forEach((p) => {
    if (!isPlayerSelectable(p, rules)) return;
    const played = playedThroughCurrent[p.id] || 0;
    const maxReachable = played + remainingAfterCurrent;
    if (maxReachable < minReq) {
      atRiskPlayers.push({
        player: p,
        played,
        maxReachable,
        minReq,
        isOutPlayer: p.id === outPlayerId,
      });
    }
  });

  if (!atRiskPlayers.length) {
    return { ok: true, riskLevel: 'none', atRiskPlayers: [], minReq, remainingAfterCurrent, reason: '' };
  }

  const outBlocked = atRiskPlayers.some((r) => r.isOutPlayer);
  const names = atRiskPlayers.slice(0, 2).map((r) => r.player.name).join(' y ');
  const extra = atRiskPlayers.length > 2 ? ` (+${atRiskPlayers.length - 2})` : '';
  const reason = `Riesgo mínimo ${minReq}p: ${names}${extra} sin margen en ${remainingAfterCurrent === 0 ? 'esta parte final' : `${remainingAfterCurrent} parte(s) restante(s)`}.`;

  return {
    ok: false,
    riskLevel: outBlocked || remainingAfterCurrent === 0 ? 'block' : 'warn',
    atRiskPlayers,
    minReq,
    remainingAfterCurrent,
    reason,
  };
}

/**
 * Evalúa el efecto dominó ante `blue_card`, `injured` o `red_card`:
 * quién cubre el hueco (con validación de impacto futuro), quién asume ABP
 * y quién asume salida de balón si el afectado era especialista.
 */
export function evaluateSanctionDomino({
  part,
  parts = {},
  players = [],
  matrix = {},
  rules = { minPeriodsPerPlayer: 2 },
  currentPeriod = 1,
  lockedPlayerId,
  slot,
  weights = DEFAULT_LINEUP_WEIGHTS,
} = {}) {
  const totalPeriods = getRulesPeriodCount(rules);
  const locked = (players || []).find((p) => p.id === lockedPlayerId) || null;
  const onPitchIds = new Set((part?.homeTokens || []).map((t) => t.playerId).filter(Boolean));
  const benchIds = (players || []).filter((p) => !onPitchIds.has(p.id)).map((p) => p.id);
  const history = buildPlayedCountsBeforePart(parts, Math.max(0, currentPeriod - 1), totalPeriods);

  const baseSug = suggestBlueCardReplacement({
    lockedPlayerId,
    slot,
    benchIds,
    players,
    matrix,
    history,
    rules,
    weights,
  });

  // Elegir candidato que minimice riesgo normativo futuro (si el 1º deja riesgo y el 2º no)
  let chosen = baseSug.suggestedPlayer;
  let chosenImpact = chosen
    ? validateSubFutureImpact({
        parts,
        players,
        rules,
        currentPeriod,
        outPlayerId: lockedPlayerId,
        inPlayerId: chosen.id,
        isLive: true,
      })
    : { ok: true, riskLevel: 'none', atRiskPlayers: [], reason: '' };

  if (!chosenImpact.ok && baseSug.rankedCandidates?.length > 1) {
    for (const cand of baseSug.rankedCandidates.slice(1)) {
      const altImpact = validateSubFutureImpact({
        parts,
        players,
        rules,
        currentPeriod,
        outPlayerId: lockedPlayerId,
        inPlayerId: cand.player.id,
        isLive: true,
      });
      if (altImpact.ok || altImpact.atRiskPlayers.length < chosenImpact.atRiskPlayers.length) {
        chosen = cand.player;
        chosenImpact = altImpact;
        break;
      }
    }
  }

  // Nuevo bloque de 7 tras el relevo para reasignar responsabilidades (ABP y salida)
  const resultingIds = [...onPitchIds].filter((id) => id !== lockedPlayerId);
  if (chosen) resultingIds.push(chosen.id);
  const resultingOutfield = resultingIds
    .map((id) => (players || []).find((p) => p.id === id))
    .filter((p) => p && !isNaturalGK(p));

  const wasAbpSpecialist = locked && getSkillVal(locked, 'balonParado', 3) >= 4;
  const wasBuildupAxis = locked && (['P', 'C', 'DI', 'DD'].includes(slot) || getSkillVal(locked, 'pase', 3) >= 4);

  const nextAbpOwner = wasAbpSpecialist && resultingOutfield.length
    ? [...resultingOutfield].sort((a, b) => getSkillVal(b, 'balonParado', 3) - getSkillVal(a, 'balonParado', 3))[0]
    : null;
  const nextBuildupOwner = wasBuildupAxis && resultingOutfield.length
    ? [...resultingOutfield].sort((a, b) => getSkillVal(b, 'pase', 3) - getSkillVal(a, 'pase', 3))[0]
    : null;

  const dominoNotes = [];
  if (chosen) dominoNotes.push(`Cubre ${slot}: ${chosen.name}`);
  if (nextAbpOwner) dominoNotes.push(`ABP → ${nextAbpOwner.name}`);
  if (nextBuildupOwner && nextBuildupOwner.id !== nextAbpOwner?.id) dominoNotes.push(`Salida → ${nextBuildupOwner.name}`);
  if (!chosenImpact.ok && chosenImpact.reason) dominoNotes.push(chosenImpact.reason);

  return {
    suggestedPlayer: chosen,
    rankedCandidates: baseSug.rankedCandidates,
    reason: dominoNotes.length ? `${baseSug.reason} · ${dominoNotes.join(' · ')}` : baseSug.reason,
    futureImpact: chosenImpact,
    nextAbpOwner,
    nextBuildupOwner,
    dominoSummary: dominoNotes.join(' · '),
    isGKImpact: slot === 'P' || Boolean(locked && isNaturalGK(locked)),
  };
}

