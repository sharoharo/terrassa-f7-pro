/**
 * Rails externos laterales (izquierdo y derecho) — Terrassa F7 Pro v2.3.
 * Viven en columnas propias del CSS Grid fuera de la celda del campo.
 * - Rail izquierdo: Notas (180°), Anotaciones, Audio (Ayuda/? + Audio Sí/No) + Bloqueo, Fases.
 * - Rail derecho:   ASSISTANT (sugerencia activa), Jugadas, Jugadores, Edición/Ajustes, Ayudas visuales.
 * (El botón Mic tap-to-talk vive en la franja inferior BANQUILLO al alcance del pulgar, evitando duplicados.)
 */

import { icon } from './icons.js';

const LEFT_DRAW_TOOLS = [
  { id: 'zone',     icon: 'grid',     label: 'Zona',       short: 'Zona',    title: 'Dibujar zona sombreada' },
  { id: 'freehand', icon: 'freehand', label: 'Trazo libre', short: 'Libre',   title: 'Anotación a mano alzada (Libre)' },
  { id: 'dashed',   icon: 'dashed',   label: 'Discontinua', short: 'Pase',    title: 'Flecha discontinua (desmarque / pase)' },
  { id: 'curve',    icon: 'curve',    label: 'Curva',      short: 'Curva',   title: 'Flecha curva' },
  { id: 'line',     icon: 'line',     label: 'Flecha',     short: 'Flecha',  title: 'Flecha recta' },
  { id: 'move',     icon: 'move',     label: 'Mover',      short: 'Mover',   title: 'Mover fichas y trazos' },
];

const TRAINING_DRAW_TOOLS = [
  { id: 'cone',     icon: 'cone',     label: 'Cono',        short: 'Cono',    title: 'Añadir cono de práctica en el campo' },
  { id: 'zone',     icon: 'grid',     label: 'Zona',        short: 'Zona',    title: 'Dibujar zona de práctica' },
  { id: 'freehand', icon: 'freehand', label: 'Trazo libre', short: 'Libre',   title: 'Anotación a mano alzada' },
  { id: 'dashed',   icon: 'dashed',   label: 'Discontinua', short: 'Pase',    title: 'Flecha discontinua (desmarque / pase)' },
  { id: 'curve',    icon: 'curve',    label: 'Curva',       short: 'Curva',   title: 'Flecha curva' },
  { id: 'line',     icon: 'line',     label: 'Flecha',      short: 'Flecha',  title: 'Flecha recta' },
  { id: 'move',     icon: 'move',     label: 'Mover',       short: 'Mover',   title: 'Mover fichas, conos y trazos' },
];

const LEFT_PHASES = [
  { id: 'T-DF', label: 'T-DF', color: '#ec4899' },
  { id: 'DEF',  label: 'DEF',  color: '#ef4444' },
  { id: 'T-OF', label: 'T-OF', color: '#f97316' },
  { id: 'ATA',  label: 'ATA',  color: '#38bdf8' },
  { id: 'SAL',  label: 'SAL',  color: '#eab308' },
  { id: 'ABP',  label: 'ABP',  color: '#22c55e' },
];

const RIGHT_OVERLAYS = [
  { key: 'roles', label: 'Roles' },
  { key: 'names', label: 'Nombres' },
  { key: 'block', label: 'Red' },
  { key: 'press', label: 'Presión' },
  { key: 'lanes', label: 'Carriles' },
];

const TRAINING_OVERLAYS = [
  { key: 'roles', label: 'Roles' },
  { key: 'names', label: 'Nombres' },
  { key: 'lanes', label: 'Carriles' },
];

