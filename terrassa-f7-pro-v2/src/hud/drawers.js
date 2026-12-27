/**
 * Drawers flotantes contextuales:
 *   - lineup:     Partes 1–4 + avisos de normativa + autogenerar
 *   - playbook:   Biblioteca contextual que adapta cada jugada a los 7 titulares activos
 *   - rivalStyle: Lectura rápida del rival (bloque, salida, transiciones, formación, volteo)
 *   - goal:       Registrar gol en parte activa
 *   - moreTools:  Submenú táctil para móvil (Portrait) con herramientas secundarias + overlays + fases
 */

import { DRAW_COLORS, RIVAL_FORMATION_IDS, TACTICAL_MOMENTS } from '../data/defaults.js';
import { PART_IDS } from '../state/store.js';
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
  if (drawer === 'lineup') body = buildLineupDrawer(store);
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
      <h3>Biblioteca Contextual (${state.playbook.length})</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <p class="muted-xs">Las jugadas usan posiciones normalizadas y roles de rasgo: al cargarlas se asignan automáticamente a los 7 titulares en el campo.</p>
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
  const ov = state.overlays;
  const colors = DRAW_COLORS.map(
    (c) => `<button type="button" class="ctx-color ${state.tool.color === c.hex ? 'is-active' : ''}" style="--c:${c.hex}" data-action="tool:color:${c.hex}"></button>`
  ).join('');

  return `
    <header class="drawer-head">
      <h3>Herramientas, Capas y Voz</h3>
      <button type="button" class="icon-btn-sm" data-action="drawer:close">${icon('close', 'hud-ico-sm')}</button>
    </header>
    <div class="style-group">
      <span class="pill-tag">ASISTENTE DE VOZ</span>
      <div class="chip-row">
        <button type="button" class="chip-btn ${state.voice.mode === 'off' ? 'is-active' : ''}" data-action="voice:mode:off">Voz: Off</button>
        <button type="button" class="chip-btn ${state.voice.mode === 'alerts' ? 'is-active' : ''}" data-action="voice:mode:alerts">Alertas</button>
        <button type="button" class="chip-btn ${state.voice.mode === 'all' ? 'is-active' : ''}" data-action="voice:mode:all">Todo</button>
        <button type="button" class="chip-btn ${state.voice.muteInExplain ? 'is-active' : ''}" data-action="voice:toggleMuteExplain">Silenciar en Expl.</button>
        <button type="button" class="chip-btn" data-action="drawer:voiceHelp">${icon('help', 'hud-ico-xs')} Guía voz</button>
      </div>
    </div>
    <div class="style-group">
      <span class="pill-tag">TRAZO / AÑADIR</span>
      <div class="chip-row">
        <button type="button" class="chip-btn ${state.tool.active === 'freehand' ? 'is-active' : ''}" data-action="tool:freehand">Libre</button>
        <button type="button" class="chip-btn ${state.tool.active === 'ball' ? 'is-active' : ''}" data-action="tool:ball">Balón</button>
        <button type="button" class="chip-btn ${state.tool.active === 'rival' ? 'is-active' : ''}" data-action="tool:rival">+Rival</button>
        <button type="button" class="chip-btn ${state.tool.active === 'cone' ? 'is-active' : ''}" data-action="tool:cone">+Cono</button>
        <button type="button" class="chip-btn is-danger" data-action="vec:clear">Borrar trazos</button>
      </div>
      <div class="ctx-colors">${colors}</div>
    </div>
    <div class="style-group">
      <span class="pill-tag">OVERLAYS</span>
      <div class="chip-row">
        <button type="button" class="chip-btn ${ov.lanes ? 'is-active' : ''}" data-action="overlay:lanes">Carriles</button>
        <button type="button" class="chip-btn ${ov.press ? 'is-active' : ''}" data-action="overlay:press">Presión</button>
        <button type="button" class="chip-btn ${ov.block ? 'is-active' : ''}" data-action="overlay:block">Red</button>
        <button type="button" class="chip-btn ${ov.names ? 'is-active' : ''}" data-action="overlay:names">Nombres</button>
        <button type="button" class="chip-btn ${state.ui.rivalHidden ? 'is-active' : ''}" data-action="rival:toggleHide">${state.ui.rivalHidden ? 'Mostrar rival' : 'Ocultar rival'}</button>
        <button type="button" class="chip-btn" data-action="overlay:clearFocus">Limpiar</button>
      </div>
    </div>
    <div class="style-group">
      <span class="pill-tag">MOMENTO</span>
      <div class="chip-row">
        ${TACTICAL_MOMENTS.map((m) => `<button type="button" class="chip-btn ${ov.activeMoment === m.id ? 'is-active' : ''}" data-action="moment:${m.id}">${m.label}</button>`).join('')}
      </div>
    </div>
    <footer class="drawer-foot">
      <button type="button" class="btn-secondary full-w" data-action="action:exportPng">
        ${icon('download', 'hud-ico-sm')}<span>Exportar PNG</span>
      </button>
    </footer>
  `;
}

function buildVoiceHelpDrawer() {
  const groups = [
    {
      title: 'Esquemas',
      cmds: ['esquema rival 3-3', 'nuestro esquema 1-2-3', 'esquema 2-3-1', 'esquema 3-2-1'],
    },
    {
      title: 'Cronómetro y partes',
      cmds: ['inicio primera parte', 'inicio segunda parte', 'pausa', 'reanuda', 'minuto', 'fin parte'],
    },
    {
      title: 'Consultas (prioridad alta)',
      cmds: ['resultado', 'léeme notas', 'quién falta', 'repite', 'calla'],
    },
    {
      title: 'Pizarra y vistas',
      cmds: [
        'modo explicación',
        'salir explicación',
        'paso siguiente',
        'paso anterior',
        'oculta rival',
        'muestra rival',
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
      cmds: ['gol nuestro', 'gol rival', 'anula gol', 'tarjeta azul dorsal 3', 'lesión dorsal 4'],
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
    <p class="muted-xs">Pulsa <strong>Mic</strong> para hablar (push-to-talk, sin escucha en segundo plano). <strong>Toca cualquier frase</strong> para probarla al instante.</p>
    <div class="voice-help-list">${sections}</div>
    <footer class="drawer-foot">
      <button type="button" class="btn-primary full-w" data-action="voice:mic">
        ${icon('mic', 'hud-ico-sm')}<span>Probar con Mic ahora</span>
      </button>
    </footer>
  `;
}
