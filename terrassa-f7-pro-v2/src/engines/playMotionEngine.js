/**
 * Motor puro de animación táctica de alta calidad (60 fps) para secuencias de jugadas F7 (v2.15).
 *
 * - Empareja fichas locales por `playerId` real (cero teletransportes entre pasos/formaciones)
 * - Detecta trayectorias Bézier y cadenas de 1–2 pases desde los vectores del paso
 * - Coreografía orgánica: desmarques -> pase/centro del balón -> reacción defensiva rival
 * - Física visual del balón: arco de vuelo (`loft`), sombra proyectada, rotación (`spinDeg`) y estela
 * - Anti-solapamiento visual del balón ("en los pies") para que nunca quede tapado bajo un jugador
 */

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

function dist2D(a, b) {
  if (!a || !b) return Infinity;
  return Math.hypot((b.x || 0) - (a.x || 0), (b.y || 0) - (a.y || 0));
}

/** Easing natural con arranque vivo y frenada suave de futbolista */
export function easePlayerRun(t) {
  const u = clamp01(t);
  return u < 0.45
    ? 4.444444 * u * u * u // aceleración orgánica
    : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

/** Easing tenso de balón (sale rápido del golpeo y decelera suave al control) */
export function easeBallFlight(t) {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 2.35);
}

/** Evalúa un punto en un segmento lineal o curva Bézier cuadrática */
export function evalQuadBezier(start, control, end, t) {
  const u = clamp01(t);
  const inv = 1 - u;
  if (!control) {
    return {
      x: start.x + (end.x - start.x) * u,
      y: start.y + (end.y - start.y) * u,
    };
  }
  return {
    x: inv * inv * start.x + 2 * inv * u * control.x + u * u * end.x,
    y: inv * inv * start.y + 2 * inv * u * control.y + u * u * end.y,
  };
}

/** Evalúa un camino compuesto por 1 o varios tramos (p. ej. pase corto + centro) */
function evalMultiSegment(segments, rawT) {
  if (!segments.length) return { x: 0.5, y: 0.5, segIndex: 0, segT: 0, segLen: 0, segCurved: false };
  const totalLen = segments.reduce((acc, s) => acc + Math.max(0.01, s.len), 0);
  const target = clamp01(rawT) * totalLen;
  let acc = 0;
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const segLen = Math.max(0.01, seg.len);
    if (acc + segLen >= target || i === segments.length - 1) {
      const localT = clamp01((target - acc) / segLen);
      const easedLocal = seg.ease ? seg.ease(localT) : localT;
      const pt = evalQuadBezier(seg.start, seg.control, seg.end, easedLocal);
      return {
        x: pt.x,
        y: pt.y,
        segIndex: i,
        segT: localT,
        segLen: seg.len,
        segCurved: Boolean(seg.control) || seg.len > 0.22,
      };
    }
    acc += segLen;
  }
  const last = segments[segments.length - 1];
  return { x: last.end.x, y: last.end.y, segIndex: segments.length - 1, segT: 1, segLen: last.len, segCurved: false };
}

/** Construye un punto de control suave para carreras largas sin vector explícito */
function buildOrganicArcControl(from, to, sideSign = 1) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.055) return null;
  const nx = -dy / len;
  const ny = dx / len;
  const bend = Math.min(0.052, Math.max(0.014, len * 0.14)) * sideSign;
  return {
    x: clamp01((from.x + to.x) / 2 + nx * bend),
    y: clamp01((from.y + to.y) / 2 + ny * bend),
  };
}

/**
 * Empareja fichas destino con sus posiciones previas:
 * - Locales: prioridad playerId -> playRole -> id -> más cercano
 * - Rivales: prioridad id -> number -> más cercano
 */
export function matchTransitionPairs(fromTokens = [], toTokens = [], team = 'home') {
  const usedFrom = new Set();
  const pairs = new Map();

  // Pass 1: exact playerId (home) or exact id (away)
  toTokens.forEach((toTok) => {
    let idx = -1;
    if (team === 'home' && toTok.playerId) {
      idx = fromTokens.findIndex((f, i) => !usedFrom.has(i) && f.playerId === toTok.playerId);
    }
    if (idx < 0 && team === 'away') {
      idx = fromTokens.findIndex((f, i) => !usedFrom.has(i) && f.id === toTok.id);
    }
    if (idx >= 0) {
      usedFrom.add(idx);
      pairs.set(toTok.id, fromTokens[idx]);
    }
  });

  // Pass 2: playRole (home) or dorsal number (away) or id
  toTokens.forEach((toTok) => {
    if (pairs.has(toTok.id)) return;
    let idx = -1;
    if (team === 'home' && toTok.playRole) {
      idx = fromTokens.findIndex((f, i) => !usedFrom.has(i) && f.playRole === toTok.playRole);
    }
    if (idx < 0 && team === 'away' && toTok.number != null) {
      idx = fromTokens.findIndex((f, i) => !usedFrom.has(i) && f.number === toTok.number);
    }
    if (idx < 0) {
      idx = fromTokens.findIndex((f, i) => !usedFrom.has(i) && f.id === toTok.id);
    }
    if (idx >= 0) {
      usedFrom.add(idx);
      pairs.set(toTok.id, fromTokens[idx]);
    }
  });

  // Pass 3: nearest remaining token
  toTokens.forEach((toTok) => {
    if (pairs.has(toTok.id)) return;
    let bestIdx = -1;
    let bestDist = Infinity;
    fromTokens.forEach((f, i) => {
      if (usedFrom.has(i)) return;
      const d = dist2D(f, toTok);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    });
    if (bestIdx >= 0) {
      usedFrom.add(bestIdx);
      pairs.set(toTok.id, fromTokens[bestIdx]);
    } else {
      pairs.set(toTok.id, toTok);
    }
  });

  return pairs;
}

