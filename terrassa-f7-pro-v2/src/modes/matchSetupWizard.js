/**
 * z-46: Asistente guiado «Preparar Partido» en 3 pasos (Terrassa F7 Pro v2.12).
 *   Paso 1: Formato de partido (Liga F7 / Torneo / Amistoso / Test + 1–4 partes) y Rival
 *   Paso 2: Convocatoria rápida en 1 toque (¿Quién ha venido hoy?)
 *   Paso 3: Resumen, Autogenerar P1–PN con convocados y arranque directo en Parte 1
 */

import { MATCH_FORMAT_PRESETS, RIVAL_FORMATION_IDS } from '../data/defaults.js';
import { formatDurationShort } from '../state/store.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from '../hud/icons.js';

export function renderMatchSetupWizard(container, store) {
  if (!container) return;
  const wiz = store.state.ui.setupWizard;
  if (!wiz) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  const step = Math.max(1, Math.min(3, Number(wiz.step) || 1));
  const { match } = store.state;
  const periodCount = store.getPeriodCount ? store.getPeriodCount() : 4;
  const durShort = formatDurationShort(store.getPeriodDurationSec());
  const players = match.players || [];
  const availablePlayers = players.filter((p) => p.available !== false && p.status !== 'injured' && p.status !== 'red_card');
  const activePresetId = match.formatPresetId || match.competitionRules?.id || 'liga_f7';
  const activePresetName = MATCH_FORMAT_PRESETS.find((p) => p.id === activePresetId)?.name || match.competitionRules?.name || 'Liga F7';
  const rangeLabel = periodCount === 1 ? 'Parte 1' : `Partes 1–${periodCount}`;

  let stepBody = '';
  let stepFoot = '';

  if (step === 1) {
    const presetCards = MATCH_FORMAT_PRESETS.map(
      (p) => `
        <button
          type="button"
          class="wiz-preset-card ${activePresetId === p.id ? 'is-active' : ''}"
          data-action="format:preset:${p.id}"
          aria-pressed="${activePresetId === p.id}"
        >
          <strong>${escapeHtml(p.name)}</strong>
          <span>${p.periodCount}×${formatDurationShort(p.periodDurationSec)} · ${p.minPeriodsPerPlayer === 0 ? 'mín. libre' : `mín. ${p.minPeriodsPerPlayer}p`}</span>
        </button>
      `
    ).join('');

    const periodBtns = [1, 2, 3, 4]
      .map(
        (n) => `
        <button type="button" class="chip-btn sm-chip ${periodCount === n ? 'is-active' : ''}" data-action="format:periods:${n}">
          ${n} ${n === 1 ? 'parte' : 'partes'}
        </button>
      `
      )
      .join('');

    const rivalBtns = RIVAL_FORMATION_IDS.map(
      (fid) => `
        <button type="button" class="chip-btn sm-chip ${match.rival.formation === fid ? 'is-active' : ''}" data-action="rival:formation:${fid}">
          ${fid === 'free' ? 'Libre' : fid}
        </button>
      `
    ).join('');

    stepBody = `
      <div class="wiz-section">
        <label class="wiz-label">1. Elige formato de partido</label>
        <div class="wiz-preset-grid">${presetCards}</div>
      </div>
      <div class="wiz-section">
        <label class="wiz-label">Número de partes</label>
        <div class="chip-row">${periodBtns}</div>
      </div>
      <div class="wiz-section">
        <label class="wiz-label" for="wiz-rival-name">Rival y esquema esperado</label>
        <input id="wiz-rival-name" type="text" class="wiz-input" data-rival-meta="name" value="${escapeHtml(match.rival.name)}" placeholder="Nombre del rival" />
        <div class="chip-row">${rivalBtns}</div>
      </div>
    `;

    stepFoot = `
      <button type="button" class="btn-secondary" data-action="wizard:close">Cancelar</button>
      <button type="button" class="btn-primary wiz-next-btn" data-action="wizard:step:2">
        <span>Siguiente: Convocatoria (${availablePlayers.length})</span>
      </button>
    `;
  } else if (step === 2) {
    const lowCount = availablePlayers.length < 7;
    const playerCards = players
      .map((p) => {
        const isPresent = p.available !== false && p.status !== 'injured' && p.status !== 'red_card';
        const num = p.dorsal ?? p.number;
        const pos = p.primaryPos || p.primarySlot || 'C';
        return `
          <button
            type="button"
            class="wiz-player-chip ${isPresent ? 'is-present' : 'is-absent'}"
            data-action="wizard:toggleAttend:${p.id}"
            aria-pressed="${isPresent}"
          >
            <span class="wiz-disc" style="background:${isPresent ? (match.homeColor || '#c8102e') : 'rgba(148,163,184,0.35)'}">${num}</span>
            <span class="wiz-player-meta">
              <strong>${escapeHtml(p.name)}</strong>
              <small>${escapeHtml(pos)} · ${isPresent ? 'Presente' : (p.status === 'injured' ? 'Lesión' : 'Ausente')}</small>
            </span>
            <span class="wiz-check">${isPresent ? icon('check', 'hud-ico-xs') : icon('close', 'hud-ico-2xs')}</span>
          </button>
        `;
      })
      .join('');

    stepBody = `
      <div class="wiz-attend-head">
        <span class="wiz-count-pill ${lowCount ? 'is-warn' : 'is-ok'}">
          ${availablePlayers.length} / ${players.length} convocados${lowCount ? ' (mín. 7)' : ''}
        </span>
        <button type="button" class="chip-btn sm-chip" data-action="wizard:allPresent">Todos presentes</button>
      </div>
      <p class="muted-xs">Toca para marcar bajas de hoy. Los ausentes se excluyen automáticamente de todas las rotaciones.</p>
      <div class="wiz-players-grid">${playerCards}</div>
    `;

    stepFoot = `
      <button type="button" class="btn-secondary" data-action="wizard:step:1">← Formato</button>
      <button type="button" class="btn-primary wiz-next-btn" data-action="wizard:step:3">
        <span>Siguiente: Alineaciones</span>
      </button>
    `;
  } else {
    const warnings = store.getWarnings ? store.getWarnings() : [];
    const activePartIds = store.getActivePartIds ? store.getActivePartIds() : ['part1', 'part2', 'part3', 'part4'];
    const partPills = activePartIds
      .map((pid, idx) => {
        const part = match.parts?.[pid];
        const filled = (part?.homeTokens || []).filter((t) => {
          if (!t.playerId) return false;
          const pl = store.getPlayerById(t.playerId);
          return pl && pl.available !== false && pl.status !== 'injured' && pl.status !== 'red_card';
        }).length;
        return `<span class="wiz-part-pill ${filled >= 7 ? 'is-ok' : 'is-warn'}">P${idx + 1}: ${filled}/7</span>`;
      })
      .join('');

    stepBody = `
      <div class="wiz-summary-grid">
        <div class="wiz-summary-box">
          <small>Formato</small>
          <strong>${escapeHtml(activePresetName)} · ${periodCount}×${durShort}</strong>
        </div>
        <div class="wiz-summary-box">
          <small>Rival</small>
          <strong>${escapeHtml(match.rival.name)} (${match.rival.formation === 'free' ? 'Libre' : escapeHtml(match.rival.formation)})</strong>
        </div>
        <div class="wiz-summary-box">
          <small>Convocatoria</small>
          <strong>${availablePlayers.length} jugadores listos</strong>
        </div>
        <div class="wiz-summary-box">
          <small>Normativa</small>
          <strong>${warnings.length === 0 ? 'Sin avisos ✓' : `${warnings.length} aviso${warnings.length > 1 ? 's' : ''}`}</strong>
        </div>
      </div>

      <div class="wiz-section">
        <label class="wiz-label">Estado actual de ${rangeLabel}</label>
        <div class="wiz-parts-row">${partPills}</div>
      </div>

      <button type="button" class="btn-secondary full-w wiz-autogen-btn" data-action="wizard:autoGenerate">
        ${icon('cpu', 'hud-ico-sm')}<span>Autogenerar ${rangeLabel} con los ${availablePlayers.length} convocados</span>
      </button>
    `;

    stepFoot = `
      <button type="button" class="btn-secondary" data-action="wizard:step:2">← Convocatoria</button>
      <button type="button" class="btn-primary wiz-start-btn" data-action="wizard:finish">
        ${icon('play', 'hud-ico-xs')}<span>Empezar en Parte 1</span>
      </button>
    `;
  }

  container.hidden = false;
  container.innerHTML = `
    <div class="wiz-backdrop" data-action="wizard:close"></div>
    <section class="wiz-sheet" role="dialog" aria-modal="true" aria-label="Preparar partido">
      <header class="wiz-head">
        <div>
          <h2>Preparar partido</h2>
          <p class="muted-xs">Listo en 3 pasos rápidos</p>
        </div>
        <button type="button" class="icon-btn-sm" data-action="wizard:close" aria-label="Cerrar asistente">${icon('close', 'hud-ico-sm')}</button>
      </header>

      <nav class="wiz-stepper" aria-label="Pasos de preparación">
        <button type="button" class="wiz-step-tab ${step === 1 ? 'is-active' : step > 1 ? 'is-done' : ''}" data-action="wizard:step:1">
          <span>1</span><strong>Formato</strong>
        </button>
        <button type="button" class="wiz-step-tab ${step === 2 ? 'is-active' : step > 2 ? 'is-done' : ''}" data-action="wizard:step:2">
          <span>2</span><strong>Asistencia</strong>
        </button>
        <button type="button" class="wiz-step-tab ${step === 3 ? 'is-active' : ''}" data-action="wizard:step:3">
          <span>3</span><strong>¡A jugar!</strong>
        </button>
      </nav>

      <div class="wiz-body">${stepBody}</div>
      <footer class="wiz-foot">${stepFoot}</footer>
    </section>
  `;
}
