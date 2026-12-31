/**
 * Drawers flotantes contextuales — Terrassa F7 Pro v2.3:
 *   - modePicker: Selector rápido `1 | 2 | 3 | 4 | P`
 *   - score:      Marcador rápido (`+1 / -1 / Anular gol`) + detalle de goles
 *   - assistant:  Sugerencias activas (`matchAutomations` con Aplicar/Descartar),
 *                 `strategyEngine`, telemetría (`TRR/TAR/TTD/NCR/VSR/IIT`) y avisos normativa
 *   - players:    Ficha completa y edición inline (`name`, `dorsal`, `available`, `primaryPos`,
 *                 `secondaryPos[]`, `skills` 1–5) + Exportar / Importar / Copiar JSON
 *   - playbook:   Biblioteca conceptual (`playbookEngine`)
 *   - lineup:     Partes 1–4 + avisos + autogenerar
 *   - rivalStyle: Lectura rápida del rival
 *   - goal:       Registrar gol con jugador y minuto
 *   - voiceHelp:  Guía interactiva de comandos de voz (tap-to-try)
 */

import {
  APP_VERSION,
  CALLUP_STATUS_META,
  DRAW_COLORS,
  F7_POSITIONS,
  F7_POSITION_LABELS,
  KEY_EVENT_META,
  PLAYER_STATUS_META,
  RIVAL_FORMATION_IDS,
  RIVAL_THREAT_TAGS,
  SKILL_META,
  TACTICAL_MOMENTS,
} from '../data/defaults.js';
import { ABP_SCENE_TEMPLATES, filterPlaybookItems, getPlayExplanation, rankPlaysForRival } from '../engines/playbookEngine.js';
import { computeStrategyRecommendation } from '../engines/strategyEngine.js';
import { getRoundedSoftCooldownSec } from '../services/tacticalMetrics.js';
import { PART_IDS } from '../state/store.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from './icons.js';

export function renderDrawer(container, store) {
  const { state } = store;
  const drawer = state.ui.activeDrawer;
  if (!drawer || state.mode === 'config') {
    if (container.innerHTML) container.innerHTML = '';
    if (container.dataset) {
      delete container.dataset.drawerId;
      delete container.dataset.drawerBodySig;
    }
    return;
  }

  let body = '';
  if (drawer === 'modePicker') body = buildModePickerDrawer(store);
  else if (drawer === 'score') body = buildScoreDrawer(store);
  else if (drawer === 'assistant') body = buildAssistantDrawer(store);
  else if (drawer === 'players') body = buildPlayersDrawer(store);
  else if (drawer === 'callup') body = buildCallupDrawer(store);
  else if (drawer === 'lineup') body = buildLineupDrawer(store);
  else if (drawer === 'playbook') body = buildPlaybookDrawer(store);
  else if (drawer === 'rivalStyle') body = buildRivalStyleDrawer(store);
  else if (drawer === 'goal') body = buildGoalDrawer(store);
  else if (drawer === 'moreTools') body = buildMoreToolsDrawer(store);
  else if (drawer === 'voiceHelp') body = buildVoiceHelpDrawer(store);

  const prevDrawer = container.dataset?.drawerId || '';
  const prevSig = container.dataset?.drawerBodySig || '';

  // Si es exactamente el mismo cajón y el HTML no cambió, no tocamos el DOM (cero saltos de scroll)
  if (prevDrawer === drawer && prevSig === body && container.querySelector?.('.drawer-sheet')) {
    return;
  }

  const existingSheet = prevDrawer === drawer ? container.querySelector?.('.drawer-sheet') : null;
  if (existingSheet) {
    const prevScrollTop = existingSheet.scrollTop || 0;
    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    const searchSel = activeEl && activeEl.dataset?.playbookSearch === 'true'
      ? { start: activeEl.selectionStart, end: activeEl.selectionEnd }
      : null;
    existingSheet.innerHTML = body;
    existingSheet.scrollTop = prevScrollTop;
    if (searchSel && typeof existingSheet.querySelector === 'function') {
      const nextSearch = existingSheet.querySelector('[data-playbook-search="true"]');
      if (nextSearch && typeof nextSearch.focus === 'function') {
        nextSearch.focus();
        if (typeof nextSearch.setSelectionRange === 'function' && searchSel.start != null) {
          try { nextSearch.setSelectionRange(searchSel.start, searchSel.end ?? searchSel.start); } catch { /* noop */ }
        }
      }
    }
    if (container.dataset) container.dataset.drawerBodySig = body;
    return;
  }

  container.innerHTML = `
    <div class="drawer-backdrop" data-action="drawer:close"></div>
    <div class="drawer-sheet drawer-${drawer}" role="dialog" aria-label="${drawer}">
      ${body}
    </div>
  `;
  if (container.dataset) {
    container.dataset.drawerId = drawer;
    container.dataset.drawerBodySig = body;
  }
}

function buildModePickerDrawer(store) {
  const badge = store.getBoardModeBadge();
  const periodCount = store.getPeriodCount ? store.getPeriodCount() : 4;
  const ordinals = ['1.ª parte', '2.ª parte', '3.ª parte', '4.ª parte'];
  const options = Array.from({ length: periodCount }, (_, idx) => {
    const n = idx + 1;
    const part = store.state.match.parts?.[`part${n}`];
    const isLive = part ? store.isCurrentSubWindowLive(part) : n === periodCount;
    return {
      id: String(n),
      label: `PARTE ${n}`,
      sub: isLive ? 'Cambios en vivo' : ordinals[idx],
    };
  });
  const rangeLabel = periodCount === 1 ? 'Parte 1' : `Partes 1–${periodCount}`;

  return `
    <header class="drawer-head">
      <h3>Seleccionar parte</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <div class="mode-picker-grid">
      ${options
        .map(
          (o) => `
          <button type="button" class="mode-pick-btn ${badge === o.id ? 'is-active' : ''}" data-action="mode:badge:${o.id}">
            <strong>${o.id}</strong>
            <span>${o.label}</span>
            <small>${o.sub}</small>
          </button>
        `
        )
        .join('')}
    </div>
    <footer class="drawer-foot">
      <button type="button" class="btn-primary full-w" data-action="wizard:open">
        ${icon('play', 'hud-ico-sm')}<span>Preparar partido (3 pasos)</span>
      </button>
      <button type="button" class="btn-secondary full-w" data-action="drawer:lineup">
        ${icon('grid', 'hud-ico-sm')}<span>Ver resumen ${rangeLabel} y autogenerar</span>
      </button>
    </footer>
  `;
}

