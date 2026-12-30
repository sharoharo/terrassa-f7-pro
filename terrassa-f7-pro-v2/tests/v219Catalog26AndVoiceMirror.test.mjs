import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import { APP_VERSION } from '../src/data/defaults.js';
import {
  createSeedPlaybook,
  mergeMissingSeedPlays,
  SEED_RIVAL_META,
  PLAY_EXPLANATIONS,
  rankPlaysForRival,
  resolvePlayToLineup,
  mirrorSpanishSideText,
  getPlayExplanation,
  buildPlayNarration,
} from '../src/engines/playbookEngine.js';
import { SidelineStore } from '../src/state/store.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { renderPlayEditorBar } from '../src/hud/playEditorBar.js';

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

function fakeContainer() {
  return { hidden: false, className: '', innerHTML: '' };
}

test('v2.19: catálogo amplía de 18 a 26 jugadas con las 8 secuencias exactas, pasos, metadatos rival y explicaciones', () => {
  const seeds = createSeedPlaybook();
  assert.equal(seeds.length, 26);

  const expectedNew = [
    { id: 'play_tdf_inf_02', code: 'TDF-INF-02-AZUL', phase: 'T-DF', steps: 2 },
    { id: 'play_tdf_con_03', code: 'TDF-CON-03-PRE',  phase: 'T-DF', steps: 2 },
    { id: 'play_sal_lar_04', code: 'SAL-LAR-04-DES',  phase: 'SAL',  steps: 2 },
    { id: 'play_sal_ban_05', code: 'SAL-BAN-05-DEF',  phase: 'SAL',  steps: 2 },
    { id: 'play_abp_cor_03', code: 'ABP-COR-03-RAS',  phase: 'ABP',  steps: 2 },
    { id: 'play_abp_fal_03', code: 'ABP-FAL-03-BAR',  phase: 'ABP',  steps: 3 },
    { id: 'play_ata_cen_03', code: 'ATA-CEN-03-ROT',  phase: 'ATA',  steps: 3 },
    { id: 'play_def_fal_02', code: 'DEF-FAL-02-Zon',  phase: 'DEF',  steps: 2 },
  ];

  for (const spec of expectedNew) {
    const play = seeds.find((p) => p.id === spec.id);
    assert.ok(play, `falta jugada ${spec.code}`);
    assert.equal(play.code, spec.code, `código exacto debe ser ${spec.code}`);
    assert.equal(play.phase, spec.phase, `fase incorrecta para ${spec.code}`);
    assert.equal(play.steps.length, spec.steps, `${spec.code} debe tener ${spec.steps} pasos`);
    for (const st of play.steps) {
      assert.equal(st.roles.length, 7, `${spec.code} paso "${st.label}" debe tener 7 roles`);
      assert.equal(st.awayTokens.length, 7, `${spec.code} paso "${st.label}" debe tener 7 rivales`);
      assert.ok(st.ball && typeof st.ball.x === 'number' && typeof st.ball.y === 'number');
    }

    const meta = SEED_RIVAL_META[spec.id];
    assert.ok(meta, `falta SEED_RIVAL_META para ${spec.code}`);
    assert.ok(Array.isArray(meta.vsFormations) && meta.vsFormations.length >= 1);
    assert.ok(Array.isArray(meta.vsBlocks) && meta.vsBlocks.length >= 1);
    assert.ok(Array.isArray(meta.vsTags) && meta.vsTags.length >= 1);
    assert.ok(play.rivalTip && play.rivalTip.length >= 20, `${spec.code} requiere rivalTip`);

    const exp = PLAY_EXPLANATIONS[spec.id];
    assert.ok(exp && exp.goal.length >= 25 && exp.detail.length >= 60 && exp.tip.length >= 20, `falta explicación para ${spec.code}`);
  }

  // Upgrade desde biblioteca v2.18 (18 jugadas) conserva ediciones e inyecta las 8 nuevas
  const old18 = seeds.slice(0, 18).map((p, i) => (i === 0 ? { ...p, title: 'Mi córner v2.18' } : p));
  const merged = mergeMissingSeedPlays(old18);
  assert.equal(merged.length, 26);
  assert.equal(merged[0].title, 'Mi córner v2.18');
  for (const spec of expectedNew) {
    assert.ok(merged.some((p) => p.code === spec.code), `mergeMissingSeedPlays debe añadir ${spec.code}`);
  }
});

