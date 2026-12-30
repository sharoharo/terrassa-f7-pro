/**
 * z-25: Botón flotante de 1 toque `Deshacer` (Terrassa F7 Pro v2.12).
 * - Aparece automáticamente en la esquina inferior izquierda del campo solo cuando hay acciones
 *   que deshacer (`store.canUndo()`), sin necesidad de abrir el panel lateral derecho.
 * - Usa `data-action="quick:undo"` (fuera de topBar/rails/bottomDocks, cero duplicados).
 */

import { icon } from './icons.js';

export function renderQuickUndoPill(container, store) {
  if (!container) return;
  const { state } = store;
  const blocked = Boolean(
    state.ui.explainMode ||
    state.mode === 'config' ||
    state.ui.activeDrawer ||
    state.ui.setupWizard ||
    state.ui.gestureGuideOpen ||
    state.ui.partsOverviewOpen ||
    state.ui.partsQuickOpen ||
    state.ui.lockerBriefingOpen ||
    state.ui.leftRailOpen ||
    state.ui.rightRailOpen ||
    state.ui.screenLocked
  );

  if (blocked || !store.canUndo()) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  const count = store.getUndoCount ? store.getUndoCount() : 1;
  container.hidden = false;
  container.innerHTML = `
    <button
      type="button"
      class="quick-undo-pill"
      data-action="quick:undo"
      title="Deshacer última acción (${count} en historial)"
      aria-label="Deshacer última acción"
    >
      ${icon('undo', 'hud-ico-xs')}
      <span>Deshacer</span>
      ${count > 1 ? `<span class="quick-undo-count">${count}</span>` : ''}
    </button>
  `;
}