function buildScoreDrawer(store) {
  const { state } = store;
  const s = store.getScore();
  const events = [...(s.events || [])].reverse();
  const keySummary = store.getKeyEventsSummary ? store.getKeyEventsSummary() : { counts: {}, events: [] };

  const keyChipsHtml = Object.values(KEY_EVENT_META)
    .map((m) => {
      const cnt = keySummary.counts?.[m.id] || 0;
      return `
        <button type="button" class="ke-chip" style="--ke:${m.color}" data-action="keyEvent:add:${m.id}" title="Registrar ${escapeHtml(m.label)} con minuto y parte actuales">
          <span class="ke-dot" style="background:${m.color}"></span>
          <span class="ke-lbl">+ ${escapeHtml(m.short)}</span>
          ${cnt > 0 ? `<strong class="ke-cnt">${cnt}</strong>` : ''}
        </button>
      `;
    })
    .join('');

  const keyTimelineHtml = keySummary.events.length
    ? keySummary.events
        .slice(0, 10)
        .map((ev) => `
          <div class="score-event-row">
            <span class="ev-dot" style="background:${ev.color || '#38bdf8'}"></span>
            <span class="ev-main">${ev.minute}' · <strong>${escapeHtml(ev.label)}</strong> <small>(P${ev.period})</small></span>
            <button type="button" class="icon-btn-xs is-danger" data-action="keyEvent:remove:${ev.id}" title="Eliminar evento">${icon('trash', 'hud-ico-xs')}</button>
          </div>
        `)
        .join('')
    : '<p class="muted-xs">Sin jugadas clave registradas todavía.</p>';

  const eventsHtml = events.length
    ? events
        .map((ev) => {
          const isHome = ev.team === 'home';
          return `
            <div class="score-event-row">
              <span class="ev-dot" style="background:${isHome ? state.match.homeColor : state.match.rival.color}"></span>
              <span class="ev-main">${ev.minute}' · <strong>${escapeHtml(ev.playerName)}</strong> <small>(${escapeHtml(ev.partId.replace('part', 'P'))})</small></span>
              <button type="button" class="icon-btn-xs is-danger" data-action="goal:remove:${ev.partId}:${ev.id}" title="Eliminar gol">${icon('trash', 'hud-ico-xs')}</button>
            </div>
          `;
        })
        .join('')
    : '<p class="muted-xs">Sin goles registrados todavía.</p>';

  return `
    <header class="drawer-head">
      <h3>Marcador y eventos</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <div class="score-stepper-grid">
      <div class="score-stepper-card">
        <span class="stepper-team" style="color:${state.match.homeColor}">${escapeHtml(state.match.homeName)}</span>
        <div class="stepper-ctrl">
          <button type="button" class="stepper-btn" data-action="score:sub:home" aria-label="Restar gol local">${icon('minus', 'hud-ico-sm')}</button>
          <strong>${s.team}</strong>
          <button type="button" class="stepper-btn is-plus" data-action="score:add:home" aria-label="Sumar gol local">${icon('plus', 'hud-ico-sm')}</button>
        </div>
      </div>
      <div class="score-stepper-card">
        <span class="stepper-team" style="color:${state.match.rival.color}">${escapeHtml(state.match.rival.name)}</span>
        <div class="stepper-ctrl">
          <button type="button" class="stepper-btn" data-action="score:sub:away" aria-label="Restar gol rival">${icon('minus', 'hud-ico-sm')}</button>
          <strong>${s.rival}</strong>
          <button type="button" class="stepper-btn is-plus" data-action="score:add:away" aria-label="Sumar gol rival">${icon('plus', 'hud-ico-sm')}</button>
        </div>
      </div>
    </div>
    <div class="style-group" style="margin-top:10px;">
      <span class="pill-tag">REGISTRO EXPRÉS (1 TOQUE · ALIMENTA CHARLA 60 s)</span>
      <div class="ke-chip-grid">${keyChipsHtml}</div>
    </div>
    <div class="style-group" style="margin-top:8px;">
      <span class="pill-tag">HISTORIAL DE GOLES</span>
      <div class="score-events-list">${eventsHtml}</div>
    </div>
    <div class="style-group" style="margin-top:8px;">
      <span class="pill-tag">JUGADAS CLAVE (${keySummary.counts?.total || 0})</span>
      <div class="score-events-list">${keyTimelineHtml}</div>
    </div>
    <footer class="drawer-foot">
      <div class="form-row-2">
        <button type="button" class="btn-secondary" data-action="score:undoLast">${icon('undo', 'hud-ico-xs')}<span>Anular último</span></button>
        <button type="button" class="btn-primary" data-action="drawer:goal">${icon('plus', 'hud-ico-xs')}<span>Gol con autor</span></button>
      </div>
    </footer>
  `;
}

function buildAssistantDrawer(store) {
  const { state } = store;
  const automations = store.getActiveAutomations?.() || [];
  const warnings = store.getWarnings();
  const activePart = store.getCurrentPart();
  const pendingSubs = activePart?.pendingSubs || [];
  const metrics = store.getTacticalMetrics();
  const coolSec = getRoundedSoftCooldownSec(state.telemetry || [], state.match.clock?.period || 1);
  const hasCritical = automations.some((s) => s.priority === 'critical');
  const visibleAutomations = hasCritical
    ? automations.filter((s) => s.trigger !== 'rival_change')
    : automations;
  const hasStreak = automations.some((s) => s.trigger === 'conceded_streak');

  const rec = computeStrategyRecommendation({
    scores: store.getTotalScores(),
    mode: state.mode,
    timerSeconds: store.getLiveElapsedSec(),
    rival: state.match.rival,
    objective: state.match.objective,
    activeFormation: store.getActiveBoard().formationId,
    warningsCount: warnings.length,
    playbook: state.playbook,
    concededStreak: hasStreak,
    periodCount: store.getPeriodCount ? store.getPeriodCount() : 4,
  });

  const autoHtml = visibleAutomations.length
    ? visibleAutomations
        .map(
          (sug) => `
          <div class="auto-sug-card prio-${sug.priority}">
            <div class="auto-sug-head">
              <span class="sug-prio">${escapeHtml(sug.priority.toUpperCase())}</span>
              <strong>${escapeHtml(sug.headline)}</strong>
            </div>
            <p class="auto-sug-detail">${escapeHtml(sug.detail)}</p>
            <div class="auto-sug-actions">
              <button type="button" class="ctx-btn-primary sm-btn" data-action="sug:apply:${escapeHtml(sug.id)}">${escapeHtml(sug.actionLabel || 'Aplicar')}</button>
              ${sug.recommendedPlayId ? `<button type="button" class="chip-btn sm-chip is-active ico-inline" data-action="play:apply:${escapeHtml(sug.recommendedPlayId)}:0">${icon('play', 'hud-ico-2xs')}<span>${escapeHtml(sug.recommendedPlayCode || 'jugada')}</span></button>` : ''}
              <button type="button" class="chip-btn sm-chip" data-action="sug:dismiss:${escapeHtml(sug.id)}" title="Descartar">${icon('close', 'hud-ico-2xs')}</button>
            </div>
          </div>
        `
        )
        .join('')
    : '';

  const rivalPlaysHtml = rec.recommendedPlays?.length
    ? `
      <div class="assistant-rival-plays">
        <span class="pill-tag">JUGADAS RECOMENDADAS VS RIVAL</span>
        ${rec.recommendedPlays
          .map(
            (rp) => `
            <div class="arp-row">
              <div class="arp-meta">
                <strong>${escapeHtml(rp.code)} · ${escapeHtml(rp.title)}</strong>
                <small>${escapeHtml((rp.matchReasons || []).join(' · '))}</small>
              </div>
              <button type="button" class="chip-btn sm-chip is-active ico-inline" data-action="play:apply:${escapeHtml(rp.id)}:0" title="Cargar jugada">${icon('play', 'hud-ico-2xs')}<span>Cargar</span></button>
            </div>
          `
          )
          .join('')}
      </div>
    `
    : '';

  const periodCount = store.getPeriodCount ? store.getPeriodCount() : 4;
  const periodRangeLabel = periodCount === 1 ? 'Parte 1' : `Partes 1–${periodCount}`;
  const strictNorm = state.match.competitionRules?.strictNormative !== false && state.match.strictNormative !== false;
  const warnsHtml = warnings.length
    ? `
      <div class="warn-box">
        <div class="warn-title">${icon('alert', 'hud-ico-sm')}<span>Avisos de normativa (${warnings.length})</span></div>
        <ul>${warnings.slice(0, 6).map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>
      </div>
    `
    : strictNorm
      ? `<div class="ok-box">Normativa F7 cumplida (${escapeHtml(state.match.competitionRules.name)} · mín. ${state.match.competitionRules.minPeriodsPerPlayer} ${state.match.competitionRules.minPeriodsPerPlayer === 1 ? 'parte' : 'partes'}).</div>`
      : `<div class="ok-box">Modo flexible (${escapeHtml(state.match.competitionRules.name)} · sin penalización NCR).</div>`;

  const isLiveWin = activePart ? store.isCurrentSubWindowLive(activePart) : false;
  const pendingHtml = pendingSubs.length && activePart
    ? `
      <div class="pending-box">
        <div class="pending-head">
          <strong>${isLiveWin ? `Cambios listos en vivo (${pendingSubs.length})` : `Programados para descanso / ventana (${pendingSubs.length})`}</strong>
          <button type="button" class="apply-subs-btn sm" data-action="subs:apply:${activePart.id}">${icon('check', 'hud-ico-2xs')}<span>${isLiveWin ? 'Aplicar en vivo' : `Aplicar ${pendingSubs.length}`}</span></button>
        </div>
        ${pendingSubs.map((sub) => {
          const pOut = store.getPlayerById(sub.outPlayerId);
          const pIn = store.getPlayerById(sub.inPlayerId);
          return `<div class="pending-item"><span>${escapeHtml(sub.slot)}: ${escapeHtml(pOut?.name || '?')} → <strong>${escapeHtml(pIn?.name || '?')}</strong></span><button type="button" class="notes-x" data-action="subs:cancel:${activePart.id}:${sub.id}" aria-label="Cancelar cambio">${icon('close', 'hud-ico-2xs')}</button></div>`;
        }).join('')}
      </div>
    `
    : '';

  return `
    <header class="drawer-head">
      <h3>ASSISTANT · ${APP_VERSION}${state.match.testMode ? ` · TEST ${periodCount}×${store.getPeriodDurationSec()}s` : ''}</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>

    ${autoHtml}

    <div class="assistant-rec-card">
      <div class="strategy-head">
        <div>
          <span class="strategy-tag">${escapeHtml(rec.priorityTag)} · ${Math.round(rec.confidence * 100)}%</span>
          <h4>${escapeHtml(rec.headline)}</h4>
        </div>
      </div>
      <ul class="strategy-list">${rec.adjustments.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>
      ${rivalPlaysHtml}
      <div class="strategy-foot">
        <span class="strategy-rec">Sugiere <strong>${rec.recommendedFormation}</strong> · fase <strong>${rec.recommendedPhase}</strong></span>
        <button type="button" class="ctx-btn-primary ico-inline" data-action="strategy:apply">${icon('check', 'hud-ico-xs')}<span>Aplicar</span></button>
      </div>
    </div>

    ${warnsHtml}
    ${pendingHtml}

    <div class="metrics-strip">
      <span class="pill-tag">TELEMETRÍA${coolSec > 25 ? ` · COOLDOWN ${coolSec} s` : ''}</span>
      <div class="metrics-grid compact">
        <div class="metric-box"><strong>${metrics.IIT}</strong><span>IIT</span></div>
        <div class="metric-box"><strong>${metrics.TRR}%</strong><span>TRR</span></div>
        <div class="metric-box"><strong>${metrics.TAR}%</strong><span>TAR</span></div>
        <div class="metric-box"><strong>${metrics.noiseRate}%</strong><span>Ruido</span></div>
        <div class="metric-box"><strong>${metrics.NCR}%</strong><span>NCR</span></div>
        <div class="metric-box"><strong>${metrics.VSR}%</strong><span>VSR</span></div>
      </div>
    </div>

    <div class="assistant-actions-grid">
      <button type="button" class="btn-secondary" data-action="explain:toggle">${icon('present', 'hud-ico-sm')}<span>Explicación</span></button>
      <button type="button" class="btn-secondary" data-action="drawer:lineup">${icon('grid', 'hud-ico-sm')}<span>${periodRangeLabel}</span></button>
      <button type="button" class="btn-secondary" data-action="drawer:rivalStyle">${icon('shield', 'hud-ico-sm')}<span>Estilo rival</span></button>
      <button type="button" class="btn-secondary" data-action="drawer:voiceHelp">${icon('mic', 'hud-ico-sm')}<span>Comandos voz</span></button>
      <a class="btn-secondary link-btn" href="./algoritmos.html" target="_blank" rel="noopener">${icon('cpu', 'hud-ico-sm')}<span>Algoritmos</span></a>
      <button type="button" class="btn-secondary" data-action="action:exportPng">${icon('download', 'hud-ico-sm')}<span>Exportar PNG</span></button>
      <button type="button" class="btn-danger" data-action="vec:clear">${icon('eraser', 'hud-ico-sm')}<span>Limpiar flechas</span></button>
    </div>
  `;
}

