import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  computeBallVisualOffset,
  createTransitionPlan,
  matchTransitionPairs,
  sampleTransitionFrame,
} from '../src/engines/playMotionEngine.js';
import { createSeedPlaybook, resolvePlayToLineup } from '../src/engines/playbookEngine.js';
import { createPitchMetrics } from '../src/pitch/renderer.js';
import { renderTokensLayer } from '../src/layers/tokensLayer.js';
import { APP_VERSION, createSeedPlayers } from '../src/data/defaults.js';

function createFakeDom() {
  const makeEl = (tag) => {
    const classes = new Set();
    const attrs = {};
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
          } else if (force) {
            classes.add(c);
          } else {
            classes.delete(c);
          }
        },
        contains(c) { return classes.has(c); },
        add(c) { classes.add(c); },
        remove(c) { classes.delete(c); },
      },
      setAttribute(k, v) { attrs[k] = v; },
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
  return {
    createElement: (tag) => makeEl(tag),
    makeContainer: () => makeEl('div'),
  };
}

test('v2.15: emparejamiento por playerId evita teletransportes incluso cuando cambia id/slot entre pasos', () => {
  const fromTokens = [
    { id: 'home_ED_4', playerId: 'p7', playRole: 'RUPTURA', x: 0.40, y: 0.85 },
    { id: 'home_DC_5', playerId: 'p9', playRole: 'REMATE_1P', x: 0.72, y: 0.50 },
  ];
  // En el paso siguiente p7 cambia de slot/id a home_DC_1
  const toTokens = [
    { id: 'home_DC_1', playerId: 'p7', playRole: 'REMATE_2P', x: 0.88, y: 0.62 },
    { id: 'home_ED_2', playerId: 'p9', playRole: 'APOYO_CORTO', x: 0.66, y: 0.78 },
  ];

  const pairs = matchTransitionPairs(fromTokens, toTokens, 'home');
  assert.equal(pairs.get('home_DC_1').playerId, 'p7');
  assert.equal(pairs.get('home_DC_1').x, 0.40);
  assert.equal(pairs.get('home_ED_2').playerId, 'p9');
  assert.equal(pairs.get('home_ED_2').x, 0.72);
});

test('v2.15: motor 60fps sigue cadena de 2 pases del balón con comba, vuelo (loft), rotación y estelas de jugadores', () => {
  const play = createSeedPlaybook().find((p) => p.id === 'play_abp_cor_01'); // córner corto 2x1 -> centro curvo
  const { players } = createSeedPlayers();
  const starters = players.slice(0, 7).map((p) => p.id);

  const step0 = resolvePlayToLineup({ ...play, steps: [play.steps[0]] }, starters, players, {});
  const step1 = resolvePlayToLineup({ ...play, steps: [play.steps[1]] }, starters, players, {});

  const fromBoard = {
    homeTokens: step0.homeTokens,
    awayTokens: step0.awayTokens,
    ball: step0.ball,
    vectors: step0.drawings,
  };
  const toBoard = {
    homeTokens: step1.homeTokens,
    awayTokens: step1.awayTokens,
    ball: step1.ball,
    vectors: step1.drawings,
  };

  const plan = createTransitionPlan(fromBoard, toBoard, { durationMs: 980 });
  // Detecta la cadena de 2 pases (pase corto + centro curvo) en play_abp_cor_01
  assert.equal(plan.ball.isPassChain, true);
  assert.equal(plan.ball.segments.length, 2);

  const fStart = sampleTransitionFrame(plan, 0);
  assert.ok(Math.abs(fStart.ball.x - fromBoard.ball.x) < 1e-4);
  assert.ok(Math.abs(fStart.ball.y - fromBoard.ball.y) < 1e-4);

  const fMid = sampleTransitionFrame(plan, 0.55);
  assert.equal(fMid.ball.moving, true);
  assert.ok(fMid.ball.loft > 0.1, `esperaba loft > 0.1 en centro curvo, obtuve ${fMid.ball.loft}`);
  assert.ok(fMid.ball.spinDeg > 100, `esperaba spinDeg > 100, obtuve ${fMid.ball.spinDeg}`);
  assert.ok(fMid.ball.trail.length >= 2, 'el balón debe generar estela durante el pase');

  // Al menos un jugador local en carrera con estela
  const runningHome = [...fMid.home.values()].filter((m) => m.moving && m.trail.length >= 2);
  assert.ok(runningHome.length >= 1, 'los jugadores que corren deben tener estela de movimiento');

  const fEnd = sampleTransitionFrame(plan, 1);
  assert.ok(Math.abs(fEnd.ball.x - toBoard.ball.x) < 1e-4);
  assert.ok(Math.abs(fEnd.ball.y - toBoard.ball.y) < 1e-4);
  assert.equal(fEnd.ball.loft, 0);
  assert.equal(fEnd.vectorReveal, 1);
});

