/**
 * Panel flotante colapsable de Notas de parte + Briefing de descanso (PARTE 1–4).
 * Muestra:
 *   - Cambios programados para el descanso (con botón 1-toque Aplicar / Cancelar)
 *   - Resumen de la jugada resuelta al 7 activo (briefing)
 *   - Notas persistentes por parte en IndexedDB
 */

import { PART_IDS } from '../state/store.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from '../hud/icons.js';

export function renderPartNotes(container, store) {
  const { state } = store;
  if (!PART_IDS.includes(state.mode) || state.ui.explainMode) {
    container.innerHTML = '';
    return;
  }

  const part = store.getCurrentPart();
  if (!part) {
    container.innerHTML = '';
    return;
  }

  const pendingCount = (part.pendingSubs || []).length;

  if (!part.notesOpen) {
    container.innerHTML = `
      <button type="button" class="notes-fab" data-action="notes:toggle:${part.id}" aria-expanded="false">
        ${icon('pin', 'hud-ico-sm')}
        <span>Notas ${part.label}</span>
        ${pendingCount ? `<span class="mini-tag is-break">⇄ ${pendingCount}</span>` : ''}
      </button>
    `;
    return;
  }

  // Keep user cursor intact if already rendered for this exact part
  const existing = container.querySelector('textarea[data-notes-part]');
  if (existing && existing.dataset.notesPart === part.id) {
    return;
  }

  const pendingHtml = pendingCount
    ? `
      <div class="notes-pending">
        <div class="notes-pending-head">
          <span>Cambios para descanso (${pendingCount})</span>
          <button type="button" class="apply-subs-btn sm" data-action="subs:apply:${part.id}">Aplicar</button>
        </div>
        ${part.pendingSubs.map((sub) => {
          const pOut = store.getPlayerById(sub.outPlayerId);
          const pIn = store.getPlayerById(sub.inPlayerId);
          return `
            <div class="notes-pending-row">
              <span>${escapeHtml(sub.slot)}: ${escapeHtml(pOut?.name || '?')} → <strong>${escapeHtml(pIn?.name || '?')}</strong></span>
              <button type="button" class="notes-x" data-action="subs:cancel:${part.id}:${sub.id}">×</button>
            </div>
          `;
        }).join('')}
      </div>
    `
    : '';

  const briefingHtml = part.briefingSummary
    ? `<div class="notes-briefing"><strong>Briefing:</strong> ${escapeHtml(part.briefingSummary)}</div>`
    : '';

  container.innerHTML = `
    <section class="notes-card" aria-label="Notas y briefing ${part.label}">
      <header class="notes-head">
        <div class="notes-title">${icon('pin', 'hud-ico-sm')}<span>NOTAS ${part.label}</span></div>
        <button type="button" class="notes-collapse" data-action="notes:toggle:${part.id}" title="Colapsar">${icon('close', 'hud-ico-sm')}</button>
      </header>
      ${pendingHtml}
      ${briefingHtml}
      <textarea class="notes-textarea" data-notes-part="${part.id}" rows="5" placeholder="- Ajustes de marca, consignas, briefing de descanso...">${escapeHtml(part.notes || '')}</textarea>
      <footer class="notes-foot">
        <span>Guardado automático (IndexedDB)</span>
        <span id="notes-count">${(part.notes || '').length} car.</span>
      </footer>
    </section>
  `;
}