export function renderLeftRail(container, store) {
  const { state } = store;
  if (state.ui.explainMode) {
    container.innerHTML = '';
    return;
  }

  const isTraining = Boolean(store.isTrainingMode?.());
  const activeTool = state.tool.active;
  const ov = state.overlays;
  const locked = Boolean(state.ui.screenLocked);
  const notesOpen = Boolean(state.ui.notesOpen);
  const showLabels = Boolean(state.ui.showRailLabels);
  const toolsList = isTraining ? TRAINING_DRAW_TOOLS : LEFT_DRAW_TOOLS;

  const toolButtons = toolsList.map(
    (t) => `
      <button
        type="button"
        class="rail-tool-btn ${showLabels ? 'has-label' : 'is-icon-only'} ${activeTool === t.id ? 'is-active' : ''}"
        data-action="tool:${t.id}"
        title="${t.title}"
        aria-label="${t.label}"
        ${locked ? 'disabled' : ''}
      >
        ${icon(t.icon, 'rail-ico rail-ico-tool')}
        ${showLabels ? `<span class="rail-btn-label">${t.short}</span>` : ''}
      </button>
    `
  ).join('');

  const open = Boolean(state.ui.leftRailOpen);
  container.setAttribute?.('aria-hidden', String(!open));

  if (isTraining) {
    container.innerHTML = `
      <div class="rail-stack rail-left-stack ${showLabels ? 'has-labels' : ''}">
        <div class="rail-group rail-top-group" role="group" aria-label="Cerrar herramientas">
          <button
            type="button"
            class="rail-tool-btn rail-close-btn ${showLabels ? 'has-label' : 'is-icon-only'}"
            data-action="railLeft:close"
            title="Ocultar herramientas"
            aria-label="Ocultar panel izquierdo"
          >
            ${icon('chevronLeft', 'rail-ico rail-ico-tool')}
            ${showLabels ? '<span class="rail-btn-label">Cerrar</span>' : ''}
          </button>
        </div>
        <div class="rail-group rail-draw-group" role="group" aria-label="Herramientas de entrenamiento">
          ${toolButtons}
        </div>
      </div>
    `;
    return;
  }

  const phaseTabs = LEFT_PHASES.map(
    (ph) => `
      <button
        type="button"
        class="rail-phase-tab ${ov.activeMoment === ph.id ? 'is-active' : ''}"
        style="--mc:${ph.color}"
        data-action="moment:${ph.id}"
        title="Fase ${ph.label}"
      >
        <span>${ph.label}</span>
      </button>
    `
  ).join('');

  container.innerHTML = `
    <div class="rail-stack rail-left-stack ${showLabels ? 'has-labels' : ''}">
      <!-- Cerrar cajón izquierdo + Notas (180°), normalizados al tamaño de la barra de flechas -->
      <div class="rail-group rail-top-group" role="group" aria-label="Cerrar y notas">
        <button
          type="button"
          class="rail-tool-btn rail-close-btn ${showLabels ? 'has-label' : 'is-icon-only'}"
          data-action="railLeft:close"
          title="Ocultar herramientas (o desliza a la izquierda)"
          aria-label="Ocultar panel izquierdo"
        >
          ${icon('chevronLeft', 'rail-ico rail-ico-tool')}
          ${showLabels ? '<span class="rail-btn-label">Cerrar</span>' : ''}
        </button>

        <button
          type="button"
          class="rail-tool-btn rail-note-btn ${showLabels ? 'has-label' : 'is-icon-only'} ${notesOpen ? 'is-active' : ''}"
          data-action="notes:toggle"
          title="Notas de la parte (giradas 180° para el entrenador)"
          aria-label="Notas de la parte"
          aria-expanded="${notesOpen}"
        >
          ${icon('notebook', 'rail-ico rail-ico-tool')}
          ${showLabels ? '<span class="rail-btn-label">Notas</span>' : ''}
        </button>
      </div>

      <!-- 2. Anotaciones rápidas -->
      <div class="rail-group rail-draw-group" role="group" aria-label="Anotaciones rápidas">
        ${toolButtons}
      </div>

      <!-- 3. Ayudas gráficas de fases -->
      <div class="rail-tabs-wrap rail-phases" role="group" aria-label="Fases tácticas">
        ${phaseTabs}
        <button
          type="button"
          class="rail-phase-tab is-header ${ov.activeMoment ? 'has-active' : ''}"
          data-action="overlay:clearFocus"
          title="Limpiar fase y capas activas"
        >
          <span>FASE</span>
        </button>
      </div>
    </div>
  `;
}

