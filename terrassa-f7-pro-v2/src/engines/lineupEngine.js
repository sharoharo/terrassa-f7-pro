/**
 * Motor puro de alineaciones (sin cajas negras).
 * Cruza:
 *   - aptitudes por posición (matrix[playerId][slot])
 *   - rasgos/actitudes del jugador (traits)
 *   - equidad de partes/minutos jugados (history)
 *   - normativa de competición (competitionRules)
 *
 * Devuelve { starters, bench, warnings, rationale }.
 */

import { FORMATIONS, DEFAULT_LINEUP_WEIGHTS } from '../data/defaults.js';

const SLOT_TRAIT_PROFILES = {
  P:  { salida: 0.4, juego_aereo: 0.35, vision: 0.25 },
  C:  { intensidad_def: 0.35, salida: 0.3, juego_aereo: 0.2, vision: 0.15 },
  DI: { intensidad_def: 0.35, velocidad: 0.25, salida: 0.25, balon_parado: 0.15 },
  DD: { intensidad_def: 0.35, velocidad: 0.25, salida: 0.25, juego_aereo: 0.15 },
  EI: { velocidad: 0.35, finalizacion: 0.25, balon_parado: 0.2, vision: 0.2 },
  ED: { velocidad: 0.35, finalizacion: 0.3, salida: 0.15, vision: 0.2 },
  DC: { finalizacion: 0.4, juego_aereo: 0.25, intensidad_def: 0.15, velocidad: 0.2 },
};

function computeTraitScore(player, slot) {
  const weights = SLOT_TRAIT_PROFILES[slot] || SLOT_TRAIT_PROFILES.C;
  let total = 0;
  let wSum = 0;
  Object.entries(weights).forEach(([trait, w]) => {
    total += (Number(player.traits?.[trait]) || 5) * w;
    wSum += w;
  });
  return wSum > 0 ? total / wSum : 5;
}

export function scorePlayerForSlot({ player, matrix, slot, playedCount = 0, benchedLast = false, weights = DEFAULT_LINEUP_WEIGHTS }) {
  const apt = Number(matrix?.[player.id]?.[slot]) || 4; // 1..10
  const trait = computeTraitScore(player, slot);         // 1..10
  const fairness = Math.max(1, 10 - playedCount * 2.3) + (benchedLast ? 3.2 : 0);

  const total =
    apt * (weights.aptitude ?? 0.45) +
    fairness * (weights.fairness ?? 0.35) +
    trait * (weights.traits ?? 0.20);

  return {
    total: Math.round(total * 100) / 100,
    apt,
    trait: Math.round(trait * 10) / 10,
    fairness: Math.round(fairness * 10) / 10,
  };
}

export function isPlayerSelectable(player, rules) {
  if (!player) return false;
  if (player.status === 'injured' || player.status === 'red_card') return false;
  if (player.status === 'blue_card' && rules?.blueCard?.locksRestOfMatch !== false) return false;
  return true;
}

/**
 * Genera una alineación óptima y explicable para un tramo dado.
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
  const eligible = (players || []).filter((p) => isPlayerSelectable(p, rules));
  const warnings = [];
  const rationale = [];

  if (eligible.length < slots.length) {
    warnings.push(`Solo hay ${eligible.length} jugadores disponibles para ${slots.length} puestos.`);
  }

  const playedCounts = history.playedCounts || {};
  const lastBenchedSet = new Set(history.lastBenchedIds || []);

  // Must-play urgency: players falling behind minPeriodsPerPlayer in remaining periods
  const remainingPeriods = Math.max(1, (rules?.periodsCount || 4) - periodIndex);
  const minReq = Number(rules?.minPeriodsPerPlayer || 0);

  const chosenIds = new Set();
  const starters = {};

  // Order slots: GK first, then spine, then flanks
  const orderedSlots = [...slots].sort((a, b) => {
    const prio = { P: 0, C: 1, DC: 2, DI: 3, DD: 4, EI: 5, ED: 6 };
    return (prio[a] ?? 9) - (prio[b] ?? 9);
  });

  orderedSlots.forEach((slot) => {
    const candidates = eligible
      .filter((p) => !chosenIds.has(p.id))
      .map((p) => {
        const played = Number(playedCounts[p.id] || 0);
        const need = Math.max(0, minReq - played);
        const urgencyBoost = need >= remainingPeriods ? 6.0 : need > 0 ? 1.8 : 0;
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
          score: { ...score, total: score.total + urgencyBoost, urgencyBoost },
        };
      })
      .sort((a, b) => b.score.total - a.score.total);

    if (candidates.length > 0) {
      const pick = candidates[0];
      chosenIds.add(pick.player.id);
      starters[slot] = pick.player.id;
      const reasonParts = [`apt ${pick.score.apt}`];
      if (pick.score.urgencyBoost >= 6) reasonParts.push('mín. partes');
      else if (lastBenchedSet.has(pick.player.id)) reasonParts.push('descanso previo');
      rationale.push(`${slot}: ${pick.player.name} (${reasonParts.join(', ')})`);
    } else {
      starters[slot] = null;
    }
  });

  const bench = (players || [])
    .filter((p) => !chosenIds.has(p.id))
    .map((p) => p.id);

  // Check if any player left on bench cannot reach minPeriodsPerPlayer
  if (minReq > 0) {
    const periodsAfterThis = Math.max(0, (rules?.periodsCount || 4) - (periodIndex + 1));
    bench.forEach((pid) => {
      const p = players.find((pl) => pl.id === pid);
      if (!p || !isPlayerSelectable(p, rules)) return;
      const played = Number(playedCounts[pid] || 0);
      if (played + periodsAfterThis < minReq) {
        warnings.push(`${p.name} quedaría por debajo del mínimo (${minReq} partes).`);
      }
    });
  }

  return { starters, bench, warnings, rationale };
}

/**
 * Sugiere en 1 toque el mejor suplente ante Tarjeta Azul o Lesión.
 */