/**
 * Encuentra el camino real del balón (1 pase directo o cadena de 2 pases) a partir de los
 * vectores del paso previo (`fromVectors`). Devuelve los segmentos y los índices de vectores consumidos.
 */
function buildBallPath(fromBall, toBall, fromVectors = []) {
  const directDist = dist2D(fromBall, toBall);
  const usedVecIndices = new Set();

  if (directDist < 0.012) {
    return {
      segments: [{ start: fromBall, control: null, end: toBall, len: directDist, ease: easeBallFlight }],
      usedVecIndices,
      totalLen: directDist,
      isPassChain: false,
    };
  }

  const passCandidates = (fromVectors || [])
    .map((v, idx) => ({ v, idx }))
    .filter(({ v }) => v && v.start && v.end && v.type !== 'freehand' && !v.dash && v.type !== 'dashed');

  // 1) Direct single pass vector matching fromBall -> toBall
  let bestSingle = null;
  let bestSingleScore = Infinity;
  for (const cand of passCandidates) {
    const dStart = dist2D(fromBall, cand.v.start);
    const dEnd = dist2D(toBall, cand.v.end);
    if (dStart < 0.11 && dEnd < 0.11) {
      const score = dStart + dEnd;
      if (score < bestSingleScore) {
        bestSingleScore = score;
        bestSingle = cand;
      }
    }
  }
  if (bestSingle) {
    usedVecIndices.add(bestSingle.idx);
    return {
      segments: [
        {
          start: fromBall,
          control: bestSingle.v.control ? { ...bestSingle.v.control } : null,
          end: toBall,
          len: directDist,
          ease: easeBallFlight,
        },
      ],
      usedVecIndices,
      totalLen: directDist,
      isPassChain: false,
    };
  }

  // 2) Two-pass chain (e.g. short corner pass -> curved cross to striker)
  let bestChain = null;
  let bestChainScore = Infinity;
  for (const first of passCandidates) {
    const dStart = dist2D(fromBall, first.v.start);
    if (dStart > 0.11) continue;
    for (const second of passCandidates) {
      if (second.idx === first.idx) continue;
      const dLink = dist2D(first.v.end, second.v.start);
      const dEnd = dist2D(toBall, second.v.end);
      if (dLink < 0.11 && dEnd < 0.11) {
        const score = dStart + dLink + dEnd;
        if (score < bestChainScore) {
          bestChainScore = score;
          bestChain = [first, second];
        }
      }
    }
  }

  if (bestChain) {
    const [first, second] = bestChain;
    usedVecIndices.add(first.idx);
    usedVecIndices.add(second.idx);
    const mid = {
      x: (first.v.end.x + second.v.start.x) / 2,
      y: (first.v.end.y + second.v.start.y) / 2,
    };
    const len1 = dist2D(fromBall, mid);
    const len2 = dist2D(mid, toBall);
    return {
      segments: [
        { start: fromBall, control: first.v.control ? { ...first.v.control } : null, end: mid, len: len1, ease: easeBallFlight },
        { start: mid, control: second.v.control ? { ...second.v.control } : null, end: toBall, len: len2, ease: easeBallFlight },
      ],
      usedVecIndices,
      totalLen: len1 + len2,
      isPassChain: true,
    };
  }

  // 3) Fallback natural gentle curve for medium/long passes
  const fallbackControl = directDist > 0.16 ? buildOrganicArcControl(fromBall, toBall, fromBall.y > 0.5 ? -1 : 1) : null;
  return {
    segments: [{ start: fromBall, control: fallbackControl, end: toBall, len: directDist, ease: easeBallFlight }],
    usedVecIndices,
    totalLen: directDist,
    isPassChain: false,
  };
}

