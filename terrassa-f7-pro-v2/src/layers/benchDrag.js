/**
 * Controlador puro de Drag & Drop desde el banquillo hacia fichas locales del campo.
 * - Permite arrastrar un chip del banquillo hacia arriba sobre un titular local para sustituirlo.
 * - Preserva el scroll horizontal natural de `.bench-scroll` (solo activa drag al salir hacia arriba).
 * - Aislamiento estricto: SOLO acepta soltar sobre fichas locales (`team === 'home'`);
 *   soltar sobre rival, balón o césped cancela limpiamente sin atascar `TITULAR?`.
 */

export const BENCH_DRAG_UP_THRESHOLD_PX = 16;

export function createBenchDragController({
  upThresholdPx = BENCH_DRAG_UP_THRESHOLD_PX,
  isLocked = () => false,
  isExplainMode = () => false,
  resolveHomeDropTarget = () => null,
  onDragStart = () => {},
  onDragMove = () => {},
  onHoverChange = () => {},
  onDropOnHome = () => {},
  onDropCancel = () => {},
} = {}) {
  let state = null;
  let suppressNextClickPlayerId = null;

  const reset = () => {
    if (state?.hoveredTokenId) onHoverChange(null);
    state = null;
  };

  const handlePointerDown = ({ pointerId, playerId, playerName = '', dorsal = '', clientX, clientY, benchTop = null }) => {
    if (isLocked() || isExplainMode() || !playerId) {
      return { handled: false, action: 'ignored' };
    }
    state = {
      pointerId,
      playerId,
      playerName,
      dorsal,
      startX: clientX,
      startY: clientY,
      benchTop,
      dragging: false,
      hoveredTokenId: null,
    };
    return { handled: true, action: 'bench_down', playerId };
  };

  const handlePointerMove = ({ pointerId, clientX, clientY }) => {
    if (!state || pointerId !== state.pointerId) {
      return { handled: false, action: 'ignored' };
    }

    const dx = clientX - state.startX;
    const dy = clientY - state.startY;

    if (!state.dragging) {
      const crossedBenchTop = typeof state.benchTop === 'number' && clientY < state.benchTop - 6;
      const movedUp = dy <= -upThresholdPx && Math.abs(dy) >= Math.abs(dx) * 0.85;
      if (!crossedBenchTop && !movedUp) {
        return { handled: true, action: 'scroll_or_wait' };
      }
      state.dragging = true;
      suppressNextClickPlayerId = state.playerId;
      onDragStart({
        playerId: state.playerId,
        playerName: state.playerName,
        dorsal: state.dorsal,
        clientX,
        clientY,
      });
    }

    onDragMove({
      playerId: state.playerId,
      clientX,
      clientY,
    });

    const target = resolveHomeDropTarget(clientX, clientY);
    const nextHoverId = target && target.team === 'home' ? target.tokenId : null;
    if (nextHoverId !== state.hoveredTokenId) {
      state.hoveredTokenId = nextHoverId;
      onHoverChange(nextHoverId);
    }

    return {
      handled: true,
      action: 'bench_drag_move',
      hoveredTokenId: nextHoverId,
    };
  };

  const handlePointerUp = ({ pointerId, clientX, clientY }) => {
    if (!state || pointerId !== state.pointerId) {
      return { handled: false, action: 'ignored' };
    }
    const cur = state;
    state = null;

    if (!cur.dragging) {
      return { handled: true, action: 'bench_tap_passthrough', playerId: cur.playerId };
    }

    if (cur.hoveredTokenId) onHoverChange(null);

    const target = resolveHomeDropTarget(clientX, clientY);
    if (target && target.team === 'home' && target.tokenId) {
      onDropOnHome({
        playerId: cur.playerId,
        tokenId: target.tokenId,
      });
      return {
        handled: true,
        action: 'bench_drop_home',
        playerId: cur.playerId,
        tokenId: target.tokenId,
      };
    }

    onDropCancel({ playerId: cur.playerId });
    return {
      handled: true,
      action: 'bench_drop_cancel',
      playerId: cur.playerId,
    };
  };

  const handlePointerCancel = ({ pointerId }) => {
    if (!state || pointerId !== state.pointerId) {
      return { handled: false, action: 'ignored' };
    }
    const cur = state;
    state = null;
    if (cur.hoveredTokenId) onHoverChange(null);
    if (cur.dragging) {
      onDropCancel({ playerId: cur.playerId });
      return { handled: true, action: 'bench_drag_cancel', playerId: cur.playerId };
    }
    return { handled: true, action: 'bench_cancel' };
  };

  const consumeSuppressedClick = (playerId) => {
    if (suppressNextClickPlayerId && suppressNextClickPlayerId === playerId) {
      suppressNextClickPlayerId = null;
      return true;
    }
    return false;
  };

  return {
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    consumeSuppressedClick,
    reset,
    isDragging: () => Boolean(state?.dragging),
  };
}
