/**
 * Panel flotante de Notas de la parte / paso actual — Terrassa F7 Pro v2.2.
 * CRÍTICO: se renderiza **girado 180° (`transform: rotate(180deg)`)** en la parte
 * superior del lienzo para que el entrenador pueda leerlo de frente desde arriba
 * de la tablet mientras los jugadores miran el campo normal.
 */

import { KEY_EVENT_META } from '../data/defaults.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from '../hud/icons.js';

export function renderPartNotes(container, store) {
  const { state } = store;
  const open = Boolean(state.ui.notesOpen);
  if (!open || state.ui.explainMode || state.mode === 'config') {
    container.innerHTML = '';
    return;
  }

  const part = store.getCurrentPart();
  const stepInfo = store.getActivePlayStepInfo();
  const targetPart = part || state.match.parts[`part${state.match.clock?.period || 1}`];
  const pendingCount = targetPart?.pendingSubs?.length || 0;
  const periodNum = targetPart?.number || 1;
  const keySummary = store.getKeyEventsSummary ? store.getKeyEventsSummary(periodNum) : { counts: { total: 0 }, events: [] };
  const keySig = `${keySummary.counts?.chance_home || 0}:${keySummary.counts?.save_gk || 0}:${keySummary.counts?.corner_home || 0}:${keySummary.counts?.abp_danger || 0}`;

  // Keep user cursor intact if already rendered for this exact part and event counts unchanged
  const existing = container.querySelector('textarea[data-notes-part]');
  if (
    existing &&
    targetPart &&
    existing.dataset.notesPart === targetPart.id &&
    existing.dataset.keySig === keySig &&
    !stepInfo
  ) {
    return;
  }

  const keyChipsHtml = !stepInfo
    ? `
      <div class="notes-ke-row" role="group" aria-label="Registro exprés de jugadas clave">
        ${Object.values(KEY_EVENT_META)
          .map((m) => {
            const cnt = keySummary.counts?.[m.id] || 0;
            return `<button type="button" class="notes-ke-chip" style="--ke:${m.color}" data-action="keyEvent:add:${m.id}" title="Registrar ${escapeHtml(m.label)}">+${escapeHtml(m.short)}${cnt > 0 ? ` <b>${cnt}</b>` : ''}</button>`;
          })
          .join('')}
      </div>
    `
    : '';

  const pendingHtml = pendingCount && targetPart
    ? `
      <div class="notes-pending">
        <div class="notes-pending-head">
          <span>Cambios descanso (${pendingCount})</span>
          <button type="button" class="apply-subs-btn sm" data-action="subs:apply:${targetPart.id}">Aplicar</button>
        </div>
        ${targetPart.pendingSubs.map((sub) => {
          const pOut = store.getPlayerById(sub.outPlayerId);
          const pIn = store.getPlayerById(sub.inPlayerId);
          return `
            <div class="notes-pending-row">
              <span>${escapeHtml(sub.slot)}: ${escapeHtml(pOut?.name || '?')} → <strong>${escapeHtml(pIn?.name || '?')}</strong></span>
              <button type="button" class="notes-x" data-action="subs:cancel:${targetPart.id}:${sub.id}" title="Cancelar cambio" aria-label="Cancelar cambio">${icon('close', 'hud-ico-2xs')}</button>
            </div>
          `;
        }).join('')}
      </div>
    `
    : '';

  const titleLabel = stepInfo
    ? `${stepInfo.play.code} · Paso ${stepInfo.index + 1}/${stepInfo.total}`
    : targetPart
      ? `NOTAS ${targetPart.label}`
      : 'NOTAS PARTE 1';

  const noteContent = stepInfo?.step?.note || targetPart?.notes || state.match.premises || '';

  container.innerHTML = `
    <section class="notes-card is-rotated-180" aria-label="Notas del entrenador giradas 180 grados">
      <header class="notes-head">
        <div class="notes-title">${icon('notebook', 'hud-ico-xs')}<span>${escapeHtml(titleLabel)}</span></div>
        <button type="button" class="notes-collapse" data-action="notes:close" title="Cerrar notas" aria-label="Cerrar notas">${icon('close', 'hud-ico-sm')}</button>
      </header>
      ${keyChipsHtml}
      ${pendingHtml}
      ${
        stepInfo
          ? `<div class="notes-step-body">${escapeHtml(noteContent)}</div>`
          : `<textarea class="notes-textarea" data-notes-part="${targetPart.id}" data-key-sig="${keySig}" rows="4" placeholder="ej: 1. Circular la pelota rápido a través del pivote para encontrar espacios libres.">${escapeHtml(targetPart.notes || '')}</textarea>`
      }
      <footer class="notes-foot">
        <span>Lectura entrenador (180°) · Auto-guardado</span>
        <span id="notes-count">${noteContent.length} car.</span>
      </footer>
    </section>
  `;
}
