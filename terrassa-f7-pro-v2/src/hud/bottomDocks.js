/**
 * Docks inferiores flotantes — siempre adaptados a orientación vertical permanente.
 * En **Modo Explicación**:
 *   Concentra TODOS los controles y notas del entrenador en UNA única barra inferior:
 *     1. Área compacta y colapsable (`📝`) con notas del paso o de la parte activa.
 *     2. Controles grandes (mín. 46px): Anterior, Paso X/Y, Siguiente,
 *        Bloquear/Desbloquear táctil, Mic y Salir.
 */

import { TACTICAL_MOMENTS } from '../data/defaults.js';
import { PART_IDS } from '../state/store.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from './icons.js';

const TOOLS = [
  { id: 'move',     icon: 'move',     label: 'Mover' },
  { id: 'line',     icon: 'line',     label: 'Flecha' },
  { id: 'curve',    icon: 'curve',    label: 'Curva' },
  { id: 'dashed',   icon: 'dashed',   label: 'Discont.' },
  { id: 'freehand', icon: 'freehand', label: 'Libre' },
  { id: 'ball',     icon: 'ball',     label: 'Balón' },
  { id: 'rival',    icon: 'rival',    label: '+Rival' },
  { id: 'cone',     icon: 'cone',     label: '+Cono' },
];

export function renderBottomDocks(container, store) {
  const { state } = store;

  // --- MODO EXPLICACIÓN: única barra inferior al alcance de los pulgares ---
  if (state.ui.explainMode) {
    renderExplainBottomBar(container, store);
    return;
  }

  const isPart = PART_IDS.includes(state.mode);
  const isCompact = window.innerWidth < 680;

  if (isPart) {
    renderPartBottom(container, store, store.getCurrentPart(), isCompact);
    return;
  }

  const activeTool = state.tool.active;
  const ov = state.overlays;

  if (isCompact) {
    const coreTools = TOOLS.slice(0, 4)
      .map(
        (t) => `
        <button type="button" class="mob-tool-btn ${activeTool === t.id ? 'is-active' : ''}" data-action="tool:${t.id}" aria-label="${t.label}">
          ${icon(t.icon, 'hud-ico-sm')}
          <span>${t.label}</span>
        </button>
      `
      )
      .join('');

    container.innerHTML = `
      <div class="hud-bottom-row is-compact">
        <div class="hud-pill mob-dock">
          ${coreTools}
          <button type="button" class="mob-tool-btn ${state.ui.activeDrawer === 'moreTools' ? 'is-active' : ''}" data-action="drawer:moreTools">
            ${icon('more', 'hud-ico-sm')}<span>Más</span>
          </button>
          <button type="button" class="mob-tool-btn ${state.ui.activeDrawer === 'lineup' ? 'is-active' : ''}" data-action="drawer:lineup">
            ${icon('grid', 'hud-ico-sm')}<span>Partes</span>
          </button>
          <button type="button" class="mob-tool-btn ${state.ui.activeDrawer === 'playbook' ? 'is-active' : ''}" data-action="drawer:playbook">
            ${icon('book', 'hud-ico-sm')}<span>Jugadas</span>
          </button>
        </div>
      </div>
    `;
    return;
  }

  // Tablet / Desktop vertical docks (zero duplicates)
  const toolBtns = TOOLS.map(
    (t) => `
    <button type="button" class="tool-btn ${activeTool === t.id ? 'is-active' : ''}" data-action="tool:${t.id}" title="${t.label}">
      ${icon(t.icon, 'hud-ico-sm')}
      <span class="tool-lbl">${t.label}</span>
    </button>
  `
  ).join('');

  const momentBtns = TACTICAL_MOMENTS.map(
    (m) => `
    <button type="button" class="moment-btn ${ov.activeMoment === m.id ? 'is-active' : ''}" style="--mc:${m.color}" data-action="moment:${m.id}" title="${m.name}">
      ${m.label}
    </button>
  `
  ).join('');

  container.innerHTML = `
    <div class="hud-bottom-row is-tablet">
      <nav class="hud-pill dock-left" aria-label="Flujo">
        <button type="button" class="dock-btn ${state.ui.activeDrawer === 'lineup' ? 'is-active' : ''}" data-action="drawer:lineup">
          ${icon('grid', 'hud-ico-sm')}<span>Partes</span>
        </button>
        <button type="button" class="dock-btn ${state.ui.activeDrawer === 'playbook' ? 'is-active' : ''}" data-action="drawer:playbook">
          ${icon('book', 'hud-ico-sm')}<span>Jugadas</span>
        </button>
        <button type="button" class="dock-btn dock-accent" data-action="action:exportPng" title="Exportar PNG">
          ${icon('download', 'hud-ico-sm')}<span>PNG</span>
        </button>
      </nav>

      <div class="hud-pill dock-center">
        <div class="dock-row">
          ${toolBtns}
          <button type="button" class="tool-btn is-danger-ghost" data-action="vec:clear" title="Limpiar trazos">
            ${icon('clear', 'hud-ico-sm')}<span class="tool-lbl">Borrar</span>
          </button>
        </div>
        <div class="dock-row moments-row">
          <span class="pill-tag">FASE</span>
          ${momentBtns}
          <div class="hud-divider"></div>
          <button type="button" class="layer-btn sm ${ov.lanes ? 'is-active' : ''}" data-action="overlay:lanes">Carriles</button>
          <button type="button" class="layer-btn sm ${ov.press ? 'is-active' : ''}" data-action="overlay:press">Presión</button>
          <button type="button" class="layer-btn sm ${ov.block ? 'is-active' : ''}" data-action="overlay:block">Red</button>
          <button type="button" class="layer-btn sm ${ov.names ? 'is-active' : ''}" data-action="overlay:names">Nombres</button>
        </div>
      </div>
    </div>
  `;
}

