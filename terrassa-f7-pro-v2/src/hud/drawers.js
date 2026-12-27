/**
 * Drawers flotantes contextuales — Terrassa F7 Pro v2.2:
 *   - modePicker: Selector rápido `1 | 2 | 3 | 4 | P`
 *   - score:      Marcador rápido (`+1 / -1 / Anular gol`) + detalle de goles
 *   - assistant:  Asistente táctico (`strategyEngine`), avisos normativa, cambios pendientes, utilidades
 *   - players:    Menú completo de Jugadores (partes jugadas, minutos estimados, posiciones, goles, sanciones)
 *   - playbook:   Biblioteca conceptual (`playbookEngine`) que resuelve cada jugada a los 7 titulares activos
 *   - lineup:     Partes 1–4 + avisos + autogenerar
 *   - rivalStyle: Lectura rápida del rival
 *   - goal:       Registrar gol con jugador y minuto
 *   - voiceHelp:  Guía interactiva de comandos de voz (tap-to-try)
 */

import { APP_VERSION, DRAW_COLORS, PLAYER_STATUS_META, RIVAL_FORMATION_IDS, TACTICAL_MOMENTS } from '../data/defaults.js';
import { computeStrategyRecommendation } from '../engines/strategyEngine.js';
import { PART_IDS, formatDurationShort } from '../state/store.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from './icons.js';

export function renderDrawer(container, store) {
  const { state } = store;
  const drawer = state.ui.activeDrawer;
  if (!drawer || state.mode === 'config') {
    container.innerHTML = '';
    return;
  }

  let body = '';
  if (drawer === 'modePicker') body = buildModePickerDrawer(store);
  else if (drawer === 'score') body = buildScoreDrawer(store);
  else if (drawer === 'assistant') body = buildAssistantDrawer(store);
  else if (drawer === 'players') body = buildPlayersDrawer(store);
  else if (drawer === 'lineup') body = buildLineupDrawer(store);
  else if (drawer === 'playbook') body = buildPlaybookDrawer(store);
  else if (drawer === 'rivalStyle') body = buildRivalStyleDrawer(store);
  else if (drawer === 'goal') body = buildGoalDrawer(store);
  else if (drawer === 'moreTools') body = buildMoreToolsDrawer(store);
  else if (drawer === 'voiceHelp') body = buildVoiceHelpDrawer();

  container.innerHTML = `
    <div class="drawer-backdrop" data-action="drawer:close"></div>
    <div class="drawer-sheet drawer-${drawer}" role="dialog" aria-label="${drawer}">
      ${body}
    </div>
  `;
}

function buildModePickerDrawer(store) {
  const badge = store.getBoardModeBadge();
  const options = [
    { id: '1', label: 'PARTE 1', sub: '1.ª parte' },
    { id: '2', label: 'PARTE 2', sub: '2.ª parte' },
    { id: '3', label: 'PARTE 3', sub: '3.ª parte' },
    { id: '4', label: 'PARTE 4', sub: 'Cambios en vivo' },
    { id: 'P', label: 'PIZARRA', sub: 'Modo libre (P)' },
  ];

  return `
    <header class="drawer-head">
      <h3>Seleccionar parte o pizarra</h3>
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
      <button type="button" class="btn-secondary full-w" data-action="drawer:lineup">
        ${icon('grid', 'hud-ico-sm')}<span>Ver resumen Partes 1–4 y autogenerar</span>
      </button>
    </footer>
  `;
}