export function renderRightRail(container, store) {
  const { state } = store;
  if (state.ui.explainMode) {
    container.innerHTML = '';
    return;
  }

  const isTraining = Boolean(store.isTrainingMode?.());
  const ov = state.overlays;
  const open = Boolean(state.ui.rightRailOpen);
  const showLabels = Boolean(state.ui.showRailLabels);
  container.setAttribute?.('aria-hidden', String(!open));

  if (isTraining) {
    const trOverlays = TRAINING_OVERLAYS.map(
      (o) => `
        <button
          type="button"
          class="rail-overlay-tab ${ov[o.key] ? 'is-active' : ''}"
          data-action="overlay:${o.key}"
          title="Mostrar/ocultar ${o.label}"
          aria-label="Capa ${o.label}"
        >
          <span>${o.label}</span>
        </button>
      `
    ).join('');

    container.innerHTML = `
      <div class="rail-stack rail-right-stack ${showLabels ? 'has-labels' : ''}">
        <div class="rail-group rail-top-group" role="group" aria-label="Cerrar panel derecho">
          <button
            type="button"
            class="rail-tool-btn rail-close-btn ${showLabels ? 'has-label' : 'is-icon-only'}"
            data-action="railRight:close"
            title="Ocultar panel derecho"
            aria-label="Ocultar panel derecho"
          >
            ${icon('chevronRight', 'rail-ico rail-ico-tool')}
            ${showLabels ? '<span class="rail-btn-label">Cerrar</span>' : ''}
          </button>
        </div>

        <div class="rail-group rail-config-pill" role="group" aria-label="Edición de pizarra de entreno">
          <button
            type="button"
            class="rail-tool-btn ${showLabels ? 'has-label' : 'is-icon-only'}"
            data-action="history:undo"
            ${store.canUndo() ? '' : 'disabled'}
            title="Deshacer"
            aria-label="Deshacer"
          >
            ${icon('undo', 'rail-ico rail-ico-tool')}
            ${showLabels ? '<span class="rail-btn-label">Deshacer</span>' : ''}
          </button>
          <button
            type="button"
            class="rail-tool-btn ${showLabels ? 'has-label' : 'is-icon-only'}"
            data-action="history:redo"
            ${store.canRedo() ? '' : 'disabled'}
            title="Rehacer"
            aria-label="Rehacer"
          >
            ${icon('redo', 'rail-ico rail-ico-tool')}
            ${showLabels ? '<span class="rail-btn-label">Rehacer</span>' : ''}
          </button>
          <button
            type="button"
            class="rail-tool-btn ${showLabels ? 'has-label' : 'is-icon-only'} is-clear-board"
            data-action="board:clearAll"
            title="Limpiar trazos, zonas y conos de esta tarea"
            aria-label="Limpiar pizarra de entreno"
          >
            ${icon('eraser', 'rail-ico rail-ico-tool')}
            ${showLabels ? '<span class="rail-btn-label">Limpiar</span>' : ''}
          </button>
        </div>

        <div class="rail-tabs-wrap rail-overlays" role="group" aria-label="Ayudas visuales de práctica">
          ${trOverlays}
          <button
            type="button"
            class="rail-overlay-tab is-zoom-tab ${state.ui.pitchZoom && state.ui.pitchZoom !== 'full' ? 'is-active' : ''}"
            data-action="pitch:cycleZoom"
            title="Zoom medio campo (Completo / ½ Ataque / ½ Defensa)"
            aria-label="Zoom medio campo"
          >
            <span>${state.ui.pitchZoom === 'attack' ? '½ AT' : state.ui.pitchZoom === 'defense' ? '½ DF' : '½'}</span>
          </button>
        </div>
      </div>
    `;
    return;
  }

  const summary = store.getRightRailAlertSummary
    ? store.getRightRailAlertSummary()
    : { alertCount: 0, hasCritical: false, hasSuggestion: false };
  const { alertCount, hasCritical, hasSuggestion } = summary;

  const overlayTabs = RIGHT_OVERLAYS.map(
    (o) => `
      <button
        type="button"
        class="rail-overlay-tab ${ov[o.key] ? 'is-active' : ''}"
        data-action="overlay:${o.key}"
        title="Mostrar/ocultar ${o.label}"
        aria-label="Capa ${o.label}"
      >
        <span>${o.label}</span>
      </button>
    `
  ).join('');

  container.innerHTML = `
    <div class="rail-stack rail-right-stack ${showLabels ? 'has-labels' : ''}">
      <!-- Cerrar cajón derecho (normalizado al mismo tamaño que el rail izquierdo) -->
      <div class="rail-group rail-top-group" role="group" aria-label="Cerrar panel derecho">
        <button
          type="button"
          class="rail-tool-btn rail-close-btn ${showLabels ? 'has-label' : 'is-icon-only'}"
          data-action="railRight:close"
          title="Ocultar panel derecho (o desliza a la derecha)"
          aria-label="Ocultar panel derecho"
        >
          ${icon('chevronRight', 'rail-ico rail-ico-tool')}
          ${showLabels ? '<span class="rail-btn-label">Cerrar</span>' : ''}
        </button>
      </div>

      <!-- 1. Bloque principales (iconos SVG nítidos y coherentes con barra de flechas) -->
      <div class="rail-group rail-primary-icons" role="group" aria-label="Asistente, jugadas y plantilla">
        <button
          type="button"
          class="rail-tool-btn ${showLabels ? 'has-label' : 'is-icon-only'} rail-assistant-icon ${state.ui.activeDrawer === 'assistant' ? 'is-active' : ''} ${hasCritical ? 'has-critical' : hasSuggestion ? 'has-suggestion' : alertCount > 0 ? 'has-alerts' : ''}"
          data-action="drawer:assistant"
          title="Asistente táctico, sugerencias y telemetría${hasCritical ? ' (alerta crítica)' : ''}"
          aria-label="Asistente táctico"
        >
          ${icon('assistant', 'rail-ico rail-ico-tool')}
          ${showLabels ? '<span class="rail-btn-label">Asistente</span>' : ''}
          ${alertCount > 0 ? `<span class="rail-badge ${hasCritical ? 'is-critical' : ''}">${alertCount}</span>` : ''}
        </button>

        <button
          type="button"
          class="rail-tool-btn ${showLabels ? 'has-label' : 'is-icon-only'} ${state.ui.activeDrawer === 'playbook' ? 'is-active' : ''}"
          data-action="drawer:playbook"
          title="Biblioteca conceptual de jugadas"
          aria-label="Jugadas"
        >
          ${icon('playbook', 'rail-ico rail-ico-tool')}
          ${showLabels ? '<span class="rail-btn-label">Jugadas</span>' : ''}
        </button>

        <button
          type="button"
          class="rail-tool-btn ${showLabels ? 'has-label' : 'is-icon-only'} ${state.ui.activeDrawer === 'players' ? 'is-active' : ''}"
          data-action="drawer:players"
          title="Plantilla completa y edición (posiciones, habilidades 1–5, JSON)"
          aria-label="Jugadores"
        >
          ${icon('squad', 'rail-ico rail-ico-tool')}
          ${showLabels ? '<span class="rail-btn-label">Jugadores</span>' : ''}
        </button>
      </div>

      <!-- 2. Configuraciones y edición (misma dimensión y diseño que la barra de flechas) -->
      <div class="rail-group rail-config-pill" role="group" aria-label="Edición y configuración">
        <button
          type="button"
          class="rail-tool-btn ${showLabels ? 'has-label' : 'is-icon-only'}"
          data-action="history:undo"
          ${store.canUndo() ? '' : 'disabled'}
          title="Deshacer"
          aria-label="Deshacer"
        >
          ${icon('undo', 'rail-ico rail-ico-tool')}
          ${showLabels ? '<span class="rail-btn-label">Deshacer</span>' : ''}
        </button>
        <button
          type="button"
          class="rail-tool-btn ${showLabels ? 'has-label' : 'is-icon-only'}"
          data-action="history:redo"
          ${store.canRedo() ? '' : 'disabled'}
          title="Rehacer"
          aria-label="Rehacer"
        >
          ${icon('redo', 'rail-ico rail-ico-tool')}
          ${showLabels ? '<span class="rail-btn-label">Rehacer</span>' : ''}
        </button>
        <button
          type="button"
          class="rail-tool-btn ${showLabels ? 'has-label' : 'is-icon-only'} is-clear-board"
          data-action="board:clearAll"
          title="Limpiar pizarra (quita flechas, zonas, fases, carriles y rival; deja solo locales)"
          aria-label="Limpiar pizarra"
        >
          ${icon('eraser', 'rail-ico rail-ico-tool')}
          ${showLabels ? '<span class="rail-btn-label">Limpiar</span>' : ''}
        </button>
        <button
          type="button"
          class="rail-tool-btn ${showLabels ? 'has-label' : 'is-icon-only'}"
          data-action="rival:flip"
          title="Intercambiar / voltear orientación rival"
          aria-label="Intercambiar orientación rival"
        >
          ${icon('swapV', 'rail-ico rail-ico-tool')}
          ${showLabels ? '<span class="rail-btn-label">Voltear</span>' : ''}
        </button>
        <button
          type="button"
          class="rail-tool-btn ${showLabels ? 'has-label' : 'is-icon-only'}"
          data-action="mode:config"
          title="Ajustes (Nuevo Partido, Ayuda, Test 90s, Rival, JSON)"
          aria-label="Ajustes"
        >
          ${icon('gear', 'rail-ico rail-ico-tool')}
          ${showLabels ? '<span class="rail-btn-label">Ajustes</span>' : ''}
        </button>
      </div>

      <!-- 3. Ayudas gráficas sobre el campo + Zoom medio campo -->
      <div class="rail-tabs-wrap rail-overlays" role="group" aria-label="Ayudas gráficas">
        ${overlayTabs}
        <button
          type="button"
          class="rail-overlay-tab is-zoom-tab ${state.ui.pitchZoom && state.ui.pitchZoom !== 'full' ? 'is-active' : ''}"
          data-action="pitch:cycleZoom"
          title="Zoom medio campo (Completo / ½ Ataque / ½ Defensa)"
          aria-label="Zoom medio campo"
        >
          <span>${state.ui.pitchZoom === 'attack' ? '½ AT' : state.ui.pitchZoom === 'defense' ? '½ DF' : '½'}</span>
        </button>
      </div>
    </div>
  `;
}

