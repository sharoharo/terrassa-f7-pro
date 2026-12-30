/**
 * Slice puro de plantilla persistente (`players`), alias de voz, habilidades 1–5,
 * estadísticas del partido actual y cambios por nombre / alias / dorsal.
 */

import { F7_POSITIONS, buildMatrixFromPlayers, normalizePlayer } from '../../data/defaults.js';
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
  const nextSec = [];
  if (Array.isArray(rawSec)) {
    rawSec.forEach((s) => {
      if (F7_POSITIONS.includes(s) && s !== nextPrimary && !nextSec.includes(s)) {
        nextSec.push(s);
      }
    });
  }
  const nextSkills = patch.skills !== undefined
    ? { ...(cur.skills || {}), ...(patch.skills || {}) }
    : { ...(cur.skills || {}) };
  const nextDorsal = patch.dorsal ?? patch.jersey ?? patch.number ?? cur.dorsal;
  const isManualProfileEdit =
    patch.name !== undefined ||
    patch.fullName !== undefined ||
    patch.dorsal !== undefined ||
    patch.jersey !== undefined ||
    patch.number !== undefined ||
    patch.primaryPos !== undefined ||
    patch.primarySlot !== undefined ||
    patch.secondaryPos !== undefined ||
    patch.skills !== undefined ||
    patch.aliases !== undefined;
  const candidate = {
    ...cur,
    ...patch,
    fullName: patch.fullName !== undefined ? patch.fullName : cur.fullName,
    dorsal: nextDorsal,
    number: nextDorsal,
    primaryPos: nextPrimary,
    primarySlot: nextPrimary,
    secondaryPos: nextSec,
    skills: nextSkills,
    traits: patch.skills !== undefined ? undefined : cur.traits,
    aliases: patch.aliases !== undefined ? [...patch.aliases] : [...(cur.aliases || [])],
    userEdited: patch.userEdited !== undefined ? Boolean(patch.userEdited) : (Boolean(cur.userEdited) || isManualProfileEdit),
  };
  if (cur.jersey !== undefined || patch.jersey !== undefined) {
    candidate.jersey = Number(patch.jersey ?? nextDorsal) || Number(nextDorsal) || 1;
  }
  const merged = normalizePlayer(candidate, match.team_id);
  match.players[idx] = merged;

  const posChanged = patch.primaryPos !== undefined || patch.primarySlot !== undefined || patch.secondaryPos !== undefined;
  if (posChanged && match.matrix?.[playerId]) {
    const nextExisting = { ...(match.matrix || {}) };
    delete nextExisting[playerId];
    match.matrix = buildMatrixFromPlayers(match.players, nextExisting);
  } else {
    match.matrix = buildMatrixFromPlayers(match.players, match.matrix);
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
      userEdited: true,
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

export function ensurePartStintsInitialized(part, startSec = 0) {
  if (!part) return [];
  if (!Array.isArray(part.stints)) part.stints = [];
  if (part.stints.length > 0) return part.stints;
  const safeStart = Math.max(0, Math.round(Number(startSec) || 0));
  (part.homeTokens || []).forEach((t) => {
    if (!t.playerId) return;
    part.stints.push({
      playerId: t.playerId,
      slot: t.slot || '',
      inSec: safeStart,
      outSec: null,
    });
  });
  return part.stints;
}

export function closeOpenPartStints(part, atSec = 0) {
  if (!part || !Array.isArray(part.stints) || !part.stints.length) return;
  const safeAt = Math.max(0, Math.round(Number(atSec) || 0));
  part.stints.forEach((st) => {
    if (st.outSec === null || st.outSec === undefined) {
      st.outSec = Math.max(Number(st.inSec) || 0, safeAt);
    }
  });
}

export function reconcilePartStintsWithTokens(part, atSec = 0) {
  if (!part) return;
  const safeAt = Math.max(0, Math.round(Number(atSec) || 0));
  const hasStints = Array.isArray(part.stints) && part.stints.length > 0;
  if (!hasStints && safeAt <= 0) return;

  if (!hasStints) {
    part.stints = [];
  }

  const onPitchMap = new Map();
  (part.homeTokens || []).forEach((t) => {
    if (t.playerId) onPitchMap.set(t.playerId, t.slot || '');
  });

  // Close open stints for players no longer on pitch
  part.stints.forEach((st) => {
    if ((st.outSec === null || st.outSec === undefined) && !onPitchMap.has(st.playerId)) {
      st.outSec = Math.max(Number(st.inSec) || 0, safeAt);
    }
  });

  // Open stints for players currently on pitch without an open stint
  const openIds = new Set(
    part.stints
      .filter((st) => st.outSec === null || st.outSec === undefined)
      .map((st) => st.playerId)
  );
  onPitchMap.forEach((slot, pid) => {
    if (!openIds.has(pid)) {
      part.stints.push({
        playerId: pid,
        slot,
        inSec: safeAt,
        outSec: null,
      });
    }
  });
}

export function getPlayerPlayedSecInPart(part, playerId, { isCurrent = false, isPast = false, liveElapsedSec = 0, partDurationSec = 900 } = {}) {
  if (!part || !playerId) return { playedSec: 0, participated: false, hasRealTime: false };
  const durSec = Math.max(10, Number(partDurationSec) || 900);
  const stints = Array.isArray(part.stints) ? part.stints : [];

  if (stints.length > 0) {
    const mine = stints.filter((s) => s.playerId === playerId);
    if (mine.length > 0) {
      let total = 0;
      mine.forEach((st) => {
        const start = Math.max(0, Number(st.inSec) || 0);
        if (st.outSec !== null && st.outSec !== undefined) {
          total += Math.max(0, Number(st.outSec) - start);
        } else if (isCurrent) {
          total += Math.max(0, Math.max(0, Number(liveElapsedSec) || 0) - start);
        } else if (isPast) {
          total += Math.max(0, durSec - start);
        }
      });
      return { playedSec: Math.round(total), participated: true, hasRealTime: true };
    }
    const onPitch = (part.homeTokens || []).some((t) => t.playerId === playerId);
    return { playedSec: 0, participated: onPitch, hasRealTime: true };
  }

  // Fallback for pre-planned / legacy parts without recorded stints
  const onPitch = (part.homeTokens || []).some((t) => t.playerId === playerId);
  if (!onPitch) return { playedSec: 0, participated: false, hasRealTime: false };
  if (isPast) return { playedSec: Math.round(durSec), participated: true, hasRealTime: false };
  if (isCurrent) {
    return {
      playedSec: Math.round(Math.min(durSec, Math.max(0, Number(liveElapsedSec) || 0))),
      participated: true,
      hasRealTime: false,
    };
  }
  return { playedSec: 0, participated: true, hasRealTime: false };
}

export function getPlayerMatchStats(match, liveElapsedSec, playerId, partIds = ['part1', 'part2', 'part3', 'part4']) {
  const parts = [];
  const partDurSec = Math.max(10, Number(match.periodDurationSec) || (Number(match.partDurationMin) || 15) * 60);
  const currentPeriod = match.clock?.period || 1;
  const isFinished = match.status === 'FIN';
  let goals = 0;
  let totalPlayedSec = 0;
  let hasRealTime = false;

  partIds.forEach((pid, idx) => {
    const part = match.parts?.[pid];
    if (!part) return;
    const pNum = idx + 1;
    const isPast = isFinished || pNum < currentPeriod;
    const isCurrent = !isFinished && pNum === currentPeriod;
    const res = getPlayerPlayedSecInPart(part, playerId, {
      isCurrent,
      isPast,
      liveElapsedSec,
      partDurationSec: partDurSec,
    });
    if (res.participated) parts.push(pNum);
    totalPlayedSec += res.playedSec;
    if (res.hasRealTime) hasRealTime = true;

    (part.goals || []).forEach((g) => {
      if (g.playerId === playerId) goals += 1;
    });
  });

  const rawMin = Number(match.competitionRules?.minPeriodsPerPlayer ?? 2);
  const minReq = Math.max(0, Math.min(partIds.length, Number.isFinite(rawMin) ? rawMin : 2));
  const realMinutes = Math.round((totalPlayedSec / 60) * 10) / 10;

  return {
    partsPlayed: parts,
    partsCount: parts.length,
    goals,
    playedSec: Math.round(totalPlayedSec),
    realMinutes,
    estMinutes: realMinutes,
    hasRealTime,
    meetsMin: parts.length >= minReq,
    minReq,
  };
}
