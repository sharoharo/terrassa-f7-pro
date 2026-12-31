/**
 * z-24: Popovers contextuales anclados sobre el campo:
 *   1. Vector seleccionado: Editar (color/grosor/discontinua/flecha/invertir), Duplicar, Eliminar
 *   2. Ficha rival seleccionada: Toggle Peligro + tags rápidos (Velocidad, Gol, 1v1, Balón parado)
 *   3. Ficha Terrassa seleccionada (en PARTE 1–4): Estado rápido (Tarjeta azul, Lesión, Roja, Disponible)
 *   4. Aviso de reemplazo rápido en 1 toque tras Tarjeta azul
 */

import { DRAW_COLORS, RIVAL_THREAT_TAGS, PLAYER_STATUS_META } from '../data/defaults.js';
import { getVectorAnchorScreen } from '../drawings/vectorLayer.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from './icons.js';

function clampPos(x, y, popW, popH, metrics) {
  const pad = 8;
  const topSafe = 10;
  const botSafe = metrics.height - 10;
  const cx = Math.max(pad + popW / 2, Math.min(metrics.width - pad - popW / 2, x));
  let cy = y - 34 - popH;
  if (cy < topSafe) cy = Math.min(botSafe - popH, y + 36);
  cy = Math.max(topSafe, Math.min(botSafe - popH, cy));
  return { left: Math.round(cx - popW / 2), top: Math.round(cy) };
}