function buildPlayersDrawer(store) {
  const { state } = store;
  const board = store.getActiveBoard();
  const editingId = state.ui.editingPlayerId;
  const periodCount = store.getPeriodCount ? store.getPeriodCount() : 4;
  const periodNums = Array.from({ length: periodCount }, (_, idx) => idx + 1);
  const onPitchMap = new Map();
  (board.homeTokens || []).forEach((t) => {
    if (t.playerId) onPitchMap.set(t.playerId, t.slot);
  });

  const rows = state.match.players
    .map((p) => {
      const stats = store.getPlayerMatchStats(p.id);
      const slotNow = onPitchMap.get(p.id) || null;
      const dorsal = p.dorsal ?? p.number;
      const pPos = p.primaryPos || p.primarySlot;
      const secList = Array.isArray(p.secondaryPos) ? p.secondaryPos : [];
      const stMeta = PLAYER_STATUS_META[p.status] || PLAYER_STATUS_META.available;
      const isEditing = editingId === p.id;

      const partsBadges = periodNums
        .map((n) => `<span class="p-dot ${stats.partsPlayed.includes(n) ? 'is-on' : ''}">${n}</span>`)
        .join('');

      const skillSummary = Object.entries(SKILL_META)
        .map(([k, m]) => `<span class="sk-mini" data-sk-key="${k}">${m.short}:${p.skills?.[k] ?? 3}</span>`)
        .join('');

      const secHeaderChips = secList.length
        ? secList
            .map((pos, idx) => `<span class="pi-sec-chip" title="Secundaria #${idx + 1}: ${escapeHtml(F7_POSITION_LABELS[pos] || pos)}">${escapeHtml(pos)}·${idx + 1}</span>`)
            .join('')
        : '';

      const editorHtml = isEditing
        ? `
          <div class="player-editor" data-player-editor-id="${p.id}">
            <div class="form-row-3">
              <label class="cfg-field"><span>Nombre</span><input type="text" data-pedit-id="${p.id}" data-pedit-field="name" value="${escapeHtml(p.name)}" maxlength="20" /></label>
              <label class="cfg-field"><span>Dorsal</span><input type="number" min="1" max="99" data-pedit-id="${p.id}" data-pedit-field="dorsal" value="${dorsal}" /></label>
              <label class="cfg-field">
                <span>Posición 1.ª</span>
                <select data-pedit-id="${p.id}" data-pedit-field="primaryPos">
                  ${F7_POSITIONS.map((pos) => `<option value="${pos}" ${pPos === pos ? 'selected' : ''}>${pos} — ${escapeHtml(F7_POSITION_LABELS[pos] || pos)}</option>`).join('')}
                </select>
              </label>
            </div>
            ${p.fullName ? `<p class="muted-xs" style="margin:0 0 4px;">Ficha: ${escapeHtml(p.fullName)}</p>` : ''}
            <label class="cfg-field">
              <span>Alias de voz (separados por comas, ej: «cristian»)</span>
              <input type="text" data-pedit-id="${p.id}" data-pedit-field="aliases" value="${escapeHtml((p.aliases || []).join(', '))}" placeholder="alias1, alias2" />
            </label>
            <div class="pedit-sec">
              <span class="pill-tag">POSICIONES SECUNDARIAS (orden de prioridad)</span>
              <div class="chip-row">
                ${F7_POSITIONS.filter((pos) => pos !== pPos)
                  .map((pos) => {
                    const secIdx = secList.indexOf(pos);
                    const isOn = secIdx >= 0;
                    const label = F7_POSITION_LABELS[pos] || pos;
                    return `<button type="button" class="chip-btn sm-chip ${isOn ? 'is-active' : ''}" data-action="player:toggleSec:${p.id}:${pos}" title="${escapeHtml(label)}${isOn ? ` (prioridad #${secIdx + 1}, toca para quitar)` : ' (toca para añadir)'}">${pos}${isOn ? `·${secIdx + 1}` : ''}</button>`;
                  })
                  .join('')}
              </div>
            </div>
            <div class="pedit-skills">
              <span class="pill-tag">HABILIDADES (1–5)</span>
              <div class="skills-edit-grid">
                ${Object.entries(SKILL_META)
                  .map(
                    ([k, m]) => `
                    <label class="skill-slider">
                      <span>${m.label}: <strong data-pskill-val="${k}">${p.skills?.[k] ?? 3}</strong></span>
                      <input type="range" min="1" max="5" step="1" data-pskill-id="${p.id}" data-pskill-key="${k}" value="${p.skills?.[k] ?? 3}" />
                    </label>
                  `
                  )
                  .join('')}
              </div>
            </div>
            <div class="pedit-foot">
              <label class="cfg-switch">
                <input type="checkbox" data-pavail-id="${p.id}" ${p.available !== false ? 'checked' : ''} />
                <span>Disponible en convocatoria</span>
              </label>
              <div class="pedit-foot-btns">
                <button type="button" class="btn-primary sm-btn" data-action="player:save:${p.id}">${icon('check', 'hud-ico-xs')}<span>Guardar y cerrar</span></button>
                <button type="button" class="chip-btn is-danger" data-action="player:delete:${p.id}">Eliminar</button>
              </div>
            </div>
          </div>
        `
        : '';

      const trainNotes = store.getTrainingNotesForPlayer ? store.getTrainingNotesForPlayer(p.id) : [];
      const trainNotesHtml = trainNotes.length
        ? `
          <div class="pi-train-notes" data-player-training-notes="${p.id}">
            <span class="pi-tn-head">Notas de entreno (${trainNotes.length})</span>
            <ul class="pi-tn-list">
              ${trainNotes
                .slice(0, isEditing ? 10 : 3)
                .map(
                  (n) => `
                  <li>
                    <span class="pi-tn-meta">${escapeHtml(n.date || '')}${n.drillCode ? ` · <strong>${escapeHtml(n.drillCode)}</strong>` : ''}</span>
                    <span class="pi-tn-txt">${escapeHtml(n.text)}</span>
                    <button type="button" class="pi-tn-del" data-action="training:deleteNote:${n.id}" title="Borrar nota" aria-label="Borrar nota">×</button>
                  </li>
                `
                )
                .join('')}
            </ul>
          </div>
        `
        : '';

      const dupSet = new Set(
        (store.getDuplicateDorsals ? store.getDuplicateDorsals() : []).map((d) => Number(d.dorsal))
      );
      const isDupDorsal = dupSet.has(Number(dorsal));

      return `
        <article class="player-info-card ${!stats.meetsMin && p.available !== false && p.status === 'available' ? 'is-under-min' : ''} ${isDupDorsal ? 'is-dup-dorsal' : ''}" data-player-card-id="${p.id}">
          <div class="pi-top-row">
            <div class="pi-left">
              <span class="pi-dorsal ${isDupDorsal ? 'is-dup' : ''}" style="background:${state.match.homeColor}">${dorsal}</span>
              <div class="pi-meta">
                <div class="pi-name">
                  <strong title="${escapeHtml(p.fullName || p.name)}">${escapeHtml(p.name)}</strong>
                  <span class="pi-slot">${escapeHtml(pPos)}${slotNow ? ` · En campo` : ''}</span>
                  ${isDupDorsal ? `<span class="pi-dup-badge" title="Dorsal repetido en la plantilla">Dorsal #${dorsal} duplicado</span>` : ''}
                  ${secHeaderChips ? `<span class="pi-sec-chips">${secHeaderChips}</span>` : ''}
                </div>
                <div class="pi-sub">
                  <span class="pi-parts">${partsBadges}</span>
                  <span title="${stats.hasRealTime ? 'Minutos reales jugados' : 'Minutos estimados'}">${stats.hasRealTime ? `${stats.realMinutes}m` : `~${stats.estMinutes}m`}</span>
                  ${stats.goals > 0 ? `<span class="pi-goals">⚽${stats.goals}</span>` : ''}
                  ${!stats.meetsMin && p.available !== false && p.status === 'available' ? `<span class="pi-warn">(${stats.partsCount}/${stats.minReq}p)</span>` : ''}
                </div>
                <div class="pi-skills-row">${skillSummary}</div>
              </div>
            </div>
            <div class="pi-right">
              <button type="button" class="icon-btn-sm ${isEditing ? 'is-active' : ''}" data-action="${isEditing ? `player:save:${p.id}` : `player:edit:${p.id}`}" title="${isEditing ? 'Guardar y cerrar edición' : 'Editar jugador'}" aria-label="${isEditing ? 'Guardar y cerrar edición' : 'Editar jugador'}">${icon(isEditing ? 'check' : 'edit', 'hud-ico-xs')}</button>
              <select class="status-sel" data-player-status-cfg="${p.id}" aria-label="Estado de ${escapeHtml(p.name)}" style="border-color:${stMeta.color}">
                ${Object.entries(PLAYER_STATUS_META)
                  .filter(([k]) => k !== 'benched')
                  .map(([k, m]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${m.short}</option>`)
                  .join('')}
              </select>
            </div>
          </div>
          ${trainNotesHtml}
          ${editorHtml}
        </article>
      `;
    })
    .join('');

  const dupDorsals = store.getDuplicateDorsals ? store.getDuplicateDorsals() : [];
  const dupBannerHtml = dupDorsals.length
    ? `
      <div class="warn-box dup-dorsal-warn" role="alert">
        <div class="warn-title">${icon('alert', 'hud-ico-xs')}<span>Aviso: dorsales duplicados en la plantilla</span></div>
        <p class="warn-desc">${dupDorsals
          .map((d) => `Dorsal #${d.dorsal}: ${d.players.map((pl) => escapeHtml(pl.name)).join(' y ')}`)
          .join(' · ')}. Cambia el dorsal desde el lápiz de edición para evitar confusiones.</p>
      </div>
    `
    : '';

  return `
    <header class="drawer-head">
      <h3>Jugadores (${state.match.players.length}) · Plantilla</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <div class="players-io-bar">
      <button type="button" class="btn-primary sm-btn" data-action="drawer:callup" title="Marcar asistencia rápida: Convocado / Tocado / Tarde P2+ / Baja">${icon('squad', 'hud-ico-xs')}<span>Convocatoria rápida</span></button>
      <button type="button" class="btn-secondary sm-btn" data-action="players:applyOfficialProfiles" title="Sobrescribe posición principal, secundarias en orden exacto y habilidades (1–5) sin modificar dorsales ni alias">${icon('sparkles', 'hud-ico-xs')}<span>Aplicar perfiles oficiales (mantener dorsales)</span></button>
      <button type="button" class="btn-secondary sm-btn" data-action="players:syncOfficial" title="Sincronizar plantilla oficial Terrassa FC S12C (web y acta)">${icon('refresh', 'hud-ico-xs')}<span>Sincronizar plantilla oficial</span></button>
      <button type="button" class="btn-secondary sm-btn" data-action="players:exportJson">${icon('download', 'hud-ico-xs')}<span>Exportar</span></button>
      <button type="button" class="btn-secondary sm-btn" data-action="players:copyJson">${icon('copy', 'hud-ico-xs')}<span>Copiar</span></button>
      <label class="btn-secondary sm-btn file-btn">
        ${icon('upload', 'hud-ico-xs')}<span>Importar</span>
        <input type="file" id="drawer-import-players" accept="application/json" hidden />
      </label>
    </div>
    ${dupBannerHtml}
    <p class="players-helper-note">Se guarda siempre, no se borra al resetear el partido. Prioridad de relevos: 1) menos partes jugadas → 2) posición principal → 3) orden de posiciones secundarias → 4) habilidad clave.</p>
    <div class="players-info-list">${rows}</div>
    <details class="save-play-details" style="margin-top:8px;">
      <summary class="ico-inline">${icon('plus', 'hud-ico-xs')}<span>Añadir nuevo jugador</span></summary>
      <form id="cfg-add-player-form" class="add-player-row" style="margin-top:6px;">
        <input type="text" name="name" placeholder="Nombre" required maxlength="18" />
        <input type="number" name="number" placeholder="#" min="1" max="99" value="${state.match.players.length + 1}" />
        <select name="primarySlot">${F7_POSITIONS.map((s) => `<option value="${s}">${s} — ${escapeHtml(F7_POSITION_LABELS[s] || s)}</option>`).join('')}</select>
        <button type="submit" class="btn-primary sm-btn">${icon('plus', 'hud-ico-xs')}<span>Añadir</span></button>
      </form>
    </details>
    <footer class="drawer-foot">
      <div class="form-row-2">
        <button type="button" class="btn-secondary" data-action="lineup:autoAll">${icon('sparkles', 'hud-ico-sm')}<span>${periodCount === 1 ? 'Alinear P1' : `Equilibrar 1–${periodCount}`}</span></button>
        <button type="button" class="btn-primary" data-action="mode:config">${icon('gear', 'hud-ico-sm')}<span>Matriz y Ajustes</span></button>
      </div>
    </footer>
  `;
}

function buildCallupDrawer(store) {
  const periodCount = store.getPeriodCount ? store.getPeriodCount() : 4;
  const summary = store.getCallupSummary ? store.getCallupSummary() : { total: 0, present: 0, doubtful: 0, late: 0, absent: 0, availableForP1: 0, availableMatch: 0, players: [] };
  const rangeLabel = periodCount === 1 ? 'P1' : `P1–P${periodCount}`;
  const statuses = Object.values(CALLUP_STATUS_META);

  const alerts = [];
  if (summary.gkMissing) {
    alerts.push('Sin portero natural convocado: se cubrirá portería con un jugador de campo.');
  } else if (summary.gkLate) {
    alerts.push('Portero natural marcado como Tarde (P2+): en Parte 1 cubrirá un jugador de campo.');
  }
  if (summary.underSevenP1) {
    alerts.push(`Solo ${summary.availableForP1} jugadores disponibles para Parte 1 (faltan para completar 7).`);
  }

  const rowsHtml = summary.players
    .map((pl) => {
      const btns = statuses
        .map((st) => {
          const active = pl.callupStatus === st.id;
          return `
            <button
              type="button"
              class="callup-pill ${active ? 'is-active' : ''}"
              style="--cs:${st.color}"
              data-action="callup:set:${pl.playerId}:${st.id}"
              title="${escapeHtml(st.label)}: ${escapeHtml(st.desc)}"
              aria-pressed="${active}"
            >${escapeHtml(st.short)}</button>
          `;
        })
        .join('');
      return `
        <div class="callup-row is-${escapeHtml(pl.callupStatus)}" data-callup-player="${pl.playerId}">
          <div class="callup-who">
            <strong>#${pl.dorsal ?? '?'}</strong>
            <span class="callup-name">${escapeHtml(pl.name)}</span>
            <span class="callup-pos">${escapeHtml(pl.primaryPos)}</span>
          </div>
          <div class="callup-pills" role="group" aria-label="Asistencia de ${escapeHtml(pl.name)}">${btns}</div>
        </div>
      `;
    })
    .join('');

  return `
    <header class="drawer-head">
      <h3>Convocatoria rápida (${summary.availableMatch}/${summary.total})</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <div class="callup-stats-bar" role="status" aria-live="polite">
      <span class="callup-stat is-ok"><strong>${summary.availableForP1}</strong> listos P1</span>
      ${summary.doubtful > 0 ? `<span class="callup-stat is-warn"><strong>${summary.doubtful}</strong> tocado${summary.doubtful > 1 ? 's' : ''}</span>` : ''}
      ${summary.late > 0 ? `<span class="callup-stat is-late"><strong>${summary.late}</strong> tarde P2+</span>` : ''}
      ${summary.absent > 0 ? `<span class="callup-stat is-out"><strong>${summary.absent}</strong> baja${summary.absent > 1 ? 's' : ''}</span>` : ''}
    </div>
    ${
      alerts.length
        ? `<div class="warn-box">${alerts.map((a) => `<div class="warn-title">${icon('alert', 'hud-ico-xs')}<span>${escapeHtml(a)}</span></div>`).join('')}</div>`
        : `<div class="ok-box">Plantilla lista para ${rangeLabel}. Toca el estado de cada jugador y pulsa Recalcular.</div>`
    }
    <div class="callup-list">${rowsHtml}</div>
    <footer class="drawer-foot drawer-foot-stack">
      <button type="button" class="btn-primary full-w" data-action="callup:recalc">
        ${icon('sparkles', 'hud-ico-sm')}<span>Recalcular ${rangeLabel} con convocados</span>
      </button>
      <div class="form-row-2">
        <button type="button" class="btn-secondary" data-action="callup:resetAll">
          ${icon('check', 'hud-ico-sm')}<span>Todos OK</span>
        </button>
        <button type="button" class="btn-secondary" data-action="locker:open">
          ${icon('present', 'hud-ico-sm')}<span>Charla vestuario</span>
        </button>
      </div>
    </footer>
  `;
}

function buildLineupDrawer(store) {
  const { state } = store;
  const warnings = store.getWarnings();
  const periodCount = store.getPeriodCount ? store.getPeriodCount() : 4;
  const activePartIds = store.getActivePartIds ? store.getActivePartIds() : PART_IDS.slice(0, periodCount);
  const periodNums = Array.from({ length: periodCount }, (_, idx) => idx + 1);
  const minReq = Math.min(periodCount, Number(state.match.competitionRules?.minPeriodsPerPlayer ?? 2));
  const strictNorm = state.match.competitionRules?.strictNormative !== false && state.match.strictNormative !== false;
  const rangeLabel = periodCount === 1 ? 'Parte 1' : `Partes 1–${periodCount}`;

  const cards = activePartIds.map((pid, i) => {
    const part = state.match.parts[pid];
    const hg = part.goals.filter((g) => g.team === 'home').length;
    const ag = part.goals.filter((g) => g.team === 'away').length;
    const isLive = store.isCurrentSubWindowLive(part);
    const active = state.mode === pid;
    return `
      <button type="button" class="part-card ${active ? 'is-active' : ''}" data-action="mode:${pid}">
        <div class="part-card-top">
          <strong>PARTE ${i + 1}</strong>
          <span class="mini-tag ${isLive ? 'is-live' : 'is-break'}">${isLive ? 'VIVO' : 'DESC'}</span>
        </div>
        <span class="part-card-meta">${escapeHtml(part.formationId)} · ${hg}–${ag}</span>
        ${part.pendingSubs?.length ? `<span class="part-card-sub ico-inline">${icon('swap', 'hud-ico-2xs')}<span>${part.pendingSubs.length} cambio(s) prog.</span></span>` : `<span class="part-card-sub">${part.notes ? 'Con notas' : 'Sin notas'}</span>`}
      </button>
    `;
  }).join('');

  // Compact visual P1–PN matrix (players × active periods, tap cell to toggle)
  const matrixRows = state.match.players
    .map((p) => {
      const stats = store.getPlayerMatchStats(p.id);
      const blocked = p.available === false || p.callupStatus === 'absent' || p.status === 'injured' || p.status === 'red_card';
      const cells = periodNums
        .map((n) => {
          const on = stats.partsPlayed.includes(n);
          return `<td><button type="button" class="p4-cell ${on ? 'is-on' : ''}" data-action="matrix:togglePart:${p.id}:${n}" title="Asignar/quitar ${escapeHtml(p.name)} en Parte ${n}">${on ? icon('check', 'hud-ico-2xs') : '·'}</button></td>`;
        })
        .join('');
      const okMin = !strictNorm || blocked || stats.partsCount >= minReq;
      return `
        <tr class="${!okMin ? 'is-under-min-row' : ''}">
          <td class="td-player"><strong>#${p.dorsal ?? p.number}</strong> ${escapeHtml(p.name)}</td>
          ${cells}
          <td class="p4-sum ${okMin ? 'is-ok' : 'is-warn'}">${stats.partsCount}/${minReq}</td>
        </tr>
      `;
    })
    .join('');

  const warnsHtml = warnings.length
    ? `
      <div class="warn-box">
        <div class="warn-title">${icon('alert', 'hud-ico-sm')}<span>Avisos de normativa (${warnings.length})</span></div>
        <ul>${warnings.slice(0, 5).map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>
      </div>
    `
    : strictNorm
      ? `<div class="ok-box">Normativa cumplida (${escapeHtml(state.match.competitionRules.name)} · mín. ${minReq} ${minReq === 1 ? 'parte' : 'partes'}).</div>`
      : `<div class="ok-box">Modo flexible (${escapeHtml(state.match.competitionRules.name)} · sin penalización NCR).</div>`;

  return `
    <header class="drawer-head">
      <h3>${rangeLabel} y Matriz visual</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <div class="part-grid">${cards}</div>
    <div class="p4-matrix-wrap">
      <table class="p4-matrix">
        <thead><tr><th>Jugador</th>${periodNums.map((n) => `<th>P${n}</th>`).join('')}<th>Mín.</th></tr></thead>
        <tbody>${matrixRows}</tbody>
      </table>
    </div>
    ${warnsHtml}
    <footer class="drawer-foot drawer-foot-stack">
      <div class="form-row-2">
        <button type="button" class="btn-primary" data-action="locker:open">
          ${icon('present', 'hud-ico-sm')}<span>Charla vestuario</span>
        </button>
        <button type="button" class="btn-secondary" data-action="drawer:callup">
          ${icon('squad', 'hud-ico-sm')}<span>Convocatoria</span>
        </button>
      </div>
      <div class="form-row-2">
        <button type="button" class="btn-secondary" data-action="overview:open">
          ${icon('plan', 'hud-ico-sm')}<span>${periodCount === 1 ? 'Extracto P1' : `Extracto P1–P${periodCount}`}</span>
        </button>
        <button type="button" class="btn-secondary" data-action="lineup:autoAll">
          ${icon('sparkles', 'hud-ico-sm')}<span>${periodCount === 1 ? 'Autogenerar P1' : `Autogenerar P1–${periodCount}`}</span>
        </button>
      </div>
    </footer>
  `;
}

function buildPlaybookDrawer(store) {
  const { state } = store;
  const filter = state.ui.playbookFilter || 'ALL';
  const search = state.ui.playbookSearch || '';
  const matchPlanIds = Array.isArray(state.match.matchPlanPlayIds) ? state.match.matchPlanPlayIds : [];
  const planSet = new Set(matchPlanIds);
  const rival = state.match.rival || {};
  const rivalLabel = rival.formation && rival.formation !== 'free' ? rival.formation : 'rival';
  const phases = ['ALL', 'PLAN', 'FAV', 'RIVAL', 'ABP', 'SAL', 'ATA', 'T-OF', 'DEF', 'T-DF'];

  const board = store.getActiveBoard();
  const activeStarterIds = (board.homeTokens || []).map((t) => t.playerId).filter(Boolean);
  const rankedList = rankPlaysForRival(state.playbook, rival, {
    activeStarters: activeStarterIds,
    players: state.match.players,
  });
  const rankMap = new Map(rankedList.map((r) => [r.play.id, r]));
  const matchingCount = rankedList.filter((r) => r.matchesRival).length;
  const favCount = state.playbook.filter((p) => Boolean(p.favorite)).length;
  const planCount = state.playbook.filter((p) => planSet.has(p.id)).length;

  const filterChips = phases
    .map((ph) => {
      const lbl = ph === 'ALL'
        ? `Todas (${state.playbook.length})`
        : ph === 'PLAN'
          ? `Plan (${planCount})`
          : ph === 'FAV'
            ? `★ Fav (${favCount})`
            : ph === 'RIVAL'
              ? `Vs ${rivalLabel} (${matchingCount})`
              : ph;
      return `<button type="button" class="chip-btn sm-chip ${ph === 'PLAN' ? 'is-plan-chip' : ''} ${filter === ph ? 'is-active' : ''}" data-action="play:filter:${ph}">${escapeHtml(lbl)}</button>`;
    })
    .join('');

  const filtered = filterPlaybookItems(state.playbook, {
    filter,
    search,
    matchPlanIds,
    rankedMap: rankMap,
  });

  const starters = activeStarterIds
    .map((id) => state.match.players.find((p) => p.id === id))
    .filter(Boolean);

  const cards = filtered
    .map((play) => {
      const moment = TACTICAL_MOMENTS.find((m) => m.id === play.phase);
      const color = moment?.color || '#38bdf8';
      const hasMulti = (play.steps || []).length > 1;
      const inPlan = planSet.has(play.id);
      const rInfo = rankMap.get(play.id);
      const preview = store.previewPlayAdaptation(play.id, 0);
      const locksObj = play.lockedRoles && typeof play.lockedRoles === 'object' ? play.lockedRoles : {};
      const lockCount = Object.keys(locksObj).length;
      const keyAlerts = rInfo?.keyRoleAlerts || rInfo?.missingLockedWarnings || [];
      const hasRoleAlert = Boolean(rInfo?.hasKeyRoleIssue || keyAlerts.length);

      const rivalFitHtml = rInfo?.matchesRival || play.rivalTip || keyAlerts.length
        ? `
          <div class="rival-fit-row">
            ${rInfo?.matchesRival ? `<span class="rival-fit-badge">${escapeHtml(rInfo.matchReasons.join(' · '))}</span>` : ''}
            ${play.rivalTip && (filter === 'RIVAL' || rInfo?.matchesRival) ? `<span class="rival-fit-tip">${escapeHtml(play.rivalTip)}</span>` : ''}
            ${keyAlerts.map((w) => `<span class="rival-fit-warn">⚠ ${escapeHtml(w)}</span>`).join('')}
          </div>
        `
        : '';

      const keyRoles = (preview?.assignments || [])
        .filter((a) => a.role !== 'CIERRE' && a.playerId)
        .slice(0, 5)
        .map(
          (a) => `<button type="button" class="role-preview-chip ${a.locked ? 'is-locked-chip' : ''}" data-action="play:toggleLock:${play.id}:${a.role}:${a.playerId}" title="Pulsa para ${a.locked ? 'desbloquear' : 'fijar'} a ${escapeHtml(a.playerName)} en ${escapeHtml(a.role)} (${escapeHtml(a.reason)})"><strong>${escapeHtml(a.roleShort)}</strong>${a.locked ? icon('lock', 'hud-ico-2xs') : ''} ${escapeHtml(a.playerName)}${a.reason ? ` <em class="rp-why">${escapeHtml(a.reason)}</em>` : ''}</button>`
        )
        .join('');

      const lockRows = (preview?.assignments || [])
        .map((a) => {
          const curLock = locksObj[a.role] || '';
          const opts = starters
            .map((p) => `<option value="${p.id}" ${curLock === p.id ? 'selected' : ''}>#${p.dorsal ?? p.number} ${escapeHtml(p.name)}</option>`)
            .join('');
          return `
            <div class="play-lock-row">
              <span class="ico-inline">${escapeHtml(a.roleShort)}${curLock ? icon('lock', 'hud-ico-2xs') : ''}</span>
              <select data-role-lock-play="${play.id}" data-role-lock-role="${a.role}">
                <option value="" ${!curLock ? 'selected' : ''}>Auto (por habilidades)</option>
                ${opts}
              </select>
            </div>
          `;
        })
        .join('');

      const stepBtns = (play.steps || [])
        .map(
          (st, idx) => `
          <button type="button" class="chip-btn sm-chip ${idx === 0 ? 'ico-inline' : ''}" data-action="play:apply:${play.id}:${idx}" title="${idx === 0 ? 'Cargar jugada y adaptar roles automáticamente a los 7 titulares' : `Ir al paso ${idx + 1}`}">
            ${idx === 0 ? `${icon('refresh', 'hud-ico-2xs')}<span>Adaptar 7</span>` : `P${idx + 1}`}
          </button>
        `
        )
        .join('');
      const animBtn = hasMulti
        ? `<button type="button" class="chip-btn sm-chip is-active ico-inline" data-action="play:animate:${play.id}" title="Reproducir secuencia">${icon('play', 'hud-ico-2xs')}<span>Animar</span></button>`
        : '';
      const isSpeakingThis = state.ui.speakingPlayId === play.id;
      const isMirroredThis = state.ui.activePlaybookId === play.id && Boolean(state.ui.activePlayMirrored);
      const speakBtn = `<button type="button" class="chip-btn sm-chip ${isSpeakingThis ? 'is-speak-active' : ''} ico-inline" data-action="play:speak:${play.id}" title="${isSpeakingThis ? 'Detener lectura en voz alta' : 'Escuchar explicación de la jugada'}">${icon(isSpeakingThis ? 'stop' : 'volume', 'hud-ico-2xs')}<span>${isSpeakingThis ? 'Parar' : 'Leer'}</span></button>`;
      const exp = getPlayExplanation(play, { mirrored: isMirroredThis });

      return `
        <article class="play-card ${hasRoleAlert ? 'has-role-alert' : ''} ${inPlan ? 'is-in-plan' : ''}" style="--pc:${color}">
          <div class="play-card-top">
            <span class="phase-badge">${escapeHtml(play.phase)}</span>
            <strong class="play-code">${escapeHtml(play.code)}</strong>
            ${inPlan ? '<span class="plan-tag">PLAN</span>' : ''}
            ${play.isSeed ? '<span class="seed-tag">EJ</span>' : '<span class="seed-tag is-custom">PROPIA</span>'}
            <button type="button" class="icon-btn-xs plan-btn ${inPlan ? 'is-plan' : ''}" data-action="play:plan:${play.id}" title="${inPlan ? 'Quitar del Plan de partido' : 'Fijar en el Plan de partido'}" aria-label="Plan de partido">${icon('plan', 'hud-ico-xs')}</button>
            <button type="button" class="icon-btn-xs star-btn ${play.favorite ? 'is-fav' : ''}" data-action="play:fav:${play.id}" title="Favorita" aria-label="Favorita">${icon(play.favorite ? 'starFill' : 'star', 'hud-ico-xs')}</button>
            <button type="button" class="icon-btn-xs" data-action="play:edit:${play.id}" title="Editar pasos, flechas y zonas en la pizarra" aria-label="Editar jugada">${icon('edit', 'hud-ico-xs')}</button>
            <button type="button" class="icon-btn-xs" data-action="play:clone:${play.id}" title="Duplicar jugada" aria-label="Duplicar jugada">${icon('copy', 'hud-ico-xs')}</button>
            <button type="button" class="icon-btn-xs is-danger" data-action="play:delete:${play.id}" title="Eliminar" aria-label="Eliminar jugada">${icon('trash', 'hud-ico-xs')}</button>
          </div>
          <p class="play-title">${escapeHtml(play.title)}</p>
          ${rivalFitHtml}
          ${play.notes ? `<p class="play-note">${escapeHtml(play.notes)}</p>` : ''}
          ${keyRoles ? `<div class="role-preview-row">${keyRoles}</div>` : ''}
          <div class="play-actions">
            ${animBtn}
            ${stepBtns}
            ${speakBtn}
          </div>
          ${
            exp.detail || exp.goal
              ? `
            <details class="play-meta-edit play-explain-box">
              <summary class="ico-inline">${icon('volume', 'hud-ico-2xs')}<span>Explicación completa de la jugada</span></summary>
              <div class="play-explain-body">
                ${exp.goal ? `<p class="play-exp-goal"><strong>Objetivo:</strong> ${escapeHtml(exp.goal)}</p>` : ''}
                ${exp.detail ? `<p class="play-exp-detail">${escapeHtml(exp.detail)}</p>` : ''}
                ${exp.tip ? `<p class="play-exp-tip"><strong>Clave:</strong> ${escapeHtml(exp.tip)}</p>` : ''}
                <button type="button" class="chip-btn sm-chip ${isSpeakingThis ? 'is-speak-active' : ''} ico-inline" data-action="play:speak:${play.id}">
                  ${icon(isSpeakingThis ? 'stop' : 'volume', 'hud-ico-2xs')}<span>${isSpeakingThis ? 'Detener lectura' : 'Leer en voz alta con mis 7'}</span>
                </button>
              </div>
            </details>
          `
              : ''
          }
          <details class="play-meta-edit">
            <summary class="ico-inline">${icon('lock', 'hud-ico-2xs')}<span>Fijar roles (${lockCount})</span></summary>
            <div class="play-locks-grid">${lockRows}</div>
            ${lockCount ? `<button type="button" class="chip-btn sm-chip is-danger" style="margin-top:6px;" data-action="play:clearLocks:${play.id}">Quitar bloqueos (${lockCount})</button>` : ''}
          </details>
          <details class="play-meta-edit">
            <summary>Editar título / fase / explicación</summary>
            <form class="mini-form" data-play-meta-form="${play.id}">
              <div class="form-row-2">
                <input type="text" name="code" value="${escapeHtml(play.code)}" maxlength="20" />
                <select name="phase">${TACTICAL_MOMENTS.map((m) => `<option value="${m.id}" ${play.phase === m.id ? 'selected' : ''}>${m.label}</option>`).join('')}</select>
              </div>
              <input type="text" name="title" value="${escapeHtml(play.title)}" maxlength="48" />
              <input type="text" name="notes" value="${escapeHtml(play.notes || '')}" maxlength="140" placeholder="Consigna breve..." />
              <textarea name="explanation" rows="3" maxlength="600" placeholder="Explicación detallada para leer al equipo...">${escapeHtml(play.explanation || exp.detail || '')}</textarea>
              <button type="submit" class="btn-secondary sm-btn">${icon('save', 'hud-ico-xs')}<span>Guardar datos</span></button>
            </form>
          </details>
        </article>
      `;
    })
    .join('');

  return `
    <header class="drawer-head">
      <h3>Pizarra y Jugadas (${filtered.length}/${state.playbook.length})</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <p class="muted-xs">Busca al instante, marca <strong>Plan</strong> para tus jugadas del día o usa <strong>Vs ${escapeHtml(rivalLabel)}</strong>.</p>
    <div class="play-search-bar">
      <span class="play-search-ico">${icon('search', 'hud-ico-xs')}</span>
      <input type="search" class="play-search-input" data-playbook-search="true" value="${escapeHtml(search)}" placeholder="Buscar jugada (córner, azul, raso, banda...)" aria-label="Buscar jugada" autocomplete="off" />
      ${search ? `<button type="button" class="play-search-clear" data-action="play:clearSearch" title="Limpiar búsqueda" aria-label="Limpiar búsqueda">${icon('close', 'hud-ico-2xs')}</button>` : ''}
    </div>
    <div class="play-filter-row">${filterChips}</div>
    <div class="play-list">${cards || '<p class="muted-xs">Sin jugadas para este filtro o búsqueda.</p>'}</div>
    <div class="play-foot-actions">
      <button type="button" class="btn-primary sm-btn" data-action="locker:open:1">${icon('present', 'hud-ico-xs')}<span>Charla vestuario (Plan)</span></button>
      <button type="button" class="btn-secondary sm-btn" data-action="training:open">${icon('cone', 'hud-ico-xs')}<span>Entrenamiento</span></button>
      <button type="button" class="btn-secondary sm-btn" data-action="play:restoreSeeds">${icon('refresh', 'hud-ico-xs')}<span>Restaurar 26 ejemplos</span></button>
    </div>
    <div class="abp-scenes-box">
      <span class="abp-scenes-title">Escenarios rápidos ABP (1 toque para crear jugada)</span>
      <div class="abp-scenes-grid">
        ${ABP_SCENE_TEMPLATES.map(
          (tpl) => `<button type="button" class="chip-btn sm-chip abp-scene-btn" data-action="abp:scene:${tpl.id}" title="Colocar balón y 7 vs 7 en ${escapeHtml(tpl.label)}">${escapeHtml(tpl.label)}</button>`
        ).join('')}
      </div>
    </div>
    <details class="save-play-details">
      <summary class="ico-inline">${icon('plus', 'hud-ico-xs')}<span>Guardar pizarra actual en biblioteca</span></summary>
      <form id="save-play-form" class="mini-form" novalidate>
        <div class="form-row-2">
          <input type="text" name="code" placeholder="Ej: ABP-COR-02" required minlength="2" maxlength="20" aria-label="Código de jugada" />
          <select name="phase">${TACTICAL_MOMENTS.map((m) => `<option value="${m.id}">${m.label}</option>`).join('')}</select>
        </div>
        <input type="text" name="title" placeholder="Nombre de la jugada (obligatorio)" required maxlength="42" aria-label="Nombre de jugada" />
        <input type="text" name="notes" placeholder="Consigna breve para el briefing..." maxlength="90" />
        <textarea name="explanation" rows="2" maxlength="600" placeholder="Explicación detallada para leer en voz alta (opcional)..."></textarea>
        <button type="submit" class="btn-primary full-w">${icon('save', 'hud-ico-xs')}<span>Guardar jugada</span></button>
      </form>
    </details>
  `;
}

