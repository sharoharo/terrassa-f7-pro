/**
 * z-26: Asistente de descanso entre partes (Terrassa F7 Pro).
 * - Cuenta atrás configurable (2m / 3m / 5m) con aviso por voz a los 30 s y al finalizar.
 * - Botón de 1 toque para aplicar cambios programados (`pendingSubs`) a la siguiente parte.
 * - Botón rápido «Iniciar P(N)» para arrancar cronómetro y cerrar el descanso.
 */

import { escapeHtml } from '../utils/ids.js';
import { icon } from './icons.js';

export const BREAK_PRESETS_SEC = [120, 180, 300];

export function formatBreakCountdown(sec) {
  const s = Math.max(0, Math.ceil(Number(sec) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function renderBreakBanner(container, store) {
  if (!container) return;
  const { state } = store;
  const bt = state.ui.breakTimer;
  const blocked = Boolean(store.isTrainingMode?.() || state.ui.explainMode || state.mode === 'config' || state.ui.activeDrawer);

  if (!bt || blocked) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  const rem = store.getBreakRemainingSec();
  const isUrgent = rem > 0 && rem <= 30;
  const isDone = rem <= 0;
  const pending = store.getBreakPendingSubs();
  const briefingOpen = state.ui.breakBriefingOpen !== false;
  const briefing = store.getHalfTimeBriefing
    ? store.getHalfTimeBriefing(bt.fromPeriod, bt.nextPeriod)
    : null;

  const presetBtns = BREAK_PRESETS_SEC.map((sec) => {
    const mins = Math.round(sec / 60);
    return `<button type="button" class="break-chip ${bt.durationSec === sec ? 'is-active' : ''}" data-action="break:preset:${sec}">${mins}m</button>`;
  }).join('');

  let briefingHtml = '';
  if (briefingOpen && briefing) {
    const inChips = briefing.entering.length
      ? briefing.entering.map((e) => `<span class="ht-chip is-in">⬆ #${e.dorsal} ${escapeHtml(e.name)}</span>`).join('')
      : '<span class="ht-chip is-muted">Mismo bloque</span>';
    const outChips = briefing.leaving.length
      ? briefing.leaving.map((l) => `<span class="ht-chip is-out">⬇ #${l.dorsal} ${escapeHtml(l.name)}</span>`).join('')
      : '';
    const normHtml = briefing.normativeAlerts?.length
      ? `<div class="ht-row ht-norm">
           <span class="ht-warn-tag">⚠ Normativa: ${escapeHtml(briefing.normativeAlerts.slice(0, 3).map((a) => `#${a.dorsal} ${a.name} (${a.playedSoFar}/${a.minReq}p)`).join(', '))}</span>
         </div>`
      : '';
    const cueSeverity = briefing.topMatchupCue?.severity === 'high' ? 'is-warn' : 'is-ok';
    const cueHtml = briefing.topMatchupCue?.shortReason
      ? `<div class="ht-row ht-cue ${cueSeverity}">
           <strong>Consigna:</strong> <span>${escapeHtml(briefing.topMatchupCue.shortReason)}</span>
         </div>`
      : '';
    const playHtml = briefing.recommendedPlay
      ? `<div class="ht-row ht-play">
           <span class="ht-play-meta"><strong>Jugada:</strong> ${escapeHtml(briefing.recommendedPlay.code)} · ${escapeHtml(briefing.recommendedPlay.title)}</span>
           <button type="button" class="break-chip is-play-load" data-action="break:loadPlay:${briefing.recommendedPlay.id}">Cargar</button>
         </div>`
      : '';

    const evSum = briefing.eventSummary || {};
    const evBadges = [];
    if (evSum.chance_home) evBadges.push(`Ocasiones: ${evSum.chance_home}`);
    if (evSum.save_gk) evBadges.push(`Paradas: ${evSum.save_gk}`);
    if (evSum.corner_home) evBadges.push(`Córners: ${evSum.corner_home}`);
    if (evSum.abp_danger) evBadges.push(`Faltas rival: ${evSum.abp_danger}`);
    const eventsHtml = (briefing.eventInsights?.length || evBadges.length)
      ? `<div class="ht-row ht-events">
           ${evBadges.length ? `<div class="ht-ev-badges">${evBadges.map((b) => `<span class="ht-chip is-ev">${escapeHtml(b)}</span>`).join('')}</div>` : ''}
           ${briefing.eventInsights?.[0] ? `<div class="ht-ev-insight"><strong>P${bt.fromPeriod}:</strong> ${escapeHtml(briefing.eventInsights[0])}</div>` : ''}
         </div>`
      : '';

    briefingHtml = `
      <div class="break-briefing-card" role="region" aria-label="Charla de descanso de 60 segundos">
        <div class="ht-head">
          <span class="ht-title">CHARLA 60 s · P${bt.nextPeriod}</span>
          <button type="button" class="break-chip ico-inline is-speak-ht" data-action="break:speakBriefing" title="Leer charla del descanso en voz alta">
            ${icon('volume', 'hud-ico-2xs')}<span>Leer charla</span>
          </button>
        </div>
        <div class="ht-subs-row">${inChips}${outChips}</div>
        ${normHtml}
        ${cueHtml}
        ${eventsHtml}
        ${playHtml}
      </div>
    `;
  }

  container.hidden = false;
  container.innerHTML = `
    <div class="break-card ${isUrgent ? 'is-urgent' : ''} ${isDone ? 'is-done' : ''}" role="region" aria-label="Asistente de descanso">
      <div class="break-head">
        <span class="break-badge">DESCANSO · P${bt.fromPeriod} → P${bt.nextPeriod}</span>
        <strong id="break-countdown" class="break-time">${formatBreakCountdown(rem)}</strong>
        <button type="button" class="break-chip ${briefingOpen ? 'is-active' : ''}" data-action="break:toggleBriefing" title="Mostrar u ocultar charla de 60 segundos">60s</button>
        <button type="button" class="ctx-close" data-action="break:dismiss" title="Ocultar descanso" aria-label="Ocultar descanso">${icon('close', 'hud-ico-xs')}</button>
      </div>
      <div class="break-controls">
        <button type="button" class="break-play-btn ${bt.running ? 'is-running' : ''}" data-action="break:toggle" title="${bt.running ? 'Pausar descanso' : 'Reanudar descanso'}" aria-label="${bt.running ? 'Pausar descanso' : 'Reanudar descanso'}">
          ${icon(bt.running ? 'pause' : 'play', 'hud-ico-xs')}
        </button>
        <div class="break-presets" role="group" aria-label="Duración descanso">${presetBtns}</div>
        <button type="button" class="break-start-btn" data-action="break:startNext">
          ${icon('play', 'hud-ico-2xs')}<span>Iniciar P${bt.nextPeriod}</span>
        </button>
      </div>
      ${
        pending.count > 0
          ? `<button type="button" class="break-apply-subs-btn" data-action="break:applySubs">
               ${icon('check', 'hud-ico-xs')}<span>Aplicar ${pending.count} cambio${pending.count > 1 ? 's' : ''} a P${bt.nextPeriod}</span>
             </button>`
          : ''
      }
      ${briefingHtml}
    </div>
  `;
}

export function updateBreakBannerOnly(store) {
  const bt = store.state.ui.breakTimer;
  if (!bt) return;
  const el = document.getElementById('break-countdown');
  if (!el) return;
  const rem = store.getBreakRemainingSec();
  el.textContent = formatBreakCountdown(rem);
  const card = el.closest('.break-card');
  if (card) {
    card.classList.toggle('is-urgent', rem > 0 && rem <= 30);
    card.classList.toggle('is-done', rem <= 0);
  }
}