/**
 * Tirador discreto en el borde derecho (abre por toque o swipe desde el borde).
 * Muestra indicador crítico si hay tarjeta azul, lesión o fin de parte pendiente.
 */
export function renderRightEdgeHandle(container, store) {
  if (!container) return;
  const { state } = store;
  const hideHandle =
    Boolean(state.ui.explainMode) ||
    Boolean(state.ui.rightRailOpen) ||
    Boolean(state.ui.activeDrawer) ||
    Boolean(state.ui.setupWizard) ||
    Boolean(state.ui.gestureGuideOpen) ||
    Boolean(state.ui.partsOverviewOpen) ||
    Boolean(state.ui.partsQuickOpen) ||
    Boolean(state.ui.lockerBriefingOpen) ||
    Boolean(state.ui.trainingOpen) ||
    Boolean(state.ui.launchPickerOpen) ||
    Boolean(store.isBlockingStageScreenOpen?.()) ||
    state.mode === 'config';

  if (hideHandle) {
    container.innerHTML = '';
    return;
  }

  const summary = store.getRightRailAlertSummary
    ? store.getRightRailAlertSummary()
    : { alertCount: 0, hasCritical: false, hasSuggestion: false, criticalLabel: '' };
  const { alertCount, hasCritical, hasSuggestion, criticalLabel } = summary;
  const dotCls = hasCritical ? 'is-critical' : hasSuggestion ? 'is-suggestion' : alertCount > 0 ? 'is-alerts' : '';
  const tip = hasCritical
    ? `Abrir panel derecho — Alerta crítica: ${criticalLabel || 'pendiente'}`
    : alertCount > 0
      ? `Abrir panel derecho (${alertCount} aviso${alertCount > 1 ? 's' : ''}) — o desliza desde el borde`
      : 'Abrir panel derecho (Asistente, Jugadas, Jugadores) — o desliza desde el borde';

  container.innerHTML = `
    <button
      id="rail-right-handle-btn"
      type="button"
      class="rail-right-handle ${dotCls}"
      data-action="railRight:open"
      title="${tip.replace(/"/g, '&quot;')}"
      aria-label="${hasCritical ? 'Abrir panel derecho (alerta crítica)' : 'Abrir panel derecho'}"
    >
      <span class="edge-handle-pill"></span>
      ${hasCritical ? '<span class="edge-critical-dot" aria-hidden="true"></span>' : alertCount > 0 ? '<span class="edge-alert-dot" aria-hidden="true"></span>' : ''}
    </button>
  `;
}