function renderExplainBottomBar(container, store) {
  const { state } = store;
  const stepInfo = store.getActivePlayStepInfo();
  const hasSteps = Boolean(stepInfo && stepInfo.total > 1);
  const locked = state.ui.explainLocked;
  const notesOpen = state.ui.explainNotesOpen;
  const noteText = store.getCurrentExplainNote();
  const stepBadge = stepInfo
    ? `Paso ${stepInfo.index + 1}/${stepInfo.total}`
    : state.mode.startsWith('part')
      ? `PARTE ${state.mode.replace('part', '')}`
      : 'Pizarra';

  const notesDrawer = notesOpen
    ? `
      <div class="explain-notes-pop" role="region" aria-label="Notas del entrenador">
        <div class="explain-notes-head">
          <span>📝 Chuleta entrenador ${stepInfo ? `· ${escapeHtml(stepInfo.step?.label || stepBadge)}` : ''}</span>
          <button type="button" class="icon-btn-xs" data-action="explain:toggleNotes" aria-label="Cerrar notas">${icon('close', 'hud-ico-xs')}</button>
        </div>
        <p class="explain-notes-text">${escapeHtml(noteText)}</p>
      </div>
    `
    : '';

  container.innerHTML = `
    <div class="explain-dock-wrap">
      ${notesDrawer}
      <div class="explain-bar" role="toolbar" aria-label="Controles de Modo Explicación">
        <button type="button" class="explain-btn-lg ${notesOpen ? 'is-active' : ''}" data-action="explain:toggleNotes" title="Notas del entrenador" aria-label="Notas del entrenador">
          ${icon('note', 'hud-ico')}
        </button>

        <button type="button" class="explain-btn-lg" data-action="step:prev" ${hasSteps ? '' : 'disabled'} title="Paso anterior" aria-label="Paso anterior">
          ${icon('prev', 'hud-ico')}
        </button>

        <div class="explain-step-indicator" aria-live="polite">
          <strong>${escapeHtml(stepBadge)}</strong>
          ${stepInfo?.step?.label ? `<span>${escapeHtml(stepInfo.step.label)}</span>` : ''}
        </div>

        <button type="button" class="explain-btn-lg" data-action="step:next" ${hasSteps ? '' : 'disabled'} title="Paso siguiente" aria-label="Paso siguiente">
          ${icon('next', 'hud-ico')}
        </button>

        <button type="button" class="explain-btn-lg ${locked ? 'is-locked-on' : 'is-unlocked'}" data-action="explain:toggleLock" title="${locked ? 'Desbloquear arrastre' : 'Bloquear arrastre'}" aria-label="${locked ? 'Desbloquear táctil' : 'Bloquear táctil'}">
          ${icon(locked ? 'lock' : 'unlock', 'hud-ico')}
        </button>

        <button type="button" class="explain-btn-lg mic-btn ${state.voice.listening ? 'is-listening' : ''}" data-action="voice:mic" title="Micrófono (push-to-talk)" aria-label="Comando de voz">
          ${icon('mic', 'hud-ico')}
        </button>

        <button type="button" class="explain-btn-lg is-exit" data-action="explain:exit" title="Salir de Modo Explicación" aria-label="Salir">
          <span>Salir</span>
        </button>
      </div>
    </div>
  `;
}

function renderPartBottom(container, store, part, isCompact) {
  if (!part) return;
  const { state } = store;
  const bench = store.getBenchPlayers(part);
  const selected = state.ui.benchSwapPlayerId;
  const isLive = store.isCurrentSubWindowLive(part);
  const pendingCount = (part.pendingSubs || []).length;

  const benchChips = bench
    .map((p) => {
      const locked = p.status !== 'available';
      return `
        <button type="button" class="bench-chip ${selected === p.id ? 'is-selected' : ''} ${locked ? 'is-locked' : ''}" data-action="bench:select:${p.id}" ${locked ? 'disabled' : ''}>
          <span class="bench-disc" style="background:${state.match.homeColor}">${escapeHtml(p.primarySlot)}</span>
          <span class="bench-name">${escapeHtml(p.name)}</span>
          ${p.status === 'blue_card' ? '<span class="mini-tag is-blue">AZ</span>' : p.status === 'injured' ? '<span class="mini-tag is-inj">LES</span>' : p.status === 'red_card' ? '<span class="mini-tag is-red">R</span>' : ''}
        </button>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="hud-bottom-row is-part ${isCompact ? 'is-compact' : ''}">
      <div class="hud-pill bench-pill">
        <span class="pill-tag ${isLive ? 'is-live' : 'is-break'}">${selected ? 'PULSA TITULAR' : isLive ? 'VIVO' : 'DESCANSO'}</span>
        <div class="bench-scroll">${benchChips || '<span class="muted-xs">Sin suplentes</span>'}</div>
        ${pendingCount ? `<button type="button" class="apply-subs-btn" data-action="subs:apply:${part.id}">Aplicar ${pendingCount}</button>` : ''}
      </div>
      <div class="part-bottom-actions">
        <button type="button" class="fab-pill" data-action="drawer:playbook" title="Jugadas">${icon('book', 'hud-ico-sm')}</button>
        <button type="button" class="fab-pill" data-action="explain:toggle" title="Modo Explicación">${icon('present', 'hud-ico-sm')}</button>
        <button type="button" class="fab-pill" data-action="mode:config" title="Configuración">${icon('gear', 'hud-ico-sm')}</button>
      </div>
    </div>
  `;
}