/** Encuentra un vector de desmarque del paso previo que coincida con la carrera de un jugador */
function matchRunVector(fromPos, toPos, fromVectors = [], usedVecIndices = new Set()) {
  const runDist = dist2D(fromPos, toPos);
  if (runDist < 0.03) return null;
  let best = null;
  let bestScore = Infinity;
  (fromVectors || []).forEach((v, idx) => {
    if (usedVecIndices.has(idx) || !v || !v.start || !v.end || v.type === 'freehand') return;
    const dStart = dist2D(fromPos, v.start);
    const dEnd = dist2D(toPos, v.end);
    if (dStart < 0.12 && dEnd < 0.12) {
      const score = dStart + dEnd - (v.dash || v.type === 'dashed' ? 0.03 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = { v, idx };
      }
    }
  });
  if (best) {
    usedVecIndices.add(best.idx);
    return best.v.control ? { ...best.v.control } : null;
  }
  return null;
}

/**
 * Crea un plan de transición completo entre `fromBoard` y `toBoard`.
 */
export function createTransitionPlan(fromBoard, toBoard, options = {}) {
  const durationMs = Math.max(250, Number(options.durationMs) || 950);
  const fromVectors = Array.isArray(fromBoard?.vectors) ? fromBoard.vectors : [];

  const fromBall = fromBoard?.ball || toBoard?.ball || { x: 0.5, y: 0.5 };
  const toBall = toBoard?.ball || fromBall;
  const ballPath = buildBallPath(fromBall, toBall, fromVectors);
  const usedVecIndices = new Set(ballPath.usedVecIndices);

  const homePairs = matchTransitionPairs(fromBoard?.homeTokens || [], toBoard?.homeTokens || [], 'home');
  const awayPairs = matchTransitionPairs(fromBoard?.awayTokens || [], toBoard?.awayTokens || [], 'away');

  const homeMovers = (toBoard?.homeTokens || []).map((toTok, idx) => {
    const prev = homePairs.get(toTok.id) || toTok;
    const from = { x: prev.x, y: prev.y };
    const to = { x: toTok.x, y: toTok.y };
    const len = dist2D(from, to);
    const vecControl = matchRunVector(from, to, fromVectors, usedVecIndices);
    const sideSign = (to.y < 0.5 ? -1 : 1) * (idx % 2 === 0 ? 1 : -1);
    const control = vecControl || buildOrganicArcControl(from, to, sideSign);
    // Desmarques largos arrancan primero; ajustes cortos ligeramente después para lectura limpia
    const delay = len > 0.12 ? 0.0 : Math.min(0.10, (idx % 4) * 0.025);
    const endAt = Math.min(0.94, 0.80 + len * 0.35);
    return { id: toTok.id, playerId: toTok.playerId || null, from, to, control, len, delay, endAt };
  });

  const awayMovers = (toBoard?.awayTokens || []).map((toTok, idx) => {
    const prev = awayPairs.get(toTok.id) || toTok;
    const from = { x: prev.x, y: prev.y };
    const to = { x: toTok.x, y: toTok.y };
    const len = dist2D(from, to);
    const control = buildOrganicArcControl(from, to, idx % 2 === 0 ? 1 : -1);
    // La defensa reacciona ligeramente después del movimiento ofensivo (~70ms en 1x)
    const delay = 0.07 + Math.min(0.08, (idx % 3) * 0.025);
    const endAt = 0.95;
    return { id: toTok.id, from, to, control, len, delay, endAt };
  });

  const hasSignificantRuns = homeMovers.some((m) => m.len > 0.08);
  const ballDelay = ballPath.isPassChain ? 0.05 : hasSignificantRuns && ballPath.totalLen > 0.12 ? 0.12 : 0.04;
  const ballEndAt = 0.97;

  return {
    durationMs,
    homeMovers,
    awayMovers,
    ball: {
      from: fromBall,
      to: toBall,
      segments: ballPath.segments,
      totalLen: ballPath.totalLen,
      isPassChain: ballPath.isPassChain,
      delay: ballDelay,
      endAt: ballEndAt,
    },
  };
}

/**
 * Evalúa el fotograma exacto de animación para `progress` en `[0, 1]`.
 * Función 100% pura (testeable en Node sin DOM).
 */
