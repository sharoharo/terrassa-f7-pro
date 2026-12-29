/**
 * Gestor puro de gestos táctiles para fichas locales y rivales (Terrassa F7 Pro).
 * - El menú contextual de ficha se abre ÚNICAMENTE con doble pulso:
 *     ventana <= 300 ms, desplazamiento < 8 px, misma ficha y mismo equipo.
 * - El toque simple y el inicio/fin de arrastre NUNCA abren el popover.
 * - Al iniciar arrastre (>= 8 px) o producirse pointercancel se cancela cualquier doble pulso pendiente.
 * - Aislamiento estricto de hit-testing entre fichas locales (`home`) y rivales (`away`),
 *   evitando estados atascados de `TITULAR?` y cualquier cruce de insignias `AZ`.
 */

export const DOUBLE_TAP_WINDOW_MS = 300;
export const DRAG_THRESHOLD_PX = 8;

/**
 * Resuelve de forma estricta la identidad de la ficha tocada cruzando DOM y estado activo.
 * Nunca permite que una ficha rival se resuelva como local ni viceversa.
 */
export function resolveTokenHit(el, board) {
  if (!el || !board) return null;
  const tokenId = el.dataset?.tokenId;
  const domTeam = el.dataset?.team;
  if (!tokenId || !domTeam) return null;

  if (domTeam === 'home') {
    if (!el.classList?.contains('token-home')) return null;
    const token = (board.homeTokens || []).find((t) => t.id === tokenId);
    if (!token) return null;
    return { tokenId, team: 'home', token };
  }

  if (domTeam === 'away') {
    if (!el.classList?.contains('token-away')) return null;
    const token = (board.awayTokens || []).find((t) => t.id === tokenId);
    if (!token) return null;
    return { tokenId, team: 'away', token };
  }

  if (domTeam === 'ball' && tokenId === 'ball') {
    return board.ball ? { tokenId: 'ball', team: 'ball', token: board.ball } : null;
  }

  if (domTeam === 'extra') {
    const token = (board.extraItems || []).find((t) => t.id === tokenId);
    if (!token) return null;
    return { tokenId, team: 'extra', token };
  }

  return null;
}

