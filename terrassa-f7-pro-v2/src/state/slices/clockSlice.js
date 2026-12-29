/**
 * Slice puro de cronómetro, duración configurable por parte, pre-aviso (≤15 s),
 * `autoPauseOnPeriodEnd` y aviso único de fin de parte (`periodEndAnnounced`).
 */

export function formatDurationShort(totalSec) {
  const s = Math.max(0, Math.round(Number(totalSec) || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem === 0 ? `${m}m` : `${m}:${String(rem).padStart(2, '0')}`;
}

export function getLiveElapsedSec(match) {
  const c = match?.clock || { elapsedSec: 0, running: false, lastTickAt: null };
  return (Number(c.elapsedSec) || 0) + (c.running && c.lastTickAt ? Math.max(0, (Date.now() - c.lastTickAt) / 1000) : 0);
}

export function normalizePeriodCount(val, fallback = 4) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(4, n));
}

export function getPeriodCount(match) {
  return normalizePeriodCount(
    match?.periodCount ?? match?.competitionRules?.periodCount ?? match?.competitionRules?.periodsCount,
    4
  );
}

export function getPeriodDurationSec(match) {
  return Math.max(10, Number(match?.periodDurationSec) || (match?.testMode ? 90 : 900));
}

export function pauseClock(match) {
  const c = match.clock;
  if (!c?.running) return false;
  c.elapsedSec = getLiveElapsedSec(match);
  c.running = false;
  c.lastTickAt = null;
  return true;
}

export function resumeClock(match) {
  const c = match.clock;
  if (c?.running) return false;
  c.running = true;
  c.lastTickAt = Date.now();
  return true;
}

export function resetClock(match) {
  const p = match.clock?.period || 1;
  match.clock = {
    ...(match.clock || {}),
    period: p,
    elapsedSec: 0,
    running: false,
    lastTickAt: null,
  };
  match.periodEndAnnounced = false;
  match.preEndAnnounced = false;
  match.announcedQuarters = [];
}

function pruneAnnouncedQuartersAfter(match, nextSec, durationSec) {
  if (!Array.isArray(match.announcedQuarters)) return;
  const p = match.clock?.period || 1;
  match.announcedQuarters = match.announcedQuarters.filter((key) => {
    const m = String(key).match(/^p(\d+)_q([1-3])$/);
    if (!m) return true;
    if (Number(m[1]) !== p) return true;
    const threshold = Math.round((durationSec * Number(m[2])) / 4);
    return nextSec >= threshold;
  });
}

export function adjustClockMinutes(match, deltaMin) {
  const c = match.clock || { period: 1, elapsedSec: 0, running: false, lastTickAt: null };
  const nextSec = Math.max(0, getLiveElapsedSec(match) + Number(deltaMin || 0) * 60);
  c.elapsedSec = nextSec;
  c.lastTickAt = c.running ? Date.now() : null;
  const dur = getPeriodDurationSec(match);
  if (nextSec < dur) match.periodEndAnnounced = false;
  if (dur - nextSec > (Number(match.preEndWarningSec) || 15)) match.preEndAnnounced = false;
  pruneAnnouncedQuartersAfter(match, nextSec, dur);
  match.clock = c;
  return nextSec;
}

export function setClockMinute(match, targetMin) {
  const c = match.clock || { period: 1, elapsedSec: 0, running: false, lastTickAt: null };
  const nextSec = Math.max(0, Number(targetMin || 0) * 60);
  c.elapsedSec = nextSec;
  c.lastTickAt = c.running ? Date.now() : null;
  const dur = getPeriodDurationSec(match);
  if (nextSec < dur) match.periodEndAnnounced = false;
  if (dur - nextSec > (Number(match.preEndWarningSec) || 15)) match.preEndAnnounced = false;
  pruneAnnouncedQuartersAfter(match, nextSec, dur);
  match.clock = c;
  return nextSec;
}

export function setPeriodDuration(match, seconds, { testMode = undefined } = {}) {
  const nextSec = Math.max(10, Math.min(3600, Math.round(Number(seconds) || 900)));
  match.periodDurationSec = nextSec;
  match.partDurationMin = Math.round((nextSec / 60) * 100) / 100;
  if (typeof testMode === 'boolean') {
    match.testMode = testMode;
    if (match.clock) match.clock.testMode = testMode;
  }
  const live = getLiveElapsedSec(match);
  if (live < nextSec) match.periodEndAnnounced = false;
  if (nextSec - live > (Number(match.preEndWarningSec) || 15)) match.preEndAnnounced = false;
  pruneAnnouncedQuartersAfter(match, live, nextSec);
  return { periodDurationSec: nextSec, testMode: Boolean(match.testMode) };
}