function buildRivalStyleDrawer(store) {
  const { rival } = store.state.match;
  const awayTokens = store.getActiveBoard().awayTokens || [];
  const threats = rival.threats || [];

  const chip = (group, val, label) => `
    <button type="button" class="chip-btn ${rival.style[group] === val ? 'is-active' : ''}" data-action="rival:style:${group}:${val}">
      ${label}
    </button>
  `;
  const formBtns = RIVAL_FORMATION_IDS.map(
    (fid) => `<button type="button" class="chip-btn ${rival.formation === fid ? 'is-active' : ''}" data-action="rival:formation:${fid}">${fid === 'free' ? 'Libre' : fid}</button>`
  ).join('');

  const rivalListHtml = awayTokens
    .map((t, idx) => {
      const th = threats.find((x) => x.pieceId === t.id);
      const isThreat = Boolean(th);
      const num = t.number || idx + 1;
      const tagBtns = RIVAL_THREAT_TAGS.map(
        (tag) => `<button type="button" class="chip-btn sm-chip ${th?.tags?.includes(tag) ? 'is-danger-tag' : ''}" data-action="rival:threatTag:${t.id}:${tag}">${tag}</button>`
      ).join('');
      return `
        <div class="rival-quick-row ${isThreat ? 'is-threat-row' : ''}">
          <div class="rq-head">
            <span class="rq-dorsal">#${num} ${escapeHtml(t.slot || 'R')}</span>
            <button type="button" class="chip-btn sm-chip ico-inline ${isThreat ? 'is-danger-tag' : ''}" data-action="rival:toggleThreat:${t.id}">${icon('target', 'hud-ico-2xs')}<span>${isThreat ? 'Peligro ON' : 'Peligro'}</span></button>
          </div>
          ${isThreat ? `<div class="chip-row">${tagBtns}</div>` : ''}
        </div>
      `;
    })
    .join('');

  return `
    <header class="drawer-head">
      <h3>Lectura del Rival · ${escapeHtml(rival.name)}</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <div class="style-group">
      <span class="pill-tag">DIBUJO RIVAL</span>
      <div class="chip-row">${formBtns}</div>
    </div>
    <div class="style-group">
      <span class="pill-tag">BLOQUE</span>
      <div class="chip-row">
        ${chip('block', 'high', 'Alto')}
        ${chip('block', 'mid', 'Medio')}
        ${chip('block', 'low', 'Bajo')}
      </div>
    </div>
    <div class="style-group">
      <span class="pill-tag">SALIDA / TRANSICIONES</span>
      <div class="chip-row">
        ${chip('buildUp', 'short', 'En corto')}
        ${chip('buildUp', 'direct', 'Directa')}
        ${chip('buildUp', 'wide', 'Por fuera')}
        ${chip('transitions', 'fast', 'Rápidas')}
        ${chip('transitions', 'controlled', 'Pausadas')}
      </div>
    </div>
    <div class="style-group">
      <span class="pill-tag">DEBILIDADES / NOTAS DEL RIVAL (conecta con Entrenamiento)</span>
      <textarea
        class="rival-notes-input"
        data-rival-notes
        rows="2"
        maxlength="400"
        placeholder="Ej.: Presiona alto, sale por el nº 5, fuerte en segundas jugadas, portero alto vulnerable a tiros bajos"
      >${escapeHtml(rival.notes || '')}</textarea>
    </div>
    <div class="style-group">
      <span class="pill-tag">LISTA RÁPIDA DE RIVALES (TAGS PELIGRO)</span>
      <div class="rival-quick-list">${rivalListHtml}</div>
    </div>
    <footer class="drawer-foot">
      <button type="button" class="btn-secondary full-w" data-action="rival:flip">
        ${icon('flip', 'hud-ico-sm')}<span>Voltear orientación rival</span>
      </button>
    </footer>
  `;
}

