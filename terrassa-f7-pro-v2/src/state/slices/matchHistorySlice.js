/**
 * Slice puro de histórico de partidos (actas compactas separando oficiales vs TEST).
 * No contamina el arranque limpio; se consulta bajo demanda en Ajustes → Histórico.
 */

import { computeTacticalMetrics } from '../../services/tacticalMetrics.js';
import { uuidv4 } from '../../utils/ids.js';

export function buildMatchArchiveReport(match, telemetry = [], partIds = ['part1', 'part2', 'part3', 'part4']) {
  const metrics = computeTacticalMetrics(telemetry, match);
  const periodScores = partIds.map((pid, idx) => {
    const p = match.parts?.[pid];
    const h = (p?.goals || []).filter((g) => g.team === 'home').length;
    const a = (p?.goals || []).filter((g) => g.team === 'away').length;
    return { period: idx + 1, home: h, away: a };
  });

  const goalsHome = periodScores.reduce((s, r) => s + r.home, 0);
  const goalsAway = periodScores.reduce((s, r) => s + r.away, 0);

  return {
    id: `arc_${uuidv4().slice(0, 8)}`,
    team_id: match.team_id,
    matchId: match.id,
    date: match.date || new Date().toISOString().slice(0, 10),
    archivedAt: new Date().toISOString(),
    homeName: match.homeName || 'TERRASSA',
    rivalName: match.rival?.name || 'RIVAL',
    isTestMatch: Boolean(match.testMode || match.clock?.testMode),
    periodCount: partIds.length,
    formatPresetId: match.formatPresetId || match.competitionRules?.id || 'liga_f7',
    periodDurationSec: Number(match.periodDurationSec) || 900,
    score: { team: goalsHome, rival: goalsAway },
    periodScores,
    events: (match.score?.events || []).map((e) => ({
      team: e.team,
      playerName: e.playerName,
      minute: e.minute,
      partId: e.partId,
    })),
    metrics: {
      IIT: metrics.IIT,
      TRR: metrics.TRR,
      TAR: metrics.TAR,
      TTD: metrics.TTD,
      noiseRate: metrics.noiseRate,
      NCR: metrics.NCR,
      VSR: metrics.VSR,
    },
  };
}

export function filterMatchHistory(records = [], { includeTests = false } = {}) {
  const list = Array.isArray(records) ? records : [];
  const filtered = includeTests ? list : list.filter((r) => !r.isTestMatch);
  return filtered.sort((a, b) => String(b.archivedAt).localeCompare(String(a.archivedAt)));
}