export function formatQuarterLabel(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s >= 60 && s % 60 === 0) return `${s / 60} min`;
  if (s >= 60) return `${Math.floor(s / 60)} min ${s % 60} s`;
  return `${s} s`;
}

export function getQuarterCheckpoints(durationSec) {
  const dur = Math.max(10, Number(durationSec) || 900);
  return [1, 2, 3].map((q) => {
    const sec = Math.round((dur * q) / 4);
    return { q, sec, label: formatQuarterLabel(sec) };
  });
}

/**
 * Aviso por voz dividiendo la parte en 4 cuartos (25%, 50%, 75%; el 100% es fin de parte).
 * Dispara una sola vez por cuarto; si se salta más de uno tras bloqueo, anuncia solo el último alcanzado.
 */
export function checkQuarterTimeAnnouncement(match, enabled = true) {
  const c = match?.clock || {};
  const duration = getPeriodDurationSec(match);
  if (!enabled || !c.running || duration < 40 || match.periodEndAnnounced) return null;

  const live = getLiveElapsedSec(match);
  if (live >= duration) return null;

  const period = c.period || 1;
  if (!Array.isArray(match.announcedQuarters)) match.announcedQuarters = [];
  const seen = new Set(match.announcedQuarters);
  const checkpoints = getQuarterCheckpoints(duration);
  const reached = checkpoints.filter((cp) => live >= cp.sec && !seen.has(`p${period}_q${cp.q}`));
  if (!reached.length) return null;

  reached.forEach((cp) => match.announcedQuarters.push(`p${period}_q${cp.q}`));
  const latest = reached[reached.length - 1];
  const speechLabel = latest.sec >= 60 && latest.sec % 60 === 0
    ? `${latest.sec / 60} minutos`
    : latest.sec >= 60
      ? `${Math.floor(latest.sec / 60)} minutos y ${latest.sec % 60} segundos`
      : `${latest.sec} segundos`;

  return {
    period,
    quarter: latest.q,
    checkpointSec: latest.sec,
    label: `Parte ${period}: ${latest.label}`,
    speech: `Parte ${period}: ${speechLabel}.`,
  };
}

export function checkPreEndWarning(match) {
  const c = match.clock || {};
  const duration = getPeriodDurationSec(match);
  const preSec = Number(match.preEndWarningSec ?? 15);
  if (!c.running || preSec <= 0 || duration < 45 || match.preEndAnnounced || match.periodEndAnnounced) {
    return null;
  }
  const live = getLiveElapsedSec(match);
  const rem = duration - live;
  if (rem > 0 && rem <= preSec) {
    match.preEndAnnounced = true;
    return {
      period: c.period || 1,
      remainingSec: Math.ceil(rem),
      duration,
    };
  }
  return null;
}

export function checkPeriodEndAnnouncement(match, syncScoreFn) {
  const c = match.clock || { period: 1, elapsedSec: 0, running: false };
  const duration = getPeriodDurationSec(match);
  if (!c.running || match.periodEndAnnounced) return null;
  const live = getLiveElapsedSec(match);
  if (live < duration) return null;

  match.periodEndAnnounced = true;
  const autoPaused = match.autoPauseOnPeriodEnd !== false;
  if (autoPaused) {
    c.elapsedSec = duration;
    c.running = false;
    c.lastTickAt = null;
  }

  const totalPeriods = getPeriodCount(match);
  const currentP = Math.max(1, Math.min(totalPeriods, Number(c.period) || 1));
  const curPart = match.parts?.[`part${currentP}`];
  const pendingSubsCount = curPart?.pendingSubs?.length || 0;
  const score = syncScoreFn();
  const isFinal = currentP >= totalPeriods;
  if (isFinal && autoPaused) match.status = 'FIN';

  return {
    period: currentP,
    periodCount: totalPeriods,
    isFinal,
    score,
    pendingSubsCount,
    duration,
    autoPaused,
  };
}