function buildGoalDrawer(store) {
  const part = store.getCurrentPart() || store.state.match.parts.part1;
  const min = Math.max(1, Math.ceil((store.getLiveElapsedSec() || 60) / 60));
  const opts = store.state.match.players
    .map((p) => `<option value="${p.id}">#${p.dorsal ?? p.number} ${escapeHtml(p.name)}</option>`)
    .join('');

  return `
    <header class="drawer-head">
      <h3>Registrar gol · ${part.label}</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <form id="goal-form" class="mini-form" data-part-id="${part.id}">
      <div class="form-row-2">
        <select name="team">
          <option value="home">${escapeHtml(store.state.match.homeName)}</option>
          <option value="away">${escapeHtml(store.state.match.rival.name)}</option>
        </select>
        <input type="number" name="minute" min="1" max="60" value="${min}" required />
      </div>
      <select name="playerId">${opts}</select>
      <button type="submit" class="btn-primary full-w">${icon('plus', 'hud-ico-xs')}<span>Añadir gol</span></button>
    </form>
  `;
}

function buildMoreToolsDrawer(store) {
  const { state } = store;
  const colors = DRAW_COLORS.map(
    (c) => `<button type="button" class="ctx-color ${state.tool.color === c.hex ? 'is-active' : ''}" style="--c:${c.hex}" data-action="tool:color:${c.hex}"></button>`
  ).join('');

  return `
    <header class="drawer-head">
      <h3>Color y elementos extra</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <div class="style-group">
      <span class="pill-tag">COLOR DE TRAZO</span>
      <div class="ctx-colors">${colors}</div>
    </div>
    <div class="style-group">
      <span class="pill-tag">AÑADIR AL CAMPO</span>
      <div class="chip-row">
        <button type="button" class="chip-btn ico-inline ${state.tool.active === 'ball' ? 'is-active' : ''}" data-action="tool:ball">${icon('ball', 'hud-ico-xs')}<span>Balón</span></button>
        <button type="button" class="chip-btn ico-inline ${state.tool.active === 'rival' ? 'is-active' : ''}" data-action="tool:rival">${icon('rival', 'hud-ico-xs')}<span>Rival</span></button>
        <button type="button" class="chip-btn ico-inline ${state.tool.active === 'cone' ? 'is-active' : ''}" data-action="tool:cone">${icon('cone', 'hud-ico-xs')}<span>Cono</span></button>
        <button type="button" class="chip-btn is-danger ico-inline" data-action="vec:clear">${icon('eraser', 'hud-ico-xs')}<span>Borrar trazos</span></button>
      </div>
    </div>
  `;
}

