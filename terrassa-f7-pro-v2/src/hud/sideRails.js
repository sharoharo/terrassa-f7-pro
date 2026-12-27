/**
 * Rails externos laterales (izquierdo y derecho) — Terrassa F7 Pro v2.2.
 * Viven en columnas propias del CSS Grid fuera de la celda del campo:
 * NUNCA tapan líneas ni fichas del terreno de juego.
 *
 * Rail Izquierdo (arriba → abajo):
 *   1. Notas de la parte (icono libreta) → despliega panel girado 180°
 *   2. Anotaciones rápidas: Libre, Discont., Curva, Flecha, Mover
 *   3. Bloque audio y bloqueo: Mic/Ayuda voz, Bloqueo audio (Off/Alertas/Todo), Bloqueo pantalla (candado rojo)
 *   4. Ayudas gráficas fases: T-DF, DEF, T-OF, ATA, SAL, ABP, FASE
 *
 * Rail Derecho (arriba → abajo):
 *   1. Bloque vertical ASSISTANT (alertas, normativa, estrategia)
 *   2. Biblioteca conceptual (Jugadas) + Menú completo de plantilla (Jugadores)
 *   3. Configuraciones y edición: Deshacer, Rehacer, Intercambiar/Rotar, Ajustes
 *   4. Ayudas gráficas sobre el campo: Nombres, Red, Presión, Carriles
 */

import { icon } from './icons.js';

const LEFT_DRAW_TOOLS = [
  { id: 'freehand', icon: 'freehand', label: 'Libre' },
  { id: 'dashed',   icon: 'dashed',   label: 'Discont.' },
  { id: 'curve',    icon: 'curve',    label: 'Curva' },
  { id: 'line',     icon: 'line',     label: 'Flecha' },
  { id: 'move',     icon: 'move',     label: 'Mover' },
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
  { key: 'names', label: 'Nombres' },
  { key: 'block', label: 'Red' },
  { key: 'press', label: 'Presión' },
  { key: 'lanes', label: 'Carriles' },
];

const VOICE_TITLE = {
  off: 'Audio silenciado (Off)',
  alerts: 'Audio: solo alertas',
  all: 'Audio: todo activo',
};

