/**
 * Barra contextual flotante dentro de #pitch-stage (v2.5):
 *  1) Editor visual multi-paso cuando `ui.editingPlayId` está activo
 *  2) Selector rápido de etiqueta/forma cuando la herramienta `Zona` está activa
 *  3) Chip compacto de jugada activa con `Re-adaptar a los 7` y `Editar`
 */

import { escapeHtml } from '../utils/ids.js';
import { getPlayExplanation, mirrorSpanishSideText } from '../engines/playbookEngine.js';
import { icon } from './icons.js';

const ZONE_LABELS = ['2×1', 'Espacio', 'Presión', 'ABP', 'Remate', ''];

export function renderPlayEditorBar(container, store) {
  const { state } = store;
  if (!container) return;

  if (store.isTrainingMode?.() || state.ui.explainMode || state.mode === 'config') {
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
      <span class="pe-tag ico-inline">${icon('edit', 'hud-ico-2xs')}<span>EDIT</span></span>
      <strong class="pe-code">${escapeHtml(play.code)}</strong>
      <div class="pe-steps">
        <button type="button" class="pe-btn-xs" data-action="pe:prevStep" ${total > 1 ? '' : 'disabled'} title="Paso anterior" aria-label="Paso anterior">${icon('prev', 'hud-ico-xs')}</button>
        <span class="pe-step-num">${idx + 1}/${total}</span>
        <button type="button" class="pe-btn-xs" data-action="pe:nextStep" ${total > 1 ? '' : 'disabled'} title="Paso siguiente" aria-label="Paso siguiente">${icon('next', 'hud-ico-xs')}</button>
      </div>
      <button type="button" class="pe-btn-xs ${state.ui.activePlayMirrored ? 'is-active' : ''}" data-action="play:mirror" title="Espejo izquierda ↔ derecha" aria-label="Espejo">${icon('flip', 'hud-ico-xs')}</button>
      <button type="button" class="pe-btn is-save" data-action="pe:saveStep" title="Guardar estado actual del campo en este paso" aria-label="Guardar paso">${icon('save', 'hud-ico-xs')}<span class="pe-lbl-hide-xs">Guardar</span></button>
      <button type="button" class="pe-btn" data-action="pe:addStep" title="Añadir nuevo fotograma a partir del campo actual" aria-label="Añadir paso">${icon('plus', 'hud-ico-xs')}<span class="pe-lbl-hide-xs">Paso</span></button>
      ${total > 1 ? `<button type="button" class="pe-btn is-danger" data-action="pe:delStep" title="Eliminar este paso" aria-label="Eliminar paso">${icon('minus', 'hud-ico-xs')}</button>` : ''}
      <button type="button" class="pe-btn" data-action="pe:testAnim" title="Reproducir animación" aria-label="Reproducir animación">${icon('play', 'hud-ico-xs')}</button>
      <button type="button" class="pe-btn is-done" data-action="pe:done" title="Terminar edición" aria-label="Listo">${icon('check', 'hud-ico-xs')}</button>
    `;
    return;
  }

  // 2) Zone drawing tool options strip
  if (state.tool.active === 'zone') {
    const curLabel = state.ui.zoneLabel ?? '2×1';
    const curShape = state.ui.zoneShape || 'rect';
    const zonesCount = store.getActiveBoard().zones?.length || 0;
    const lblBtns = ZONE_LABELS.map(
      (lbl) => `<button type="button" class="pe-chip ${curLabel === lbl ? 'is-active' : ''}" data-action="zone:label:${lbl}">${lbl || 'Libre'}</button>`
    ).join('');
    container.hidden = false;
    container.className = 'play-editor-bar is-zone';
    container.innerHTML = `
      <span class="pe-tag is-zone-tag ico-inline">${icon('grid', 'hud-ico-2xs')}<span>ZONA</span></span>
      <div class="pe-chips">${lblBtns}</div>
      <button type="button" class="pe-btn" data-action="zone:toggleShape" title="Cambiar forma">${curShape === 'ellipse' ? 'Óvalo' : 'Rect.'}</button>
      ${zonesCount ? `<button type="button" class="pe-btn is-danger ico-inline" data-action="zone:clear" title="Borrar zonas" aria-label="Limpiar zonas">${icon('eraser', 'hud-ico-xs')}<span>${zonesCount}</span></button>` : ''}
      <button type="button" class="pe-btn is-done" data-action="tool:move" title="Listo" aria-label="OK">${icon('check', 'hud-ico-xs')}</button>
    `;
    return;
  }

  // 3) Active loaded play briefing strip with Playback (Play/Loop/Speed), Mirror, Read Aloud, Who-does-what Roles Card & Re-adapt
  if (state.ui.activePlaybookId) {
    const play = state.playbook.find((p) => p.id === state.ui.activePlaybookId);
    if (!play) {
      container.hidden = true;
      container.innerHTML = '';
      return;
    }
    const total = play.steps?.length || 1;
    const idx = Math.max(0, Math.min(state.ui.activeStepIndex || 0, total - 1));
    const isPlaying = Boolean(state.ui.playAnimPlaying);
    const isLoop = Boolean(state.ui.playAnimLoop);
    const speed = state.ui.playAnimSpeed === 0.7 ? 0.7 : 1;
    const isMirrored = Boolean(state.ui.activePlayMirrored);
    const isSpeaking = state.ui.speakingPlayId === play.id;
    const isGuided = Boolean(state.ui.guidedBriefingActive);
    const rolesOpen = Boolean(state.ui.activePlayRolesCardOpen);
    const assignments = state.ui.activePlayAssignments || [];
    const rawStepLabel = play.steps?.[idx]?.label || '';
    const stepLabel = isMirrored ? mirrorSpanishSideText(rawStepLabel) : rawStepLabel;
    const exp = getPlayExplanation(play, { mirrored: isMirrored });

    const rolesSheetHtml = rolesOpen
      ? `
        <div class="pe-roles-card" role="region" aria-label="Explicación y reparto de roles de esta jugada">
          <div class="pe-roles-head">
            <strong>${escapeHtml(play.title)}${isMirrored ? ' (⇄)' : ''}</strong>
            ${stepLabel ? `<span class="pe-roles-step">${escapeHtml(stepLabel)}</span>` : ''}
          </div>
          ${exp.goal ? `<p class="pe-roles-goal"><strong>Objetivo:</strong> ${escapeHtml(exp.goal)}</p>` : ''}
          ${exp.detail ? `<p class="pe-roles-desc">${escapeHtml(exp.detail)}</p>` : ''}
          ${exp.tip ? `<p class="pe-roles-cue"><strong>Clave:</strong> ${escapeHtml(exp.tip)}</p>` : ''}
          <div class="pe-roles-actions">
            <button type="button" class="pe-btn ${isGuided ? 'is-playing' : 'is-guided'} ico-inline" data-action="play:toggleGuided" title="${isGuided ? 'Detener charla guiada paso a paso' : 'Animar y narrar paso a paso iluminando protagonistas'}">
              ${icon(isGuided ? 'stop' : 'present', 'hud-ico-2xs')}<span>${isGuided ? 'Parar charla' : 'Charla guiada'}</span>
            </button>
            <button type="button" class="pe-btn ${isSpeaking ? 'is-playing' : 'is-speak'} ico-inline" data-action="play:speakActive" title="${isSpeaking ? 'Detener lectura en voz alta' : 'Leer explicación y reparto en voz alta'}">
              ${icon(isSpeaking ? 'stop' : 'volume', 'hud-ico-2xs')}<span>${isSpeaking ? 'Parar voz' : 'Leer jugada y roles'}</span>
            </button>
          </div>
          <div class="pe-roles-grid">
            ${assignments
              .map(
                (a) => `
                <button
                  type="button"
                  class="pe-role-item ${a.locked ? 'is-locked' : ''}"
                  data-action="play:toggleLock:${play.id}:${a.role}:${a.playerId || ''}"
                  title="${a.locked ? 'Rol fijado (toca para soltar)' : 'Toca para fijar a este jugador en este rol'}"
                >
                  <span class="pe-role-code">${escapeHtml(a.roleShort)}</span>
                  <span class="pe-role-player">${a.dorsal ? `#${a.dorsal} ` : ''}${escapeHtml(a.playerName || 'Libre')}</span>
                  <span class="pe-role-lock">${a.locked ? '🔒' : escapeHtml(a.reason || '')}</span>
                </button>
              `
              )
              .join('')}
          </div>
        </div>
      `
      : '';

    container.hidden = false;
    container.className = `play-editor-bar is-active-play ${rolesOpen ? 'has-roles-open' : ''} ${isGuided ? 'is-guided-live' : ''}`;
    container.innerHTML = `
      <div class="pe-main-row">
        <strong class="pe-code">${escapeHtml(play.code)}</strong>
        <span class="pe-step-num">${idx + 1}/${total}</span>
        ${
          total > 1
            ? `<button type="button" class="pe-btn-xs" data-action="step:prev" title="Paso anterior" aria-label="Paso anterior">${icon('prev', 'hud-ico-xs')}</button>
               <button type="button" class="pe-btn-xs ${isPlaying ? 'is-active is-playing' : ''}" data-action="play:toggleAnim" title="${isPlaying ? 'Detener reproducción' : 'Reproducir secuencia'}" aria-label="${isPlaying ? 'Detener' : 'Reproducir'}">${icon(isPlaying ? 'stop' : 'play', 'hud-ico-xs')}</button>
               <button type="button" class="pe-btn-xs" data-action="step:next" title="Paso siguiente" aria-label="Paso siguiente">${icon('next', 'hud-ico-xs')}</button>
               <button type="button" class="pe-btn-xs ${isLoop ? 'is-active' : ''}" data-action="play:toggleLoop" title="Reproducción en bucle (∞)" aria-label="Bucle">∞</button>
               <button type="button" class="pe-btn-xs ${speed === 0.7 ? 'is-active' : ''}" data-action="play:toggleSpeed" title="Velocidad de animación (${speed}×)" aria-label="Velocidad">${speed}×</button>`
            : ''
        }
        <button type="button" class="pe-btn ${isGuided ? 'is-active is-playing' : 'is-guided'} ico-inline" data-action="play:toggleGuided" title="${isGuided ? 'Detener charla guiada paso a paso' : 'Charla guiada: anima y narra cada paso iluminando protagonistas'}" aria-label="${isGuided ? 'Detener charla guiada' : 'Charla guiada'}">${icon(isGuided ? 'stop' : 'present', 'hud-ico-2xs')}<span>${isGuided ? 'Parar' : 'Charla'}</span></button>
        <button type="button" class="pe-btn-xs ${isMirrored ? 'is-active' : ''}" data-action="play:mirror" title="Espejo izquierda ↔ derecha${isMirrored ? ' (activo)' : ''}" aria-label="Espejo">${icon('flip', 'hud-ico-xs')}</button>
        <button type="button" class="pe-btn-xs ${isSpeaking ? 'is-active is-playing' : ''}" data-action="play:speakActive" title="${isSpeaking ? 'Detener lectura' : 'Leer explicación en voz alta'}" aria-label="${isSpeaking ? 'Detener lectura' : 'Leer explicación'}">${icon(isSpeaking ? 'stop' : 'volume', 'hud-ico-xs')}</button>
        <button type="button" class="pe-btn ${rolesOpen ? 'is-active' : ''} ico-inline" data-action="play:toggleRolesCard" title="Explicación y quién hace qué" aria-label="Ver explicación y roles">${icon('squad', 'hud-ico-2xs')}<span>Roles</span></button>
        <button type="button" class="pe-btn is-adapt ico-inline" data-action="play:readapt" title="Re-asignar roles automáticamente a los 7 titulares en el campo" aria-label="Adaptar 7">${icon('refresh', 'hud-ico-xs')}<span><span class="pe-lbl-hide-xs">Adaptar </span>7</span></button>
        <button type="button" class="pe-btn-xs" data-action="play:edit:${play.id}" title="Editar jugada" aria-label="Editar jugada">${icon('edit', 'hud-ico-xs')}</button>
        <button type="button" class="pe-btn-xs" data-action="play:clearActive" title="Ocultar barra" aria-label="Ocultar barra">${icon('close', 'hud-ico-xs')}</button>
      </div>
      ${rolesSheetHtml}
    `;
    return;
  }

  container.hidden = true;
  container.innerHTML = '';
}