function buildVoiceHelpDrawer(store) {
  const showLabels = Boolean(store?.state?.ui?.showRailLabels);
  const groups = [
    {
      title: 'Sugerencias y modo test',
      cmds: ['aplica sugerencia', 'descarta', 'modo prueba 90 segundos', 'calla'],
    },
    {
      title: 'Esquemas y visibilidad',
      cmds: ['nuestro esquema 1-2-3', 'esquema rival 3-3', 'oculta rival', 'muestra rival', 'oculta equipo', 'muestra equipo', 'bloque alto'],
    },
    {
      title: 'Cronómetro y partes',
      cmds: ['inicio primera parte', 'pausa', 'reanuda', 'minuto', 'añade 2 minutos', 'corrige minuto 10', 'fin parte'],
    },
    {
      title: 'Consultas (prioridad alta)',
      cmds: ['qué hago', 'analiza el rival', 'resultado', 'léeme notas', 'quién falta', 'cambios listos', 'repite'],
    },
    {
      title: 'Charla, Entrenamiento y eventos exprés',
      cmds: ['abrir charla de vestuario', 'modo entrenamiento', 'iniciar serie', 'siguiente serie', 'ocasión clara', 'parada portero', 'córner a favor'],
    },
    {
      title: 'Acciones críticas (chip Deshacer 4 s)',
      cmds: ['gol nuestro', 'gol rival', 'anula gol', 'tarjeta azul dorsal 3', 'lesión dorsal 4', 'entra Nelson por Pepe', 'portero Dani'],
    },
  ];

  const sections = groups
    .map(
      (g) => `
      <div class="voice-help-group">
        <span class="pill-tag">${escapeHtml(g.title)}</span>
        <div class="chip-row">
          ${g.cmds.map((c) => `<button type="button" class="voice-try-chip" data-action="voice:try:${escapeHtml(c)}" title="Toca para probar este comando">«${escapeHtml(c)}»</button>`).join('')}
        </div>
      </div>
    `
    )
    .join('');

  return `
    <header class="drawer-head">
      <h3>Ayuda: Gestos y Voz (es-ES)</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <div class="help-ux-box">
      <button type="button" class="btn-secondary full-w" data-action="guide:open">
        ${icon('help', 'hud-ico-sm')}<span>Ver guía rápida de gestos (3 tarjetas)</span>
      </button>
      <label class="cfg-switch">
        <input type="checkbox" data-ux-rail-labels ${showLabels ? 'checked' : ''} />
        <span>Mostrar texto junto a los iconos en paneles</span>
      </label>
    </div>
    <p class="muted-xs"><strong>Tap-to-talk:</strong> 1 toque en el botón <strong>Mic</strong> inferior abre, otro cierra, <em>auto-stop</em> tras ~1,3 s y deslizar cancela. Toca cualquier frase para probarla ahora.</p>
    <div class="voice-help-list">${sections}</div>
    <footer class="drawer-foot">
      <button type="button" class="btn-primary full-w" data-action="voice:mic">
        ${icon('mic', 'hud-ico-sm')}<span>Probar con Mic ahora</span>
      </button>
    </footer>
  `;
}
