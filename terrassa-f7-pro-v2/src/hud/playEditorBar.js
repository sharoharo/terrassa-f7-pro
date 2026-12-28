/**
 * Barra contextual flotante dentro de #pitch-stage (v2.5):
 *  1) Editor visual multi-paso cuando `ui.editingPlayId` está activo
 *  2) Selector rápido de etiqueta/forma cuando la herramienta `Zona` está activa
 *  3) Chip compacto de jugada activa con `Re-adaptar a los 7` y `Editar`
 */

import { escapeHtml } from '../utils/ids.js';
import { icon } from './icons.js';

const ZONE_LABELS = ['2×1', 'Espacio', 'Presión', 'ABP', 'Remate', ''];

export function renderPlayEditorBar(container, store) {
  const { state } = store;
  if (!container) return;

  if (state.ui.explainMode || state.mode === 'config') {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  // 1) Multi-step Play Editor mode (highest priority)
  if (state.ui.editingPlayId) {
    const play = state.playbook.find((p) => p.id === state.ui.editingPlayId);
    if (!play) {
      container.hidden = true;
      container.innerHTML = '';
      return;
    }
    const total = Math.max(1, play.steps?.length || 1);
    const idx = Math.max(0, Math.min(state.ui.editingPlayStep || 0, total - 1));
    container.hidden = false;
    container.className = 'play-editor-bar is-editing';
    container.innerHTML = `
      <span class="pe-tag">EDIT</span>
      <strong class="pe-code">${escapeHtml(play.code)}</strong>
      <div class="pe-steps">
        <button type="button" class="pe-btn-xs" data-action="pe:prevStep" ${total > 1 ? '' : 'disabled'} title="Paso anterior">◀</button>
        <span class="pe-step-num">${idx + 1}/${total}</span>
        <button type="button" class="pe-btn-xs" data-action="pe:nextStep" ${total > 1 ? '' : 'disabled'} title="Paso siguiente">▶</button>
      </div>
      <button type="button" class="pe-btn is-save" data-action="pe:saveStep" title="Guardar estado actual del campo en este paso">Guardar paso</button>
      <button type="button" class="pe-btn" data-action="pe:addStep" title="Añadir nuevo fotograma a partir del campo actual">+ Paso</button>
      ${total > 1 ? '<button type="button" class="pe-btn is-danger" data-action="pe:delStep" title="Eliminar este paso">−</button>' : ''}
      <button type="button" class="pe-btn" data-action="pe:testAnim" title="Reproducir animación">▶</button>
      <button type="button" class="pe-btn is-done" data-action="pe:done">Listo</button>
    `;
    return;
  }

  // 2) Zone drawing tool options strip
  if (state.tool.active === 'zone') {
    const curLabel = state.ui.zoneLabel ?? '2×1';
    const curShape = state.ui.zoneShape || 'rect';
    const zonesCount = store.getActiveBoard().zones?.length || 0;
    const lblBtns = ZONE_LABELS.map(
      (lbl) => `<button type="button" class="pe-chip ${curLabel === lbl ? 'is-active' : ''}" data-action="zone:label:${lbl}">${lbl || 'Sin texto'}</button>`
    ).join('');
    container.hidden = false;
    container.className = 'play-editor-bar is-zone';
    container.innerHTML = `
      <span class="pe-tag is-zone-tag">ZONA</span>
      <span class="pe-hint">Arrastra:</span>
      <div class="pe-chips">${lblBtns}</div>
      <button type="button" class="pe-btn" data-action="zone:toggleShape">${curShape === 'ellipse' ? 'Óvalo' : 'Rect.'}</button>
      ${zonesCount ? `<button type="button" class="pe-btn is-danger" data-action="zone:clear">Limpiar (${zonesCount})</button>` : ''}
      <button type="button" class="pe-btn is-done" data-action="tool:move">OK</button>
    `;
    return;
  }

  // 3) Active loaded play briefing strip with 1-tap Re-adapt to current 7 starters
  if (state.ui.activePlaybookId) {
    const play = state.playbook.find((p) => p.id === state.ui.activePlaybookId);
    if (!play) {
      container.hidden = true;
      container.innerHTML = '';
      return;
    }
    const total = play.steps?.length || 1;
    const idx = Math.max(0, Math.min(state.ui.activeStepIndex || 0, total - 1));
    container.hidden = false;
    container.className = 'play-editor-bar is-active-play';
    container.innerHTML = `
      <strong class="pe-code">${escapeHtml(play.code)}</strong>
      <span class="pe-step-num">${idx + 1}/${total}</span>
      ${total > 1 ? `<button type="button" class="pe-btn-xs" data-action="step:prev">◀</button><button type="button" class="pe-btn-xs" data-action="step:next">▶</button>` : ''}
      <button type="button" class="pe-btn is-adapt" data-action="play:readapt" title="Re-asignar roles automáticamente a los 7 titulares en el campo">↻ Adaptar 7</button>
      <button type="button" class="pe-btn" data-action="play:edit:${play.id}">Editar</button>
      <button type="button" class="pe-btn-xs" data-action="play:clearActive" title="Ocultar barra">${icon('close', 'hud-ico-xs')}</button>
    `;
    return;
  }

  container.hidden = true;
  container.innerHTML = '';
}
