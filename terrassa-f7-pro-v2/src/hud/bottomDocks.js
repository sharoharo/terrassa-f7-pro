/**
 * Docks inferiores flotantes — cero controles duplicados y cero etiquetas truncadas.
 * En Portrait (móvil), agrupa herramientas secundarias en el submenú "Más" para
 * mantener el campo vertical despejado y legible.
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
  const isPart = PART_IDS.includes(state.mode);
  const isPortrait = state.orientation === 'portrait';

  if (isPart) {
    renderPartBottom(container, store, store.getCurrentPart(), isPortrait);
    return;
  }

  const activeTool = state.tool.active;
  const ov = state.overlays;

  if (isPortrait) {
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
      <div class="hud-bottom-row is-portrait">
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

  // Landscape bottom docks (zero duplicates across left / center / right)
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
    <div class="hud-bottom-row is-landscape">
      <!-- Left: Flow navigation -->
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

      <!-- Center: Vector tools + Moments + Config gear -->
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
          <button type="button" class="icon-btn-sm" data-action="mode:config" title="Configuración y normativa">${icon('gear', 'hud-ico-sm')}</button>
        </div>
      </div>

      <!-- Right: Overlays -->
      <aside class="hud-pill dock-right" aria-label="Capas">
        <button type="button" class="layer-btn ${ov.lanes ? 'is-active' : ''}" data-action="overlay:lanes">Carriles</button>
        <button type="button" class="layer-btn ${ov.press ? 'is-active' : ''}" data-action="overlay:press">Presión</button>
        <button type="button" class="layer-btn ${ov.block ? 'is-active' : ''}" data-action="overlay:block">Red</button>
        <button type="button" class="layer-btn ${ov.names ? 'is-active' : ''}" data-action="overlay:names">Nombres</button>
        <button type="button" class="layer-btn is-clear" data-action="overlay:clearFocus">Limpiar</button>
      </aside>
    </div>
  `;
}

function renderPartBottom(container, store, part, isPortrait) {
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
    <div class="hud-bottom-row is-part ${isPortrait ? 'is-portrait' : ''}">
      <div class="hud-pill bench-pill">
        <span class="pill-tag ${isLive ? 'is-live' : 'is-break'}">${selected ? 'PULSA TITULAR' : isLive ? 'CAMBIO VIVO' : 'DESCANSO'}</span>
        <div class="bench-scroll">${benchChips || '<span class="muted-xs">Sin suplentes</span>'}</div>
        ${pendingCount ? `<button type="button" class="apply-subs-btn" data-action="subs:apply:${part.id}">Aplicar ${pendingCount}</button>` : ''}
      </div>
      <div class="part-bottom-actions">
        <button type="button" class="fab-pill" data-action="drawer:playbook" title="Briefing de jugadas">${icon('book', 'hud-ico-sm')}</button>
        <button type="button" class="fab-pill" data-action="mode:config" title="Configuración">${icon('gear', 'hud-ico-sm')}</button>
      </div>
    </div>
  `;
}