function buildScoreDrawer(store) {
  const { state } = store;
  const s = store.getScore();
  const events = [...(s.events || [])].reverse();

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
      <h3>Marcador y goles</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <div class="score-stepper-grid">
      <div class="score-stepper-card">
        <span class="stepper-team" style="color:${state.match.homeColor}">${escapeHtml(state.match.homeName)}</span>
        <div class="stepper-ctrl">
          <button type="button" class="stepper-btn" data-action="score:sub:home">−1</button>
          <strong>${s.team}</strong>
          <button type="button" class="stepper-btn is-plus" data-action="score:add:home">+1</button>
        </div>
      </div>
      <div class="score-stepper-card">
        <span class="stepper-team" style="color:${state.match.rival.color}">${escapeHtml(state.match.rival.name)}</span>
        <div class="stepper-ctrl">
          <button type="button" class="stepper-btn" data-action="score:sub:away">−1</button>
          <strong>${s.rival}</strong>
          <button type="button" class="stepper-btn is-plus" data-action="score:add:away">+1</button>
        </div>
      </div>
    </div>
    <div class="style-group" style="margin-top:10px;">
      <span class="pill-tag">HISTORIAL DE GOLES</span>
      <div class="score-events-list">${eventsHtml}</div>
    </div>
    <footer class="drawer-foot">
      <div class="form-row-2">
        <button type="button" class="btn-secondary" data-action="score:undoLast">Anular último</button>
        <button type="button" class="btn-primary" data-action="drawer:goal">+ Gol con autor</button>
      </div>
    </footer>
  `;
}

function buildAssistantDrawer(store) {
  const { state } = store;
  const warnings = store.getWarnings();
  const activePart = store.getCurrentPart();
  const pendingSubs = activePart?.pendingSubs || [];
  const clock = state.match.clock || {};
  const durSec = store.getPeriodDurationSec();
  const periodAlert = state.ui.periodAlert;
  const testBadge = store.getTestModeBadge();

  const rec = computeStrategyRecommendation({
    scores: store.getTotalScores(),
    mode: state.mode,
    timerSeconds: store.getLiveElapsedSec(),
    rival: state.match.rival,
    objective: state.match.objective,
    activeFormation: store.getActiveBoard().formationId,
    warningsCount: warnings.length,
  });

  const periodAlertHtml = periodAlert
    ? `
      <div class="period-alert-card ${periodAlert.type === 'PERIOD_ENDED' ? 'is-ended' : 'is-warning'}" role="status">
        <div class="period-alert-card-head">
          <span>${periodAlert.type === 'PERIOD_ENDED' ? 'FIN DE PARTE DETECTADO' : 'PRE-AVISO DE PARTE'} · Parte ${periodAlert.period}</span>
          ${periodAlert.testMode ? '<span class="period-alert-tag">TEST</span>' : ''}
        </div>
        <p class="period-alert-card-msg">${escapeHtml(periodAlert.message)}</p>
        <div class="period-alert-card-foot">
          ${periodAlert.type === 'PERIOD_ENDED'
            ? `<button type="button" class="ctx-btn-primary" data-action="period:end">${periodAlert.period >= 4 ? 'Cerrar partido' : 'Fin parte'}</button>`
            : ''}
          <button type="button" class="chip-btn" data-action="period:dismissAlert">Ocultar aviso</button>
        </div>
      </div>
    `
    : '';

  const clockMetaHtml = `
    <div class="assistant-clock-meta">
      <span>Duración parte: <strong>${formatDurationShort(durSec)}</strong>${testBadge ? ` · <span class="period-alert-tag">${escapeHtml(testBadge)}</span>` : ''}${clock.autoPauseOnPeriodEnd ? ' · Auto-pausa' : ''}</span>
      <button type="button" class="chip-btn" data-action="config:openClock">Ajustar</button>
    </div>
  `;

  const warnsHtml = warnings.length
    ? `
      <div class="warn-box">
        <div class="warn-title">${icon('alert', 'hud-ico-sm')}<span>Avisos de normativa (${warnings.length})</span></div>
        <ul>${warnings.slice(0, 6).map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>
      </div>
    `
    : `<div class="ok-box">Normativa F7 cumplida (${escapeHtml(state.match.competitionRules.name)} · mín. ${state.match.competitionRules.minPeriodsPerPlayer} partes).</div>`;

  const pendingHtml = pendingSubs.length && activePart
    ? `
      <div class="pending-box">
        <div class="pending-head">
          <strong>Cambios pendientes descanso (${pendingSubs.length})</strong>
          <button type="button" class="apply-subs-btn sm" data-action="subs:apply:${activePart.id}">Aplicar todos</button>
        </div>
        ${pendingSubs.map((sub) => {
          const pOut = store.getPlayerById(sub.outPlayerId);
          const pIn = store.getPlayerById(sub.inPlayerId);
          return `<div class="pending-item"><span>${escapeHtml(sub.slot)}: ${escapeHtml(pOut?.name || '?')} → <strong>${escapeHtml(pIn?.name || '?')}</strong></span><button type="button" class="notes-x" data-action="subs:cancel:${activePart.id}:${sub.id}">×</button></div>`;
        }).join('')}
      </div>
    `
    : '';

  return `
    <header class="drawer-head">
      <h3>ASSISTANT · Estrategia ${APP_VERSION}</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>

    ${periodAlertHtml}
    ${clockMetaHtml}

    <div class="assistant-rec-card">
      <div class="strategy-head">
        <div>
          <span class="strategy-tag">${escapeHtml(rec.priorityTag)} · ${Math.round(rec.confidence * 100)}%</span>
          <h4>${escapeHtml(rec.headline)}</h4>
        </div>
      </div>
      <ul class="strategy-list">${rec.adjustments.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>
      <div class="strategy-foot">
        <span class="strategy-rec">Sugiere <strong>${rec.recommendedFormation}</strong> · fase <strong>${rec.recommendedPhase}</strong></span>
        <button type="button" class="ctx-btn-primary" data-action="strategy:apply">Aplicar a pizarra</button>
      </div>
    </div>

    ${warnsHtml}
    ${pendingHtml}

    <div class="assistant-actions-grid">
      <button type="button" class="btn-secondary" data-action="explain:toggle">${icon('present', 'hud-ico-sm')}<span>Modo Explicación</span></button>
      <button type="button" class="btn-secondary" data-action="drawer:lineup">${icon('grid', 'hud-ico-sm')}<span>Partes 1–4</span></button>
      <button type="button" class="btn-secondary" data-action="drawer:rivalStyle">${icon('sliders', 'hud-ico-sm')}<span>Estilo rival</span></button>
      <button type="button" class="btn-secondary" data-action="drawer:voiceHelp">${icon('help', 'hud-ico-sm')}<span>Comandos voz</span></button>
      <button type="button" class="btn-secondary" data-action="action:exportPng">${icon('download', 'hud-ico-sm')}<span>Exportar PNG</span></button>
      <button type="button" class="btn-danger" data-action="vec:clear">${icon('trash', 'hud-ico-sm')}<span>Limpiar flechas</span></button>
    </div>
  `;
}

function buildPlayersDrawer(store) {
  const { state } = store;
  const board = store.getActiveBoard();
  const testBadge = store.getTestModeBadge();
  const onPitchMap = new Map();
  (board.homeTokens || []).forEach((t) => {
    if (t.playerId) onPitchMap.set(t.playerId, t.slot);
  });

  const rows = state.match.players
    .map((p) => {
      const stats = store.getPlayerMatchStats(p.id);
      const slotNow = onPitchMap.get(p.id) || null;
      const stMeta = PLAYER_STATUS_META[p.status] || PLAYER_STATUS_META.available;
      const partsBadges = [1, 2, 3, 4]
        .map((n) => `<span class="p-dot ${stats.partsPlayed.includes(n) ? 'is-on' : ''}">${n}</span>`)
        .join('');

      return `
        <article class="player-info-card ${!stats.meetsMin && p.status === 'available' ? 'is-under-min' : ''}">
          <div class="pi-left">
            <span class="pi-dorsal" style="background:${state.match.homeColor}">${p.number}</span>
            <div class="pi-meta">
              <div class="pi-name">
                <strong>${escapeHtml(p.name)}</strong>
                <span class="pi-slot">${escapeHtml(p.primarySlot)}${slotNow ? ` · En campo (${escapeHtml(slotNow)})` : ' · Banquillo'}</span>
              </div>
              <div class="pi-sub">
                <span class="pi-parts">${partsBadges}</span>
                <span>~${stats.estMinutes} min</span>
                ${stats.goals > 0 ? `<span class="pi-goals">⚽ ${stats.goals}</span>` : ''}
                ${!stats.meetsMin && p.status === 'available' ? `<span class="pi-warn">Bajo mín. (${stats.partsCount}/${stats.minReq})</span>` : ''}
              </div>
            </div>
          </div>
          <div class="pi-right">
            <select class="status-sel" data-player-status-cfg="${p.id}" aria-label="Estado de ${escapeHtml(p.name)}" style="border-color:${stMeta.color}">
              ${Object.entries(PLAYER_STATUS_META)
                .filter(([k]) => k !== 'benched')
                .map(([k, m]) => `<option value="${k}" ${p.status === k ? 'selected' : ''}>${m.short}</option>`)
                .join('')}
            </select>
          </div>
        </article>
      `;
    })
    .join('');

  return `
    <header class="drawer-head">
      <h3>Jugadores (${state.match.players.length}) · Normativa F7</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    ${testBadge ? `<div class="test-mode-notice">Modo prueba activo (<strong>${escapeHtml(testBadge)}</strong>): este partido queda marcado como no oficial para no contaminar historiales.</div>` : ''}
    <p class="muted-xs">Resumen en vivo: partes asignadas (1–4), minutos estimados, posición, goles y estado disciplinario o lesión.</p>
    <div class="players-info-list">${rows}</div>
    <footer class="drawer-foot">
      <div class="form-row-2">
        <button type="button" class="btn-secondary" data-action="lineup:autoAll">${icon('sparkles', 'hud-ico-sm')}<span>Equilibrar 1–4</span></button>
        <button type="button" class="btn-primary" data-action="mode:config">${icon('gear', 'hud-ico-sm')}<span>Matriz y plantilla</span></button>
      </div>
    </footer>
  `;
}

function buildLineupDrawer(store) {
  const { state } = store;
  const warnings = store.getWarnings();

  const cards = PART_IDS.map((pid, i) => {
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
        ${part.pendingSubs?.length ? `<span class="part-card-sub">⇄ ${part.pendingSubs.length} cambio(s) prog.</span>` : `<span class="part-card-sub">${part.notes ? 'Con notas' : 'Sin notas'}</span>`}
      </button>
    `;
  }).join('');

  const warnsHtml = warnings.length
    ? `
      <div class="warn-box">
        <div class="warn-title">${icon('alert', 'hud-ico-sm')}<span>Avisos de normativa (${warnings.length})</span></div>
        <ul>${warnings.slice(0, 5).map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>
      </div>
    `
    : `<div class="ok-box">Normativa cumplida (${escapeHtml(state.match.competitionRules.name)} · mín. ${state.match.competitionRules.minPeriodsPerPlayer} partes).</div>`;

  return `
    <header class="drawer-head">
      <h3>Partes 1–4 y Normativa</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <div class="part-grid">${cards}</div>
    ${warnsHtml}
    <footer class="drawer-foot">
      <button type="button" class="btn-primary full-w" data-action="lineup:autoAll">
        ${icon('sparkles', 'hud-ico-sm')}<span>Autogenerar Partes 1–4</span>
      </button>
    </footer>
  `;
}