export function sampleTransitionFrame(plan, rawProgress) {
  const p = clamp01(rawProgress);

  const sampleMover = (m, trailSteps = 6) => {
    const span = Math.max(0.15, m.endAt - m.delay);
    const localRaw = clamp01((p - m.delay) / span);
    const eased = easePlayerRun(localRaw);
    const pos = evalQuadBezier(m.from, m.control, m.to, eased);

    // Velocidad instantánea aproximada para detectar sprint
    const prevRaw = clamp01(localRaw - 0.04);
    const prevPos = evalQuadBezier(m.from, m.control, m.to, easePlayerRun(prevRaw));
    const speed = m.len > 0.01 ? dist2D(prevPos, pos) * 25 : 0;
    const moving = m.len > 0.025 && localRaw > 0.01 && localRaw < 0.99;

    const trail = [];
    if (m.len > 0.045 && localRaw > 0.03 && p < 0.98) {
      const trailWindow = Math.min(0.42, localRaw);
      for (let i = 0; i <= trailSteps; i += 1) {
        const back = (i / trailSteps) * trailWindow;
        const tp = evalQuadBezier(m.from, m.control, m.to, easePlayerRun(Math.max(0, localRaw - back)));
        trail.push(tp);
      }
    }

    return {
      id: m.id,
      x: pos.x,
      y: pos.y,
      moving,
      speed,
      trail,
    };
  };

  const homeMap = new Map();
  plan.homeMovers.forEach((m) => {
    homeMap.set(m.id, sampleMover(m, 6));
  });

  const awayMap = new Map();
  plan.awayMovers.forEach((m) => {
    awayMap.set(m.id, sampleMover(m, 4));
  });

  // Ball evaluation with flight arc (loft), spin & luminous trail
  const b = plan.ball;
  const bSpan = Math.max(0.15, b.endAt - b.delay);
  const bLocal = clamp01((p - b.delay) / bSpan);
  const bEval = evalMultiSegment(b.segments, bLocal);
  const ballMoving = b.totalLen > 0.015 && bLocal > 0.005 && bLocal < 0.995;

  // Elevación parabólica del balón en pases medios/largos o curvos
  const loftAmp = bEval.segCurved || bEval.segLen > 0.16 ? Math.min(1, Math.max(0.32, bEval.segLen * 2.1)) : 0;
  const loft = ballMoving && loftAmp > 0 ? Math.sin(bEval.segT * Math.PI) * loftAmp : 0;
  const spinDeg = Math.round(bLocal * b.totalLen * 1350);

  const ballTrail = [];
  if (b.totalLen > 0.03 && bLocal > 0.02 && p < 0.99) {
    const windowLen = Math.min(0.38, bLocal);
    const steps = 8;
    for (let i = 0; i <= steps; i += 1) {
      const tSample = Math.max(0, bLocal - (i / steps) * windowLen);
      const pt = evalMultiSegment(b.segments, tSample);
      ballTrail.push({ x: pt.x, y: pt.y });
    }
  }

  return {
    progress: p,
    home: homeMap,
    away: awayMap,
    ball: {
      x: bEval.x,
      y: bEval.y,
      loft,
      spinDeg,
      moving: ballMoving,
      trail: ballTrail,
    },
    vectorReveal: clamp01((p - 0.12) / 0.72),
  };
}

/**
 * Calcula un desplazamiento visual inteligente ("en los pies") para que el balón NUNCA
 * quede tapado bajo un jugador ni oculte el dorsal/rol de quien posee el balón.
 * No muta las coordenadas guardadas en el store.
 */
export function computeBallVisualOffset(ballScreenPos, tokenScreenPositions = [], tokenSize = 36, ballSize = 22, bounds = null) {
  if (!ballScreenPos || !tokenScreenPositions.length) return { dx: 0, dy: 0, tucked: false };

  let nearest = null;
  let nearestDist = Infinity;
  for (const tok of tokenScreenPositions) {
    const d = Math.hypot(ballScreenPos.x - tok.x, ballScreenPos.y - tok.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = tok;
    }
  }

  const minClearance = tokenSize * 0.48 + ballSize * 0.22;
  if (!nearest || nearestDist >= minClearance) {
    return { dx: 0, dy: 0, tucked: false };
  }

  // Empuja suavemente el balón hacia el pie del poseedor, siempre hacia el interior si está junto a banda/fondo
  let ux = ballScreenPos.x - nearest.x;
  let uy = ballScreenPos.y - nearest.y;
  const norm = Math.hypot(ux, uy);
  if (norm < 2.5) {
    ux = 0.74;
    uy = -0.67;
  } else {
    ux /= norm;
    uy /= norm;
  }

  if (bounds) {
    const edgeMargin = tokenSize * 0.75;
    if (ballScreenPos.x > bounds.maxX - edgeMargin && ux > 0) ux = -Math.abs(ux || 0.74);
    else if (ballScreenPos.x < bounds.minX + edgeMargin && ux < 0) ux = Math.abs(ux || 0.74);
    if (ballScreenPos.y < bounds.minY + edgeMargin && uy < 0) uy = Math.abs(uy || 0.67);
    else if (ballScreenPos.y > bounds.maxY - edgeMargin && uy > 0) uy = -Math.abs(uy || 0.67);
  }

  const push = minClearance - nearestDist;
  return {
    dx: Math.round(ux * push * 10) / 10,
    dy: Math.round(uy * push * 10) / 10,
    tucked: true,
  };
}