export function renderLeftRail(container, store) {
  const { state } = store;
  if (state.ui.explainMode) {
    container.innerHTML = '';
    return;
  }

  const activeTool = state.tool.active;
  const ov = state.overlays;
  const voiceMode = state.voice.mode || 'alerts';
  const locked = Boolean(state.ui.screenLocked);
  const notesOpen = Boolean(state.ui.notesOpen);

  const toolButtons = LEFT_DRAW_TOOLS.map(
    (t) => `
      <button
        type="button"
        class="rail-tool-btn ${activeTool === t.id ? 'is-active' : ''}"
        data-action="tool:${t.id}"
        title="${t.label}"
        aria-label="${t.label}"
        ${locked ? 'disabled' : ''}
      >
        ${icon(t.icon, 'rail-ico')}
        <span class="rail-vlabel">${t.label}</span>
      </button>
    `
  ).join('');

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
    <div class="rail-stack">
      <!-- 1. Notas de la parte (despliega nota girada 180°) -->
      <button
        type="button"
        class="rail-note-btn ${notesOpen ? 'is-active' : ''}"
        data-action="notes:toggle"
        title="Notas de la parte (giradas 180° para el entrenador)"
        aria-label="Notas de la parte"
        aria-expanded="${notesOpen}"
      >
        ${icon('notebook', 'rail-ico')}
      </button>

      <!-- 2. Anotaciones rápidas -->
      <div class="rail-group rail-draw-group" role="group" aria-label="Anotaciones rápidas">
        ${toolButtons}
      </div>

      <!-- 3. Audio y bloqueo de pantalla -->
      <div class="rail-group rail-audio-group" role="group" aria-label="Audio y bloqueo">
        <button
          type="button"
          class="rail-circle-btn mic-btn ${state.voice.listening ? 'is-listening' : ''}"
          data-action="voice:mic"
          title="Hablar comando (push-to-talk)"
          aria-label="Comando de voz"
        >
          ${icon('mic', 'rail-ico-sm')}
        </button>
        <button
          type="button"
          class="rail-mini-help"
          data-action="drawer:voiceHelp"
          title="Ayuda de comandos de voz"
          aria-label="Ayuda de comandos de voz"
        >?</button>
        <button
          type="button"
          class="rail-circle-btn voice-state-${voiceMode}"
          data-action="voice:cycle"
          title="${VOICE_TITLE[voiceMode]} — pulsa para cambiar"
          aria-label="Bloqueo de audio"
        >
          ${icon(voiceMode === 'off' ? 'volumeOff' : 'volume', 'rail-ico-sm')}
          <span class="voice-dot dot-${voiceMode}"></span>
        </button>
        <button
          type="button"
          class="rail-lock-btn ${locked ? 'is-locked' : ''}"
          data-action="screen:toggleLock"
          title="${locked ? 'Desbloquear pantalla' : 'Bloquear pantalla (anti-arrastre)'}"
          aria-label="${locked ? 'Desbloquear pantalla' : 'Bloquear pantalla'}"
        >
          ${icon(locked ? 'lock' : 'unlock', 'rail-ico-sm')}
        </button>
      </div>

      <!-- 4. Ayudas gráficas de fases -->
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

  const ov = state.overlays;
  const warningsCount = store.getWarnings().length;
  const activePart = store.getCurrentPart();
  const pendingCount = activePart?.pendingSubs?.length || 0;
  const periodAlert = state.ui.periodAlert;
  const periodAlertCount = periodAlert ? 1 : 0;
  const alertCount = warningsCount + pendingCount + periodAlertCount;
  const isCriticalPeriod = periodAlert?.type === 'PERIOD_ENDED';

  const overlayTabs = RIGHT_OVERLAYS.map(
    (o) => `
      <button
        type="button"
        class="rail-overlay-tab ${ov[o.key] ? 'is-active' : ''}"
        data-action="overlay:${o.key}"
        title="Mostrar/ocultar ${o.label}"
      >
        <span>${o.label}</span>
      </button>
    `
  ).join('');

  container.innerHTML = `
    <div class="rail-stack">
      <!-- 1. Bloque ASSISTANT -->
      <button
        type="button"
        class="rail-assistant-btn ${state.ui.activeDrawer === 'assistant' ? 'is-active' : ''} ${alertCount > 0 ? 'has-alerts' : ''} ${isCriticalPeriod ? 'is-critical-alert' : ''}"
        data-action="drawer:assistant"
        title="Asistente táctico y normativa F7"
        aria-label="Assistant"
      >
        <span class="assistant-vertical">ASSISTANT</span>
        ${alertCount > 0 ? `<span class="rail-badge">${alertCount}</span>` : ''}
      </button>

      <!-- 2. Biblioteca conceptual (Jugadas) + Menú de jugadores (Jugadores) -->
      <div class="rail-pair">
        <button
          type="button"
          class="rail-big-tab ${state.ui.activeDrawer === 'playbook' ? 'is-active' : ''}"
          data-action="drawer:playbook"
          title="Biblioteca conceptual de jugadas"
          aria-label="Jugadas"
        >
          ${icon('book', 'rail-ico-sm')}
          <span class="rail-vlabel">Jugadas</span>
        </button>
        <button
          type="button"
          class="rail-big-tab ${state.ui.activeDrawer === 'players' ? 'is-active' : ''}"
          data-action="drawer:players"
          title="Menú completo de jugadores (partes, minutos, posiciones, sanciones)"
          aria-label="Jugadores"
        >
          ${icon('users', 'rail-ico-sm')}
          <span class="rail-vlabel">Jugadores</span>
        </button>
      </div>

      <!-- 3. Configuraciones y edición -->
      <div class="rail-group rail-config-pill" role="group" aria-label="Edición y configuración">
        <button
          type="button"
          class="rail-circle-btn"
          data-action="history:undo"
          ${store.canUndo() ? '' : 'disabled'}
          title="Deshacer"
          aria-label="Deshacer"
        >
          ${icon('undo', 'rail-ico-sm')}
        </button>
        <button
          type="button"
          class="rail-circle-btn"
          data-action="history:redo"
          ${store.canRedo() ? '' : 'disabled'}
          title="Rehacer"
          aria-label="Rehacer"
        >
          ${icon('redo', 'rail-ico-sm')}
        </button>
        <button
          type="button"
          class="rail-circle-btn"
          data-action="rival:flip"
          title="Intercambiar / voltear orientación rival"
          aria-label="Intercambiar orientación rival"
        >
          ${icon('swapV', 'rail-ico-sm')}
        </button>
        <button
          type="button"
          class="rail-circle-btn"
          data-action="mode:config"
          title="Ajustes (plantilla, normativa F7, JSON)"
          aria-label="Ajustes"
        >
          ${icon('gear', 'rail-ico-sm')}
        </button>
      </div>

      <!-- 4. Ayudas gráficas sobre el campo -->
      <div class="rail-tabs-wrap rail-overlays" role="group" aria-label="Ayudas gráficas">
        ${overlayTabs}
      </div>
    </div>
  `;
}
