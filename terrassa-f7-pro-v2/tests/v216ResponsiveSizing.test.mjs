import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { createPitchMetrics } from '../src/pitch/renderer.js';
import { computeResponsiveTokenSizes, renderTokensLayer } from '../src/layers/tokensLayer.js';
import { APP_VERSION, createSeedPlayers } from '../src/data/defaults.js';

function createFakeDom() {
  const makeEl = (tag) => {
    const classes = new Set();
    const styleProps = {};
    const el = {
      tagName: tag.toUpperCase(),
      dataset: {},
      children: [],
      innerHTML: '',
      className: '',
      style: {
        transform: '',
        setProperty(k, v) { styleProps[k] = v; },
        getPropertyValue(k) { return styleProps[k] || ''; },
      },
      classList: {
        toggle(c, force) {
          if (force === undefined) {
            if (classes.has(c)) classes.delete(c);
            else classes.add(c);
          } else if (force) classes.add(c);
          else classes.delete(c);
        },
        contains(c) { return classes.has(c); },
      },
      appendChild(child) {
        const idx = el.children.indexOf(child);
        if (idx >= 0) el.children.splice(idx, 1);
        el.children.push(child);
        child.parentElement = el;
        return child;
      },
      remove() {
        if (!el.parentElement) return;
        const idx = el.parentElement.children.indexOf(el);
        if (idx >= 0) el.parentElement.children.splice(idx, 1);
        el.parentElement = null;
      },
      get lastElementChild() {
        return el.children[el.children.length - 1] || null;
      },
      querySelector(sel) {
        const m = sel.match(/^\[data-token-id="([^"]+)"\]$/);
        if (m) return el.children.find((c) => c.dataset.tokenId === m[1]) || null;
        return null;
      },
      querySelectorAll() {
        return [];
      },
    };
    return el;
  };
  return { createElement: (tag) => makeEl(tag), makeContainer: () => makeEl('div') };
}

test('v2.16: dimensiones de jugadores, balón y satélites escalan progresivamente de móvil compacto a tablet', () => {
  const compactPhone = computeResponsiveTokenSizes(createPitchMetrics(360, 540));
  const stdPhone = computeResponsiveTokenSizes(createPitchMetrics(412, 680));
  const tablet = computeResponsiveTokenSizes(createPitchMetrics(768, 920));

  // En móvil compacto/estándar las fichas son limpias y estilizadas (<= 31px) y el balón proporcionado (14-18px)
  assert.ok(compactPhone.tokenSize >= 24 && compactPhone.tokenSize <= 29, `compactPhone tokenSize=${compactPhone.tokenSize}`);
  assert.ok(compactPhone.ballSize >= 14 && compactPhone.ballSize <= 17, `compactPhone ballSize=${compactPhone.ballSize}`);
  assert.equal(compactPhone.isDenseMobile, true);

  assert.ok(stdPhone.tokenSize >= compactPhone.tokenSize && stdPhone.tokenSize <= 33, `stdPhone tokenSize=${stdPhone.tokenSize}`);
  assert.ok(stdPhone.ballSize >= compactPhone.ballSize && stdPhone.ballSize <= 19, `stdPhone ballSize=${stdPhone.ballSize}`);

  // En tablet crecen con proporción natural
  assert.ok(tablet.tokenSize > stdPhone.tokenSize && tablet.tokenSize >= 38 && tablet.tokenSize <= 46, `tablet tokenSize=${tablet.tokenSize}`);
  assert.ok(tablet.ballSize > stdPhone.ballSize && tablet.ballSize >= 22 && tablet.ballSize <= 26, `tablet ballSize=${tablet.ballSize}`);
  assert.equal(tablet.isDenseMobile, false);

  // Bordes y tipografía también más finos en móvil que en tablet
  assert.ok(compactPhone.discBorderPx < tablet.discBorderPx);
  assert.ok(compactPhone.nameFontPx < tablet.nameFontPx);
  assert.ok(compactPhone.badgeSize < tablet.badgeSize);
  assert.ok(compactPhone.loftPx < tablet.loftPx);
});

test('v2.16: Zoom medio campo y Modo Explicación aumentan ligeramente sin saturar el móvil', () => {
  const fullMobile = computeResponsiveTokenSizes(createPitchMetrics(375, 620, { pitchZoom: 'full' }));
  const zoomMobile = computeResponsiveTokenSizes(createPitchMetrics(375, 620, { pitchZoom: 'attack' }));
  const explainMobile = computeResponsiveTokenSizes(createPitchMetrics(375, 620, { explainMode: true }), { explainMode: true });

  assert.ok(zoomMobile.tokenSize >= fullMobile.tokenSize);
  assert.ok(explainMobile.tokenSize >= fullMobile.tokenSize && explainMobile.tokenSize <= 33);
});

test('v2.16: renderTokensLayer aplica variables CSS responsivas, clase is-compact-pitch y mantiene caché sw.js v2.16+', () => {
  const fakeDom = createFakeDom();
  globalThis.document = { createElement: fakeDom.createElement };
  const container = fakeDom.makeContainer();
  const metrics = createPitchMetrics(360, 560);
  const { players } = createSeedPlayers();
  const state = {
    ui: { explainMode: false, explainLocked: false, screenLocked: false, teamVisible: true, rivalVisible: true },
    tool: { active: 'move' },
    overlays: { names: true, roles: false },
    match: { homeColor: '#d91b24', rival: { color: '#0ea5e9', threats: [] }, players },
  };
  const board = {
    homeTokens: [{ id: 'home_DC_1', team: 'home', slot: 'DC', playerId: players[0].id, x: 0.70, y: 0.50 }],
    awayTokens: [],
    ball: { x: 0.50, y: 0.50 },
    extraItems: [{ id: 'cone_1', x: 0.30, y: 0.30 }],
  };

  renderTokensLayer(container, state, board, metrics);
  assert.equal(container.classList.contains('is-compact-pitch'), true);
  assert.ok(container.style.getPropertyValue('--token-size').endsWith('px'));
  assert.ok(container.style.getPropertyValue('--ball-size').endsWith('px'));
  assert.ok(container.style.getPropertyValue('--cone-size').endsWith('px'));
  assert.ok(container.style.getPropertyValue('--token-border').endsWith('px'));
  assert.ok(container.style.getPropertyValue('--token-name-fs').endsWith('px'));
  assert.ok(container.style.getPropertyValue('--ball-loft-px').endsWith('px'));

  assert.match(APP_VERSION, /^(?:v2\.(1[6-9]|[2-9]\d)|v[3-9]\.\d+)$/);
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(1[6-9]|[2-9]\d)|v[3-9]\.\d+)-/);
});
