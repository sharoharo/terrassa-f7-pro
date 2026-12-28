/**
 * Slice puro de plantilla persistente (`players`), alias de voz, habilidades 1–5,
 * estadísticas del partido actual y cambios por nombre / alias / dorsal.
 */

import { buildMatrixFromPlayers, normalizePlayer } from '../../data/defaults.js';
import { uuidv4 } from '../../utils/ids.js';

function cleanStr(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function findHomePlayerByDorsal(match, num) {
  const n = Number(num);
  if (!Number.isFinite(n)) return null;
  return (match.players || []).find((p) => Number(p.dorsal ?? p.number) === n) || null;
}

export function findPlayerByNameOrDorsal(match, query) {
  const q = cleanStr(query).replace(/^(?:el|la)\s+/, '');
  if (!q) return null;
  if (/^\d+$/.test(q)) return findHomePlayerByDorsal(match, Number(q));

  const players = match.players || [];
  // 1) Exact name or alias match
  const exact = players.find((p) => {
    if (cleanStr(p.name) === q) return true;
    return Array.isArray(p.aliases) && p.aliases.some((a) => cleanStr(a) === q);
  });
  if (exact) return exact;

  // 2) Prefix or substring on name / aliases
  return (
    players.find((p) => {
      const n = cleanStr(p.name);
      if (n.startsWith(q) || n.includes(q)) return true;
      return Array.isArray(p.aliases) && p.aliases.some((a) => {
        const ca = cleanStr(a);
        return ca.startsWith(q) || ca.includes(q);
      });
    }) || null
  );
}

export function updatePlayerInMatch(match, playerId, patch) {
  const idx = (match.players || []).findIndex((pl) => pl.id === playerId);
  if (idx < 0) return false;
  const cur = match.players[idx];
  const nextPrimary = patch.primaryPos ?? patch.primarySlot ?? cur.primaryPos ?? cur.primarySlot;
  const rawSec = patch.secondaryPos !== undefined ? patch.secondaryPos : (cur.secondaryPos || []);
  const nextSec = Array.isArray(rawSec) ? rawSec.filter((s) => s !== nextPrimary) : [];
  const merged = normalizePlayer(
    {
      ...cur,
      ...patch,
      dorsal: patch.dorsal ?? patch.number ?? cur.dorsal,
      primaryPos: nextPrimary,
      primarySlot: nextPrimary,
      secondaryPos: nextSec,
      aliases: patch.aliases !== undefined ? patch.aliases : cur.aliases,
    },
    match.team_id
  );
  match.players[idx] = merged;
  match.matrix = buildMatrixFromPlayers(match.players, match.matrix);
  if (patch.primaryPos !== undefined || patch.primarySlot !== undefined) {
    if (!match.matrix[playerId]) match.matrix[playerId] = {};
    match.matrix[playerId][merged.primaryPos] = Math.max(9, Number(match.matrix[playerId][merged.primaryPos]) || 9);
  }
  return true;
}

export function addPlayerToMatch(match, { name, number, dorsal, primarySlot, primaryPos, aliases }) {
  const clean = String(name || '').trim();
  if (!clean) return null;
  const pos = primaryPos || primarySlot || 'C';
  const num = Number(dorsal ?? number) || (match.players?.length || 0) + 1;
  const player = normalizePlayer(
    {
      id: uuidv4(),
      name: clean,
      aliases: aliases || [],
      dorsal: num,
      primaryPos: pos,
      secondaryPos: [],
      available: true,
      status: 'available',
      skills: { ritmo: 3, gol: 3, defensa: 3, pase: 3, unoVsUno: 3, balonParado: 3 },
    },
    match.team_id
  );
  match.players.push(player);
  match.matrix = buildMatrixFromPlayers(match.players, match.matrix);
  return player;
}

export function deletePlayerFromMatch(match, playerId) {
  match.players = (match.players || []).filter((p) => p.id !== playerId);
  delete match.matrix[playerId];
  [match.tacticBoard, ...Object.values(match.parts || {})].forEach((b) => {
    (b.homeTokens || []).forEach((t) => {
      if (t.playerId === playerId) t.playerId = null;
    });
  });
}

export function getPlayerMatchStats(match, liveElapsedSec, playerId, partIds = ['part1', 'part2', 'part3', 'part4']) {
  const parts = [];
  const partDur = Number(match.periodDurationSec ? match.periodDurationSec / 60 : match.partDurationMin) || 15;
  let goals = 0;
  partIds.forEach((pid, idx) => {
    const part = match.parts?.[pid];
    if (!part) return;
    if ((part.homeTokens || []).some((t) => t.playerId === playerId)) parts.push(idx + 1);
    (part.goals || []).forEach((g) => {
      if (g.playerId === playerId) goals += 1;
    });
  });
  const minReq = Number(match.competitionRules?.minPeriodsPerPlayer ?? 2);
  const liveMin = Math.floor((liveElapsedSec || 0) / 60);
  const currentPeriod = match.clock?.period || 1;
  const estMinutes = parts.reduce((acc, pNum) => {
    if (pNum < currentPeriod) return acc + partDur;
    if (pNum === currentPeriod) return acc + Math.min(partDur, liveMin);
    return acc;
  }, 0);
  return {
    partsPlayed: parts,
    partsCount: parts.length,
    goals,
    estMinutes: Math.round(estMinutes * 10) / 10,
    meetsMin: parts.length >= minReq,
    minReq,
  };
}