function buildPlaybookDrawer(store) {
  const { state } = store;
  const activePart = store.getCurrentPart();

  const cards = state.playbook
    .map((play) => {
      const moment = TACTICAL_MOMENTS.find((m) => m.id === play.phase);
      const color = moment?.color || '#38bdf8';
      const stepBtns = (play.steps || [])
        .map(
          (st, idx) => `
          <button type="button" class="chip-btn" data-action="play:apply:${play.id}:${idx}">
            ${idx === 0 ? (activePart ? 'Aplicar a los 7' : 'Cargar') : `Paso ${idx + 1}`}
          </button>
        `
        )
        .join('');

      return `
        <article class="play-card" style="--pc:${color}">
          <div class="play-card-top">
            <span class="phase-badge">${escapeHtml(play.phase)}</span>
            <strong class="play-code">${escapeHtml(play.code)}</strong>
            <button type="button" class="star-btn ${play.favorite ? 'is-fav' : ''}" data-action="play:fav:${play.id}">${play.favorite ? '★' : '☆'}</button>
            <button type="button" class="icon-btn-xs" data-action="play:delete:${play.id}" title="Eliminar">${icon('trash', 'hud-ico-xs')}</button>
          </div>
          <p class="play-title">${escapeHtml(play.title)}</p>
          ${play.notes ? `<p class="play-note">${escapeHtml(play.notes)}</p>` : ''}
          <div class="play-actions">${stepBtns}</div>
        </article>
      `;
    })
    .join('');

  return `
    <header class="drawer-head">
      <h3>Biblioteca Conceptual (${state.playbook.length})</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <p class="muted-xs">Las jugadas usan posiciones normalizadas y roles de rasgo: al cargarlas se adaptan al instante a los 7 titulares en el campo.</p>
    <div class="play-list">${cards}</div>
    <details class="save-play-details">
      <summary>+ Guardar pizarra actual en biblioteca</summary>
      <form id="save-play-form" class="mini-form">
        <div class="form-row-2">
          <input type="text" name="code" placeholder="ABP-COR-02-LARGO" required maxlength="20" />
          <select name="phase">${TACTICAL_MOMENTS.map((m) => `<option value="${m.id}">${m.label}</option>`).join('')}</select>
        </div>
        <input type="text" name="title" placeholder="Nombre de la jugada" required maxlength="42" />
        <input type="text" name="notes" placeholder="Consigna breve para el briefing..." maxlength="90" />
        <button type="submit" class="btn-primary full-w">Guardar jugada</button>
      </form>
    </details>
  `;
}