export function suggestBlueCardReplacement({ lockedPlayerId, slot, benchIds, players, matrix, history = {}, weights = DEFAULT_LINEUP_WEIGHTS }) {
  const candidates = (benchIds || [])
    .map((id) => players.find((p) => p.id === id))
    .filter((p) => p && p.id !== lockedPlayerId && p.status === 'available')
    .map((p) => {
      const score = scorePlayerForSlot({
        player: p,
        matrix,
        slot: slot || p.primarySlot || 'C',
        playedCount: Number(history.playedCounts?.[p.id] || 0),
        benchedLast: false,
        weights,
      });
      return { player: p, score };
    })
    .sort((a, b) => b.score.total - a.score.total);

  const best = candidates[0] || null;
  return {
    suggestedPlayer: best?.player || null,
    rankedCandidates: candidates,
    reason: best
      ? `Mejor aptitud para ${slot} (apt ${best.score.apt}/10 · rasgo ${best.score.trait})`
      : 'No hay suplentes disponibles en el banquillo.',
  };
}

/**
 * Evalúa avisos de normativa en todas las partes (sin bloquear al cuerpo técnico).
 */
export function evaluateMatchWarnings({ parts, players, rules }) {
  const warnings = [];
  const minReq = Number(rules?.minPeriodsPerPlayer || 0);
  const partList = ['part1', 'part2', 'part3', 'part4'];

  const counts = {};
  players.forEach((p) => { counts[p.id] = 0; });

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
        } else if (p.status === 'blue_card' && rules?.blueCard?.locksRestOfMatch && idx > 0) {
          if (part.blueCardOriginPart !== pid) {
            warnings.push(`P${idx + 1}: ${p.name} tiene tarjeta azul y está bloqueado.`);
          }
        }
        seen.add(p.id);
      }
    });
    seen.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
  });

  if (minReq > 0) {
    players.forEach((p) => {
      if (p.status === 'injured' || p.status === 'red_card') return;
      if (p.status === 'blue_card' && rules?.blueCard?.locksRestOfMatch) return;
      if ((counts[p.id] || 0) < minReq) {
        warnings.push(`${p.name}: ${counts[p.id] || 0}/${minReq} partes planificadas (bajo mínimo).`);
      }
    });
  }

  return [...new Set(warnings)];
}

export function buildPlayedCountsBeforePart(parts, beforeIndex) {
  const partList = ['part1', 'part2', 'part3', 'part4'];
  const counts = {};
  let lastBenchedIds = [];
  for (let i = 0; i < beforeIndex; i++) {
    const part = parts?.[partList[i]];
    if (!part) continue;
    const starters = new Set((part.homeTokens || []).map((t) => t.playerId).filter(Boolean));
    starters.forEach((id) => {
      counts[id] = (counts[id] || 0) + 1;
    });
    if (i === beforeIndex - 1) {
      lastBenchedIds = part.lastBenchSnapshot || [];
    }
  }
  return { playedCounts: counts, lastBenchedIds };
}