test('v2.15: balón siempre por encima de jugadores (z-index + último nodo DOM + desplazamiento visual al pie)', () => {
  // 1) CSS z-index check: .token-ball > .is-selected > .is-threat > .token-home > .token-away
  const css = fs.readFileSync(path.resolve(process.cwd(), 'src/styles/sideline.css'), 'utf8');
  const getZ = (selectorRegex) => {
    const m = css.match(selectorRegex);
    assert.ok(m, `no encontré regla CSS para ${selectorRegex}`);
    return Number(m[1]);
  };
  const zAway = getZ(/\.pitch-token\.token-away\s*\{\s*z-index:\s*(\d+)/);
  const zHome = getZ(/\.pitch-token\.token-home\s*\{\s*z-index:\s*(\d+)/);
  const zThreat = getZ(/\.pitch-token\.is-threat\s*\{\s*z-index:\s*(\d+)/);
  const zSelected = getZ(/\.pitch-token\.is-selected\s*\{\s*z-index:\s*(\d+)/);
  const zBall = getZ(/\.pitch-token\.token-ball\s*\{\s*z-index:\s*(\d+)/);
  assert.ok(zBall > zSelected && zSelected > zThreat && zThreat > zHome && zHome > zAway, `jerarquía z-index inválida: ball=${zBall}, sel=${zSelected}, home=${zHome}`);

  // 2) Anti-overlap visual offset when ball sits right on top of a player
  const overlapped = computeBallVisualOffset({ x: 200, y: 300 }, [{ x: 200, y: 300 }], 40, 24);
  assert.equal(overlapped.tucked, true);
  assert.ok(Math.hypot(overlapped.dx, overlapped.dy) >= 20, 'debe desplazar el balón al borde del pie');

  // No offset when ball is far from any player
  const clear = computeBallVisualOffset({ x: 200, y: 300 }, [{ x: 100, y: 100 }], 40, 24);
  assert.equal(clear.tucked, false);
  assert.equal(clear.dx, 0);
  assert.equal(clear.dy, 0);

  // 3) renderTokensLayer places ball as last DOM child with shadow + loft/spin CSS vars
  const fakeDom = createFakeDom();
  globalThis.document = { createElement: fakeDom.createElement };
  const container = fakeDom.makeContainer();
  const metrics = createPitchMetrics(400, 640);
  const { players } = createSeedPlayers();
  const state = {
    ui: { explainMode: false, explainLocked: false, screenLocked: false, teamVisible: true, rivalVisible: true },
    tool: { active: 'move' },
    overlays: { names: true, roles: false },
    match: { homeColor: '#d91b24', rival: { color: '#0ea5e9', threats: [] }, players },
  };
  const board = {
    homeTokens: [{ id: 'home_DC_1', team: 'home', slot: 'DC', playerId: players[0].id, x: 0.70, y: 0.50 }],
    awayTokens: [{ id: 'riv_1', team: 'away', slot: 'C', number: 5, x: 0.75, y: 0.50 }],
    ball: { x: 0.70, y: 0.50 }, // exactamente sobre el delantero local
    extraItems: [],
  };

  renderTokensLayer(container, state, board, metrics, { animate: false });
  assert.equal(container.lastElementChild.dataset.tokenId, 'ball');
  assert.ok(container.lastElementChild.innerHTML.includes('ball-shadow'));
  assert.ok(container.lastElementChild.className.includes('is-tucked'));

  // Even after adding another home token on subsequent render, ball stays last DOM child
  board.homeTokens.push({ id: 'home_ED_2', team: 'home', slot: 'ED', playerId: players[1].id, x: 0.65, y: 0.75 });
  renderTokensLayer(container, state, board, metrics, { animate: false });
  assert.equal(container.lastElementChild.dataset.tokenId, 'ball');

  // Verify board.ball coordinates were NOT mutated by visual offset
  assert.equal(board.ball.x, 0.70);
  assert.equal(board.ball.y, 0.50);
});

test('v2.15: APP_VERSION v2.15+ y Service Worker precachea playMotionEngine.js', () => {
  assert.match(APP_VERSION, /^(?:v2\.(1[5-9]|[2-9]\d)|v[3-9]\.\d+)$/);
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(1[5-9]|[2-9]\d)|v[3-9]\.\d+)-/);
  assert.ok(swText.includes('../src/engines/playMotionEngine.js'), 'sw.js debe precachear playMotionEngine.js');
});