function buildRivalStyleDrawer(store) {
  const { rival } = store.state.match;
  const chip = (group, val, label) => `
    <button type="button" class="chip-btn ${rival.style[group] === val ? 'is-active' : ''}" data-action="rival:style:${group}:${val}">
      ${label}
    </button>
  `;
  const formBtns = RIVAL_FORMATION_IDS.map(
    (fid) => `<button type="button" class="chip-btn ${rival.formation === fid ? 'is-active' : ''}" data-action="rival:formation:${fid}">${fid === 'free' ? 'Libre' : fid}</button>`
  ).join('');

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
      <span class="pill-tag">SALIDA DE BALÓN</span>
      <div class="chip-row">
        ${chip('buildUp', 'short', 'En corto')}
        ${chip('buildUp', 'direct', 'Directa')}
        ${chip('buildUp', 'wide', 'Por fuera')}
      </div>
    </div>
    <div class="style-group">
      <span class="pill-tag">TRANSICIONES</span>
      <div class="chip-row">
        ${chip('transitions', 'fast', 'Rápidas')}
        ${chip('transitions', 'controlled', 'Pausadas')}
      </div>
    </div>
    <footer class="drawer-foot">
      <button type="button" class="btn-secondary full-w" data-action="rival:flip">
        ${icon('flip', 'hud-ico-sm')}<span>Voltear orientación rival</span>
      </button>
      <p class="muted-xs">Toca cualquier ficha rival sobre el campo para marcar <strong>Peligro</strong> y tags (Velocidad, Gol, 1v1, Balón parado).</p>
    </footer>
  `;
}

function buildGoalDrawer(store) {
  const part = store.getCurrentPart() || store.state.match.parts.part1;
  const min = Math.max(1, Math.ceil((store.getLiveElapsedSec() || 60) / 60));
  const opts = store.state.match.players
    .map((p) => `<option value="${p.id}">#${p.number} ${escapeHtml(p.name)}</option>`)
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
      <button type="submit" class="btn-primary full-w">Añadir gol</button>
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
        <button type="button" class="chip-btn ${state.tool.active === 'ball' ? 'is-active' : ''}" data-action="tool:ball">Balón</button>
        <button type="button" class="chip-btn ${state.tool.active === 'rival' ? 'is-active' : ''}" data-action="tool:rival">+Rival</button>
        <button type="button" class="chip-btn ${state.tool.active === 'cone' ? 'is-active' : ''}" data-action="tool:cone">+Cono</button>
        <button type="button" class="chip-btn is-danger" data-action="vec:clear">Borrar trazos</button>
      </div>
    </div>
  `;
}

function buildVoiceHelpDrawer() {
  const groups = [
    {
      title: 'Esquemas y visibilidad',
      cmds: [
        'nuestro esquema 1-2-3',
        'esquema rival 3-3',
        'oculta rival',
        'muestra rival',
        'oculta equipo',
        'muestra equipo',
        'bloque alto',
      ],
    },
    {
      title: 'Cronómetro y partes',
      cmds: [
        'inicio primera parte',
        'pausa',
        'reanuda',
        'minuto',
        'cuánto queda',
        'añade 2 minutos',
        'corrige minuto 10',
        'duración parte 1 minuto y medio',
        'modo prueba 90 segundos',
        'duración normal',
        'fin parte',
        'modo pizarra',
      ],
    },
    {
      title: 'Consultas (prioridad alta)',
      cmds: ['resultado', 'cómo vamos', 'léeme notas', 'quién falta', 'cambios listos', 'repite', 'calla'],
    },
    {
      title: 'Pizarra y notas',
      cmds: [
        'peligro dorsal 7',
        'quita peligro dorsal 7',
        'fase balón parado',
        'fase salida',
        'limpiar flechas',
        'deshacer',
        'nota: vigilar segundo palo',
      ],
    },
    {
      title: 'Acciones críticas (con Deshacer)',
      cmds: [
        'gol nuestro',
        'gol rival',
        'anula gol',
        'tarjeta azul dorsal 3',
        'lesión dorsal 4',
        'entra Nelson por Pepe',
        'portero Dani',
      ],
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
      <h3>Guía rápida de voz (es-ES)</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <p class="muted-xs">Pulsa <strong>Mic</strong> en el rail izquierdo para hablar (push-to-talk). <strong>Toca cualquier frase</strong> para probarla al instante.</p>
    <div class="voice-help-list">${sections}</div>
    <footer class="drawer-foot">
      <button type="button" class="btn-primary full-w" data-action="voice:mic">
        ${icon('mic', 'hud-ico-sm')}<span>Probar con Mic ahora</span>
      </button>
    </footer>
  `;
}
