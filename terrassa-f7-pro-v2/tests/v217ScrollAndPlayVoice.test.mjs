import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import {
  PLAY_EXPLANATIONS,
  buildPlayNarration,
  createSeedPlaybook,
  getPlayExplanation,
  mergeMissingSeedPlays,
} from '../src/engines/playbookEngine.js';
import { computeBallVisualOffset } from '../src/engines/playMotionEngine.js';
import { SidelineStore } from '../src/state/store.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { renderPlayEditorBar } from '../src/hud/playEditorBar.js';
import { renderBottomDocks } from '../src/hud/bottomDocks.js';
import { APP_VERSION } from '../src/data/defaults.js';

function createMemoryStorage() {
  const db = { match: null, players: [], playbook: [], telemetry: [], meta: {} };
  return {
    init: async () => 'memory',
    saveMatch: async (m) => { db.match = m; return m; },
    loadActiveMatch: async () => db.match,
    savePlayers: async (p) => { db.players = p; },
    loadPlayers: async () => db.players,
    addTelemetryEvent: async (e) => { db.telemetry.push(e); },
    loadTelemetry: async (mid) => db.telemetry.filter((x) => !mid || x.matchId === mid),
    clearTelemetry: async (mid) => { db.telemetry = mid ? db.telemetry.filter((x) => x.matchId !== mid) : []; },
    savePlaybook: async (pb) => { db.playbook = pb; },
    loadPlaybook: async () => db.playbook,
    setMeta: async (k, v) => { db.meta[k] = v; },
    getMeta: async (k) => db.meta[k] ?? null,
    clearAll: async () => { db.match = null; db.players = []; db.playbook = []; db.telemetry = []; db.meta = {}; },
  };
}

function createScrollTrackingDrawerContainer() {
  let html = '';
  let sheet = null;
  const container = {
    dataset: {},
    sheetCreations: 0,
    sheetUpdates: 0,
    get innerHTML() { return html; },
    set innerHTML(val) {
      html = val;
      if (val && val.includes('drawer-sheet')) {
        container.sheetCreations += 1;
        sheet = {
          scrollTop: 0,
          _innerHTML: val,
          get innerHTML() { return this._innerHTML; },
          set innerHTML(v) {
            container.sheetUpdates += 1;
            this._innerHTML = v;
            html = v;
          },
        };
      } else {
        sheet = null;
      }
    },
    querySelector(sel) {
      if (sel === '.drawer-sheet') return sheet;
      return null;
    },
  };
  return container;
}

test('v2.17: renderDrawer conserva scrollTop y evita reconstruir el DOM si el contenido no cambia (bug scroll Playbook)', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.setDrawer('playbook');

  const container = createScrollTrackingDrawerContainer();
  renderDrawer(container, store);
  assert.equal(container.sheetCreations, 1);

  // El usuario baja haciendo scroll hasta la parte inferior del menú de jugadas
  const sheet = container.querySelector('.drawer-sheet');
  sheet.scrollTop = 640;

  // Un re-render idéntico (p. ej. paso de animación de fondo) NO debe destruir el sheet ni resetear scrollTop
  renderDrawer(container, store);
  assert.equal(container.sheetCreations, 1);
  assert.equal(container.sheetUpdates, 0);
  assert.equal(sheet.scrollTop, 640);

  // Un cambio real dentro del mismo drawer (p. ej. marcar favorita) actualiza in-place y mantiene scrollTop
  store.togglePlayFavorite('play_abp_cor_01');
  renderDrawer(container, store);
  assert.equal(container.sheetCreations, 1);
  assert.equal(container.sheetUpdates, 1);
  assert.equal(sheet.scrollTop, 640);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.17: las 26 jugadas semilla tienen explicación didáctica completa y narración natural para voz con los 7 titulares', () => {
  const seeds = createSeedPlaybook();
  assert.equal(seeds.length, 26);

  for (const play of seeds) {
    assert.ok(PLAY_EXPLANATIONS[play.id], `falta explicación semilla para ${play.id}`);
    const exp = getPlayExplanation(play);
    assert.ok(exp.goal.length >= 25, `${play.code} debe tener objetivo claro`);
    assert.ok(exp.detail.length >= 60, `${play.code} debe tener explicación detallada`);
    assert.ok(exp.tip.length >= 20, `${play.code} debe tener clave práctica`);

    const narration = buildPlayNarration(play, {
      assignments: [
        { role: 'LANZADOR_ABP', roleShort: 'ABP', playerName: 'Jairo' },
        { role: 'REMATE_1P', roleShort: '1P', playerName: 'Luc' },
      ],
    });
    const firstWord = play.title.split(/\s+/)[0];
    assert.ok(narration.includes(firstWord), `narración debe incluir inicio del título (${firstWord})`);
    assert.ok(narration.includes('Jairo'));
    assert.ok(narration.includes('Luc'));
    assert.ok(!narration.includes('🔒') && !narration.includes('×'), 'la narración debe limpiar símbolos visuales');
  }
  assert.ok(buildPlayNarration(seeds[0]).includes('2 contra 1'), 'debe convertir 2×1 a lenguaje hablado');

  // mergeMissingSeedPlays rellena explicaciones faltantes en bibliotecas antiguas sin machacar propias
  const oldPlay = { id: 'play_abp_cor_01', code: 'ABP-COR-01-CORTO', title: 'Córner', phase: 'ABP', steps: [{ roles: [] }] };
  const customWithExp = { id: 'custom_1', code: 'MIA-01', title: 'Propia', phase: 'ATA', explanation: 'Mi explicación propia', steps: [{ roles: [] }] };
  const merged = mergeMissingSeedPlays([oldPlay, customWithExp]);
  assert.ok(merged.find((p) => p.id === 'play_abp_cor_01').explanation.length >= 60);
  assert.equal(merged.find((p) => p.id === 'custom_1').explanation, 'Mi explicación propia');
});

