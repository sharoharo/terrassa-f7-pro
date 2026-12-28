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
}

export function adjustClockMinutes(match, deltaMin) {
  const c = match.clock || { period: 1, elapsedSec: 0, running: false, lastTickAt: null };
  const nextSec = Math.max(0, getLiveElapsedSec(match) + Number(deltaMin || 0) * 60);
  c.elapsedSec = nextSec;
  c.lastTickAt = c.running ? Date.now() : null;
  const dur = getPeriodDurationSec(match);
  if (nextSec < dur) match.periodEndAnnounced = false;
  if (dur - nextSec > (Number(match.preEndWarningSec) || 15)) match.preEndAnnounced = false;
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
  return { periodDurationSec: nextSec, testMode: Boolean(match.testMode) };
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

  const currentP = c.period || 1;
  const curPart = match.parts?.[`part${currentP}`];
  const pendingSubsCount = curPart?.pendingSubs?.length || 0;
  const score = syncScoreFn();
  const isFinal = currentP >= 4;
  if (isFinal && autoPaused) match.status = 'FIN';

  return {
    period: currentP,
    isFinal,
    score,
    pendingSubsCount,
    duration,
    autoPaused,
  };
}
