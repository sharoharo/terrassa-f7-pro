/**
 * z-25: Botones flotantes compactos en las esquinas superiores del campo (Terrassa F7 Pro v2.25).
 *  - Esquina superior izquierda (Candado): bloquea/desbloquea pizarra y pantalla (evita dibujo y arrastre accidental).
 *  - Esquina superior derecha (Limpiar): limpia trazos/anotaciones actuales registrando en `Deshacer`.
 *
 * Respeta la zona de edge-swipe derecha (inset >= 34 px) y evita solapes con balón o áreas en viewports estrechos (~390–500 px).
 * Usa `data-action="quick:lock"` y `data-action="quick:clear"` (fuera de topBar/rails/bottomDocks, cero duplicados).
 */

import { icon } from './icons.js';

export function renderPitchCornerActions(container, store) {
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
    state.ui.trainingOpen ||
    state.ui.launchPickerOpen ||
    state.ui.leftRailOpen ||
    state.ui.rightRailOpen
  );

  if (blocked) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  const locked = Boolean(state.ui.screenLocked);
  const board = store.getActiveBoard ? store.getActiveBoard() : null;
  const vectorCount = (board?.vectors?.length || 0) + (board?.zones?.length || 0);
  const hasPlayBar = Boolean(
    state.ui.editingPlayId ||
    state.ui.activePlaybookId ||
    state.tool?.active === 'zone'
  );

  const lockLabel = locked ? 'Desbloquear pizarra y pantalla' : 'Bloquear pizarra y pantalla';
  const lockTitle = locked
    ? 'Pizarra bloqueada (ámbar) — pulsa para permitir dibujo y arrastre'
    : 'Bloquear pizarra y pantalla (evita dibujo y arrastre accidental)';

  const clearLabel = 'Limpiar trazos y anotaciones';
  const clearTitle = locked
    ? 'Desbloquea la pizarra para limpiar los trazos'
    : vectorCount > 0
      ? `Limpiar ${vectorCount} trazo${vectorCount === 1 ? '' : 's'} (recuperable con Deshacer)`
      : 'Sin trazos ni anotaciones que limpiar';

  container.hidden = false;
  container.className = `pitch-corner-actions-layer${hasPlayBar ? ' has-play-bar' : ''}`;
  container.innerHTML = `
    <button
      type="button"
      class="pitch-corner-btn pitch-corner-lock ${locked ? 'is-locked' : ''}"
      data-action="quick:lock"
      aria-label="${lockLabel}"
      aria-pressed="${locked}"
      title="${lockTitle}"
    >
      ${icon(locked ? 'lock' : 'unlock', 'hud-ico-sm')}
    </button>
    <button
      type="button"
      class="pitch-corner-btn pitch-corner-clear ${vectorCount > 0 ? 'has-items' : 'is-empty'}"
      data-action="quick:clear"
      aria-label="${clearLabel}"
      title="${clearTitle}"
      ${locked ? 'disabled' : ''}
    >
      ${icon('eraser', 'hud-ico-sm')}
      ${vectorCount > 0 ? `<span class="pitch-corner-badge" aria-hidden="true">${vectorCount}</span>` : ''}
    </button>
  `;
}