export function createTokenGestureController({
  doubleTapWindowMs = DOUBLE_TAP_WINDOW_MS,
  dragThresholdPx = DRAG_THRESHOLD_PX,
  now = () => Date.now(),
  isLocked = () => false,
  isExplainMode = () => false,
  isMoveToolActive = () => true,
  getBenchSwapPlayerId = () => null,
  onBenchSwapHome = () => {},
  onBenchSwapCancel = () => {},
  getPitchSwapTokenId = () => null,
  onPitchSwapHome = () => {},
  onPitchSwapCancel = () => {},
  onDragStart = () => {},
  onDragMove = () => {},
  onDragEnd = () => {},
  onSingleTap = () => {},
  onDoubleTap = () => {},
} = {}) {
  let active = null;
  let lastTap = null;

  const reset = () => {
    active = null;
    lastTap = null;
  };

  const handlePointerDown = ({ pointerId, clientX, clientY, hit, el = null, rect = null }) => {
    if (isLocked() || !isMoveToolActive() || !hit) {
      return { handled: false, action: 'ignored' };
    }

    let suppressTapRecord = false;
    if (!isExplainMode() && getPitchSwapTokenId()) {
      const fromTokenId = getPitchSwapTokenId();
      if (hit.team === 'home' && hit.tokenId !== fromTokenId) {
        lastTap = null;
        active = null;
        onPitchSwapHome({ fromTokenId, toTokenId: hit.tokenId, token: hit.token });
        return { handled: true, action: 'pitch_swap', fromTokenId, toTokenId: hit.tokenId, team: 'home' };
      }
      // Tapping same home token or any non-home token cancels pitch swap cleanly
      lastTap = null;
      suppressTapRecord = true;
      onPitchSwapCancel();
      if (hit.team === 'home' && hit.tokenId === fromTokenId) {
        active = null;
        return { handled: true, action: 'pitch_swap_cancel', tokenId: hit.tokenId, team: 'home' };
      }
    }

    if (!isExplainMode() && getBenchSwapPlayerId()) {
      if (hit.team === 'home') {
        lastTap = null;
        active = null;
        onBenchSwapHome({ tokenId: hit.tokenId, team: 'home', token: hit.token });
        return { handled: true, action: 'bench_swap', tokenId: hit.tokenId, team: 'home' };
      }
      // Tapping any non-home token cancels pending bench swap so TITULAR? never gets stuck
      lastTap = null;
      suppressTapRecord = true;
      onBenchSwapCancel();
    }

    active = {
      pointerId,
      tokenId: hit.tokenId,
      team: hit.team,
      el,
      rect,
      startX: clientX,
      startY: clientY,
      dragged: false,
      suppressTapRecord,
    };

    return { handled: true, action: 'pointer_down', tokenId: hit.tokenId, team: hit.team };
  };

  const handlePointerMove = ({ pointerId, clientX, clientY }) => {
    if (!active || pointerId !== active.pointerId) {
      return { handled: false, action: 'ignored' };
    }

    const dist = Math.hypot(clientX - active.startX, clientY - active.startY);
    if (!active.dragged) {
      if (dist < dragThresholdPx) {
        return { handled: true, action: 'jitter_ignored' };
      }
      active.dragged = true;
      lastTap = null;
      onDragStart({
        tokenId: active.tokenId,
        team: active.team,
        el: active.el,
      });
    }

    onDragMove({
      tokenId: active.tokenId,
      team: active.team,
      clientX,
      clientY,
      rect: active.rect,
    });
    return { handled: true, action: 'drag_move', tokenId: active.tokenId, team: active.team };
  };

  const handlePointerUp = ({ pointerId, clientX, clientY }) => {
    if (!active || pointerId !== active.pointerId) {
      return { handled: false, action: 'ignored' };
    }

    const cur = active;
    active = null;

    if (cur.dragged) {
      lastTap = null;
      onDragEnd({ tokenId: cur.tokenId, team: cur.team, el: cur.el });
      return { handled: true, action: 'drag_end', tokenId: cur.tokenId, team: cur.team };
    }

    const endDist = Math.hypot(clientX - cur.startX, clientY - cur.startY);
    if (endDist >= dragThresholdPx) {
      lastTap = null;
      return { handled: true, action: 'tap_cancelled_distance' };
    }

    if (cur.suppressTapRecord || isExplainMode()) {
      lastTap = null;
      return { handled: true, action: 'tap_suppressed' };
    }

    const isMenuToken = cur.team === 'home' || cur.team === 'away';
    const ts = now();
    const isDoubleTap = Boolean(
      isMenuToken &&
      lastTap &&
      lastTap.tokenId === cur.tokenId &&
      lastTap.team === cur.team &&
      ts - lastTap.time <= doubleTapWindowMs &&
      Math.hypot(clientX - lastTap.x, clientY - lastTap.y) < dragThresholdPx
    );

    if (isDoubleTap) {
      lastTap = null;
      onDoubleTap({ tokenId: cur.tokenId, team: cur.team });
      return { handled: true, action: 'double_tap', tokenId: cur.tokenId, team: cur.team };
    }

    lastTap = isMenuToken
      ? { tokenId: cur.tokenId, team: cur.team, x: clientX, y: clientY, time: ts }
      : null;

    onSingleTap({ tokenId: cur.tokenId, team: cur.team });
    return { handled: true, action: 'single_tap', tokenId: cur.tokenId, team: cur.team };
  };

  const handlePointerCancel = ({ pointerId }) => {
    if (!active || pointerId !== active.pointerId) {
      return { handled: false, action: 'ignored' };
    }
    const cur = active;
    active = null;
    lastTap = null;
    if (cur.dragged) {
      onDragEnd({ tokenId: cur.tokenId, team: cur.team, el: cur.el });
    }
    return { handled: true, action: 'pointer_cancel', tokenId: cur.tokenId, team: cur.team };
  };

  return {
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    reset,
    getState: () => ({ active, lastTap }),
  };
}