export function renderPopovers(container, store, metrics) {
  const { state } = store;
  if (state.ui.explainMode || state.ui.screenLocked) {
    container.innerHTML = '';
    return;
  }
  const board = store.getActiveBoard();

  const isTraining = Boolean(store.isTrainingMode?.());

  // Blue Card 1-tap replacement prompt (MATCH ONLY)
  if (!isTraining && state.ui.blueCardPrompt) {
    const bp = state.ui.blueCardPrompt;
    const locked = store.getPlayerById(bp.playerId);
    container.innerHTML = `
      <div class="ctx-pop ctx-pop-bluecard" role="alertdialog" aria-label="Sustitución por tarjeta azul">
        <div class="ctx-pop-head">
          <span class="ctx-badge-blue">TARJETA AZUL</span>
          <strong>${escapeHtml(locked?.name || '')} bloqueado</strong>
          <button type="button" class="ctx-close" data-action="bluecard:dismiss">${icon('close', 'hud-ico-sm')}</button>
        </div>
        <p class="ctx-sub">${escapeHtml(bp.reason)}</p>
        ${
          bp.suggestedId
            ? `<button type="button" class="ctx-btn-primary" data-action="bluecard:replace:${bp.suggestedId}">
                 Entra ${escapeHtml(bp.suggestedName)} en ${escapeHtml(bp.slot)} (1 toque)
               </button>`
            : `<span class="ctx-sub">Sin suplentes disponibles.</span>`
        }
      </div>
    `;
    return;
  }

  // Live substitution impact preview during bench drag hover (MATCH ONLY)
  if (!isTraining && state.ui.subHoverPreview && state.ui.subHoverPreview.tokenId && state.ui.subHoverPreview.inPlayerId) {
    const hover = state.ui.subHoverPreview;
    const tok = (board.homeTokens || []).find((t) => t.id === hover.tokenId);
    const impact = store.previewSubImpact
      ? store.previewSubImpact(hover.tokenId, hover.inPlayerId)
      : null;
    if (tok && impact) {
      const sp = metrics.pitchToScreen(tok.x, tok.y);
      const pos = clampPos(sp.x, sp.y, 268, 92, metrics);
      const chipsHtml = (impact.chips || [])
        .map((c) => `<span class="sub-impact-chip is-${c.kind}">${escapeHtml(c.text)}</span>`)
        .join('');
      container.innerHTML = `
        <div class="ctx-pop ctx-pop-sub-preview tone-${impact.tone}" style="left:${pos.left}px;top:${pos.top}px;width:268px;" role="status" aria-label="Impacto previo del cambio">
          <div class="ctx-row between">
            <span class="ctx-title">⬆ #${impact.inPlayer.dorsal} ${escapeHtml(impact.inPlayer.name)} por ${impact.outPlayer ? `#${impact.outPlayer.dorsal} ${escapeHtml(impact.outPlayer.name)}` : escapeHtml(impact.slot)}</span>
          </div>
          <div class="sub-impact-chips">${chipsHtml}</div>
        </div>
      `;
      return;
    }
  }

  // Vector contextual popover (both modes)
  if (state.ui.selectedVectorId) {
    const vec = (board.vectors || []).find((v) => v.id === state.ui.selectedVectorId);
    if (!vec) {
      container.innerHTML = '';
      return;
    }
    const anchor = getVectorAnchorScreen(vec, metrics);
    const pos = clampPos(anchor.x, anchor.y, 268, 92, metrics);

    const colors = DRAW_COLORS.map(
      (c) => `
      <button type="button" class="ctx-color ${vec.color === c.hex ? 'is-active' : ''}" style="--c:${c.hex}" data-action="vec:color:${vec.id}:${c.hex}" title="${c.label}"></button>
    `
    ).join('');

    const widths = [2, 3.5, 5]
      .map(
        (w) => `
      <button type="button" class="ctx-chip ${Math.abs((vec.width || 3.2) - w) < 0.6 ? 'is-active' : ''}" data-action="vec:width:${vec.id}:${w}">${w}px</button>
    `
      )
      .join('');

    container.innerHTML = `
      <div class="ctx-pop" style="left:${pos.left}px;top:${pos.top}px;width:248px;" role="toolbar" aria-label="Editar vector">
        <div class="ctx-row">
          <div class="ctx-colors">${colors}</div>
          <div class="ctx-widths">${widths}</div>
        </div>
        <div class="ctx-row between">
          <button type="button" class="ctx-ico-chip ${vec.dash || vec.type === 'dashed' ? 'is-active' : ''}" data-action="vec:toggleDash:${vec.id}" title="Discontinua" aria-label="Discontinua">${icon('dashLine', 'hud-ico-sm')}</button>
          ${vec.type !== 'freehand' ? `<button type="button" class="ctx-ico-chip ${vec.arrowHead !== false ? 'is-active' : ''}" data-action="vec:toggleArrow:${vec.id}" title="Punta de flecha" aria-label="Punta de flecha">${icon('line', 'hud-ico-sm')}</button>` : ''}
          ${vec.type !== 'freehand' ? `<button type="button" class="ctx-ico-chip" data-action="vec:reverse:${vec.id}" title="Invertir sentido" aria-label="Invertir sentido">${icon('flip', 'hud-ico-sm')}</button>` : ''}
          <button type="button" class="ctx-ico-chip" data-action="vec:duplicate:${vec.id}" title="Duplicar trazo" aria-label="Duplicar">${icon('copy', 'hud-ico-sm')}</button>
          <button type="button" class="ctx-ico-chip is-danger" data-action="vec:delete:${vec.id}" title="Eliminar trazo" aria-label="Eliminar trazo">${icon('trash', 'hud-ico-sm')}</button>
        </div>
      </div>
    `;
    return;
  }

  // Training mode: lightweight cone/practice item popover only (zero match goals, cards, subs or rival threats)
  if (isTraining) {
    if (state.ui.selectedTokenId && state.ui.selectedTokenId !== 'ball') {
      const selId = state.ui.selectedTokenId;
      const cone = (board.extraItems || []).find((c) => c.id === selId);
      const practiceOpp = !cone ? (board.awayTokens || []).find((t) => t.id === selId) : null;
      const item = cone || practiceOpp;
      if (item) {
        const sp = metrics.pitchToScreen(item.x, item.y);
        const pos = clampPos(sp.x, sp.y, 196, 52, metrics);
        const label = cone ? 'Cono de tarea' : `Práctica · ${item.practiceRole || item.slot || 'OP'}`;
        container.innerHTML = `
          <div class="ctx-pop" style="left:${pos.left}px;top:${pos.top}px;width:196px;" role="toolbar" aria-label="${escapeHtml(label)}">
            <div class="ctx-row between">
              <span class="ctx-title">${escapeHtml(label)}</span>
              <button type="button" class="ctx-ico-chip is-danger" data-action="token:delete:${item.id}" title="Eliminar elemento" aria-label="Eliminar elemento">${icon('trash', 'hud-ico-sm')}</button>
              <button type="button" class="ctx-close" data-action="popover:close" aria-label="Cerrar">${icon('close', 'hud-ico-sm')}</button>
            </div>
          </div>
        `;
        return;
      }
    }
    container.innerHTML = '';
    return;
  }

  // Token contextual popover (STRICT separation: Home vs Rival, opened only on double-tap — MATCH ONLY)
  if (state.ui.selectedTokenId && state.ui.selectedTokenId !== 'ball') {
    const selId = state.ui.selectedTokenId;
    const selTeam = state.ui.selectedTokenTeam || null;
    const homeToken = selTeam === 'away' ? null : (board.homeTokens || []).find((t) => t.id === selId);
    const awayToken = selTeam === 'home' ? null : (!homeToken ? (board.awayTokens || []).find((t) => t.id === selId) : null);
    const periodCount = store.getPeriodCount ? store.getPeriodCount() : 4;
    const periodRangeLabel = periodCount === 1 ? 'Parte 1' : `Parte 1–${periodCount}`;

    if (homeToken && homeToken.playerId) {
      const player = store.getPlayerById(homeToken.playerId);
      if (player) {
        const sp = metrics.pitchToScreen(homeToken.x, homeToken.y);
        const rec = store.getRecommendedReplacementForToken
          ? store.getRecommendedReplacementForToken(homeToken.id)
          : null;
        const subImpact = rec?.player && store.previewSubImpact
          ? store.previewSubImpact(homeToken.id, rec.player.id)
          : null;
        const popW = Math.min(308, Math.max(248, (metrics.width || 360) - 20));
        const pos = clampPos(sp.x, sp.y, popW, subImpact ? 184 : 152, metrics);
        const statuses = ['available', 'blue_card', 'injured', 'red_card'].map(
          (st) => `
          <button type="button" class="ctx-chip ${player.status === st ? 'is-active' : ''} ${st === 'blue_card' ? 'is-blue-chip' : st === 'red_card' ? 'is-danger' : ''}" data-action="player:status:${player.id}:${st}:${homeToken.id}">
            ${PLAYER_STATUS_META[st].short}
          </button>
        `
        ).join('');
        const recDorsal = rec?.player ? (rec.player.dorsal ?? rec.player.number) : '';
        const recBtn = rec?.player
          ? `<button type="button" class="ctx-chip ctx-quick-sub ico-inline" data-action="token:quickSub:${homeToken.id}:${rec.player.id}" title="${escapeHtml(rec.reason || 'Relevo recomendado')}">
               ${icon('swap', 'hud-ico-2xs')}<span>#${recDorsal} ${escapeHtml(rec.player.name)}</span>
             </button>`
          : '';
        const impactRowHtml = subImpact?.chips?.length
          ? `<div class="sub-impact-chips ctx-impact-row" aria-label="Impacto del relevo recomendado">
               ${subImpact.chips.map((c) => `<span class="sub-impact-chip is-${c.kind}">${escapeHtml(c.text)}</span>`).join('')}
             </div>`
          : '';
        const modeHint = state.mode.startsWith('part')
          ? 'Acciones rápidas y estado del jugador'
          : `Ficha propia · cambia a ${periodRangeLabel} para sanciones en vivo`;
        container.innerHTML = `
          <div class="ctx-pop ctx-pop-home" style="left:${pos.left}px;top:${pos.top}px;width:${popW}px;" role="toolbar" aria-label="Terrassa ${escapeHtml(player.name)}">
            <div class="ctx-row between">
              <span class="ctx-title">#${player.dorsal ?? player.number} ${escapeHtml(player.name)} · ${escapeHtml(homeToken.slot)}</span>
              <button type="button" class="ctx-close" data-action="popover:close">${icon('close', 'hud-ico-sm')}</button>
            </div>
            <div class="ctx-row wrap ctx-quick-row">
              <button type="button" class="ctx-chip ctx-quick-goal ico-inline" data-action="token:quickGoal:${player.id}" title="Anotar gol de ${escapeHtml(player.name)} (Deshacer 4 s)">
                <span>⚽ Gol</span>
              </button>
              ${recBtn}
              <button type="button" class="ctx-chip ctx-quick-swap ico-inline" data-action="token:startSwap:${homeToken.id}" title="Permutar posición con otro titular">
                ${icon('flip', 'hud-ico-2xs')}<span>Permutar</span>
              </button>
            </div>
            ${impactRowHtml}
            <div class="ctx-row ctx-status-row">${statuses}</div>
            <span class="ctx-sub">${modeHint}</span>
          </div>
        `;
        return;
      }
    }

    if (awayToken) {
      const sp = metrics.pitchToScreen(awayToken.x, awayToken.y);
      const pos = clampPos(sp.x, sp.y, 246, 98, metrics);
      const threat = (state.match.rival.threats || []).find((th) => th.pieceId === awayToken.id);
      const isThreat = Boolean(threat);
      const tagBtns = RIVAL_THREAT_TAGS.map(
        (tag) => `
        <button type="button" class="ctx-chip ${threat?.tags?.includes(tag) ? 'is-active is-threat-tag' : ''}" data-action="rival:threatTag:${awayToken.id}:${tag}">${tag}</button>
      `
      ).join('');

      container.innerHTML = `
        <div class="ctx-pop ctx-pop-away" style="left:${pos.left}px;top:${pos.top}px;width:246px;" role="toolbar" aria-label="Rival ${escapeHtml(awayToken.slot)}">
          <div class="ctx-row between">
            <span class="ctx-title ico-inline">${icon('shield', 'hud-ico-xs')}<span>Rival · ${escapeHtml(awayToken.slot)}</span></span>
            <button type="button" class="ctx-chip ico-inline ${isThreat ? 'is-active is-danger-solid' : ''}" data-action="rival:toggleThreat:${awayToken.id}">
              ${icon('target', 'hud-ico-2xs')}<span>${isThreat ? 'Peligro ON' : 'Peligro'}</span>
            </button>
            <button type="button" class="ctx-ico-chip is-danger" data-action="token:delete:${awayToken.id}" title="Eliminar rival" aria-label="Eliminar rival">${icon('trash', 'hud-ico-sm')}</button>
          </div>
          <div class="ctx-row wrap">${tagBtns}</div>
        </div>
      `;
      return;
    }
  }

  container.innerHTML = '';
}