export function updateRightEdgeHandleOnly(store) {
  const slot = document.getElementById('rail-right-handle');
  if (!slot) return;
  renderRightEdgeHandle(slot, store);
}

/**
 * Tirador discreto en el borde izquierdo (abre por toque o swipe desde el borde).
 * Muestra un punto discreto si la pantalla está bloqueada (rojo) o hay herramienta de dibujo activa (ámbar).
 */
export function renderLeftEdgeHandle(container, store) {
  if (!container) return;
  const { state } = store;
  const hideHandle =
    Boolean(state.ui.explainMode) ||
    Boolean(state.ui.leftRailOpen) ||
    Boolean(state.ui.activeDrawer) ||
    Boolean(state.ui.setupWizard) ||
    Boolean(state.ui.gestureGuideOpen) ||
    Boolean(state.ui.partsOverviewOpen) ||
    Boolean(state.ui.partsQuickOpen) ||
    Boolean(state.ui.lockerBriefingOpen) ||
    Boolean(state.ui.trainingOpen) ||
    Boolean(state.ui.launchPickerOpen) ||
    Boolean(store.isBlockingStageScreenOpen?.()) ||
    state.mode === 'config';

  if (hideHandle) {
    container.innerHTML = '';
    return;
  }

  const locked = Boolean(state.ui.screenLocked);
  const activeTool = state.tool?.active || 'move';
  const isDrawing = !locked && activeTool !== 'move';
  const toolMeta = LEFT_DRAW_TOOLS.find((t) => t.id === activeTool);
  const cls = locked ? 'is-locked' : isDrawing ? 'is-drawing' : '';
  const tip = locked
    ? 'Abrir herramientas — Pantalla bloqueada (pulsa para desbloquear)'
    : isDrawing
      ? `Abrir herramientas — Activa: ${toolMeta?.label || activeTool} (o desliza desde el borde)`
      : 'Abrir herramientas y fases (o desliza desde el borde izquierdo)';

  container.innerHTML = `
    <button
      id="rail-left-handle-btn"
      type="button"
      class="rail-left-handle ${cls}"
      data-action="railLeft:open"
      title="${tip.replace(/"/g, '&quot;')}"
      aria-label="${locked ? 'Abrir herramientas (pantalla bloqueada)' : 'Abrir herramientas'}"
    >
      <span class="edge-handle-pill"></span>
      ${locked ? '<span class="edge-critical-dot is-left" aria-hidden="true"></span>' : isDrawing ? '<span class="edge-alert-dot is-left" aria-hidden="true"></span>' : ''}
    </button>
  `;
}