test('v2.17: UI muestra explicación y botones Leer/Parar en Playbook, barra activa, ficha Roles y Modo Explicación', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.applyPlayToActiveBoard('play_abp_ban_01', 0);

  // 1) Playbook drawer
  store.setDrawer('playbook');
  const drawerEl = createScrollTrackingDrawerContainer();
  renderDrawer(drawerEl, store);
  assert.ok(drawerEl.innerHTML.includes('data-action="play:speak:play_abp_ban_01"'));
  assert.ok(drawerEl.innerHTML.includes('Explicación completa de la jugada'));
  assert.ok(drawerEl.innerHTML.includes('name="explanation"'));

  // 2) Active play bar + Roles card
  store.toggleActivePlayRolesCard(true);
  store.setSpeakingPlayId('play_abp_ban_01');
  const barEl = { hidden: false, className: '', innerHTML: '' };
  renderPlayEditorBar(barEl, store);
  assert.ok(barEl.innerHTML.includes('data-action="play:speakActive"'));
  assert.ok(barEl.innerHTML.includes('pe-roles-desc'));
  assert.ok(barEl.innerHTML.includes('Parar voz'));

  // 3) Explain Mode dock
  store.toggleExplainMode(true);
  const dockEl = { hidden: false, className: '', innerHTML: '' };
  renderBottomDocks(dockEl, store);
  assert.ok(dockEl.innerHTML.includes('data-action="play:speakActive"'));

  // 4) Reproducción en bucle (recordHistory: false) NO infla la pila de Deshacer
  const undoBefore = store.getUndoCount();
  store.applyPlayToActiveBoard('play_abp_ban_01', 1, { recordHistory: false });
  store.applyPlayToActiveBoard('play_abp_ban_01', 2, { recordHistory: false });
  assert.equal(store.getUndoCount(), undoBefore);

  // 5) Custom play saves & updates custom explanation
  const saved = store.saveCurrentBoardAsPlay({
    code: 'PROP-VOZ',
    title: 'Salida rápida',
    phase: 'SAL',
    notes: 'Consigna corta',
    explanation: 'Explicación larga de prueba para leer al equipo.',
  });
  assert.equal(saved.explanation, 'Explicación larga de prueba para leer al equipo.');
  store.updatePlayMeta(saved.id, { explanation: 'Explicación actualizada.' });
  assert.equal(store.state.playbook.find((p) => p.id === saved.id).explanation, 'Explicación actualizada.');

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.17: balón en banda derecha se desplaza hacia el interior del campo y sw.js sube a v2.17+', () => {
  // Balón junto a banda derecha (x=355 en un campo hasta maxX=360) encima del sacador -> empuja hacia izquierda (dx < 0)
  const offRight = computeBallVisualOffset(
    { x: 355, y: 200 },
    [{ x: 355, y: 200 }],
    30,
    17,
    { minX: 10, maxX: 360, minY: 20, maxY: 540 }
  );
  assert.equal(offRight.tucked, true);
  assert.ok(offRight.dx < 0, `esperaba desplazamiento hacia el interior (dx < 0), obtuve ${offRight.dx}`);

  assert.match(APP_VERSION, /^(?:v2\.(1[7-9]|[2-9]\d)|v[3-9]\.\d+)$/);
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(1[7-9]|[2-9]\d)|v[3-9]\.\d+)-/);
});