test('v2.19: espejo ⇄ invierte izquierda/derecha en texto y locución, sin abreviaturas en las 26 jugadas', () => {
  assert.equal(
    mirrorSpanishSideText('Sale por banda derecha y cambia al carril izquierdo con extremo derecho'),
    'Sale por banda izquierda y cambia al carril derecho con extremo izquierdo'
  );
  assert.equal(
    mirrorSpanishSideText('Derecha arriba, Izquierda abajo, Izq. y Der.'),
    'Izquierda arriba, Derecha abajo, Der. y Izq.'
  );

  const seeds = createSeedPlaybook();
  const abbrevPattern = /\b(ABP|T-DF|T-OF|SAL|ATA|DEF|DC|DD|DI|ED|EI|1P|2P|POR|COB|BLO|REC|RUP|APO|vs)\b|[×🔒]/;

  for (const play of seeds) {
    const normalNarration = buildPlayNarration(play, {
      assignments: [
        { role: 'LANZADOR_ABP', roleShort: 'ABP', playerName: 'Jairo' },
        { role: 'REMATE_1P', roleShort: '1P', playerName: 'Luc' },
      ],
      mirrored: false,
    });
    const mirroredNarration = buildPlayNarration(play, {
      assignments: [
        { role: 'LANZADOR_ABP', roleShort: 'ABP', playerName: 'Jairo' },
        { role: 'REMATE_1P', roleShort: '1P', playerName: 'Luc' },
      ],
      mirrored: true,
    });
    assert.ok(
      !abbrevPattern.test(normalNarration),
      `abreviatura detectada en locución normal de ${play.code}: ${normalNarration}`
    );
    assert.ok(
      !abbrevPattern.test(mirroredNarration),
      `abreviatura detectada en locución espejo de ${play.code}: ${mirroredNarration}`
    );
  }

  // Jugada con referencias claras izquierda/derecha (SAL-BAN-05-DEF)
  const banPlay = seeds.find((p) => p.code === 'SAL-BAN-05-DEF');
  const expNormal = getPlayExplanation(banPlay, { mirrored: false });
  const expMirror = getPlayExplanation(banPlay, { mirrored: true });
  assert.notEqual(expNormal.detail, expMirror.detail);

  const narNormal = buildPlayNarration(banPlay, { mirrored: false });
  const narMirror = buildPlayNarration(banPlay, { mirrored: true });
  assert.notEqual(narNormal, narMirror);
  assert.ok(narNormal.toLowerCase().includes('derecha'));
  assert.ok(narMirror.toLowerCase().includes('izquierda'));
});

test('v2.19: selector de jugadas marca roles clave ausentes/sancionados y mantiene acceso rápido a Adaptar 7', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  const board = store.getActiveBoard();
  const starters = board.homeTokens.map((t) => t.playerId).filter(Boolean);
  const nonGkId = starters.find((id) => {
    const p = store.state.match.players.find((x) => x.id === id);
    return p && !p.isGK;
  });
  const benchPlayer = store.state.match.players.find((p) => !starters.includes(p.id) && !p.isGK);

  // 1) Fijar lanzador ausente en ABP-COR-03-RAS + sancionar titular con tarjeta azul
  const cor3 = store.state.playbook.find((p) => p.code === 'ABP-COR-03-RAS');
  cor3.lockedRoles = { LANZADOR_ABP: benchPlayer.id };
  const sanctionedPlayer = store.state.match.players.find((p) => p.id === nonGkId);
  sanctionedPlayer.status = 'blue_card';

  const ranked = rankPlaysForRival(store.state.playbook, store.state.match.rival, {
    activeStarters: starters,
    players: store.state.match.players,
  });
  const cor3Rank = ranked.find((r) => r.play.id === cor3.id);
  assert.equal(cor3Rank.hasKeyRoleIssue, true);
  assert.ok(
    cor3Rank.keyRoleAlerts.some((a) => a.includes('Lanzador fijado')),
    'debe alertar de lanzador fijado ausente'
  );
  assert.ok(
    cor3Rank.keyRoleAlerts.some((a) => a.includes('tarjeta azul')),
    'debe alertar de titular en campo sancionado con tarjeta azul'
  );

  // 2) Renderizar Playbook drawer y comprobar alertas + botón rápido Adaptar 7 + Restaurar 26 ejemplos
  store.setDrawer('playbook');
  const drawerEl = fakeContainer();
  renderDrawer(drawerEl, store);
  assert.ok(drawerEl.innerHTML.includes('has-role-alert'));
  assert.ok(drawerEl.innerHTML.includes('rival-fit-warn'));
  assert.ok(drawerEl.innerHTML.includes('tarjeta azul'));
  assert.ok(drawerEl.innerHTML.includes('Adaptar 7'));
  assert.ok(drawerEl.innerHTML.includes('Restaurar 26 ejemplos'));

  // 3) Barra activa con espejo ⇄ refleja explicación invertida y botón play:readapt (Adaptar 7)
  store.applyPlayToActiveBoard('play_sal_ban_05', 0);
  store.toggleActivePlayRolesCard(true);
  const barEl = fakeContainer();
  renderPlayEditorBar(barEl, store);
  const htmlNormal = barEl.innerHTML;
  assert.ok(htmlNormal.includes('data-action="play:readapt"'));
  assert.ok(htmlNormal.includes('Adaptar '));

  store.toggleActivePlayMirror();
  renderPlayEditorBar(barEl, store);
  const htmlMirror = barEl.innerHTML;
  assert.ok(htmlMirror.includes('(⇄)'));
  assert.notEqual(htmlNormal, htmlMirror);

  // 4) resolvePlayToLineup sigue adaptando las 8 jugadas nuevas a los 7 titulares
  const playFal3 = store.state.playbook.find((p) => p.code === 'ABP-FAL-03-BAR');
  const adapted = resolvePlayToLineup(playFal3, starters, store.state.match.players, store.state.match.matrix);
  assert.equal(adapted.homeTokens.length, 7);
  assert.equal(adapted.assignments.length, 7);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.19: versión v2.19+ y caché sw.js actualizados', () => {
  assert.match(APP_VERSION, /^(?:v2\.(19|[2-9]\d)|v[3-9]\.\d+)$/);
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(19|[2-9]\d)|v[3-9]\.\d+)-/);
});
