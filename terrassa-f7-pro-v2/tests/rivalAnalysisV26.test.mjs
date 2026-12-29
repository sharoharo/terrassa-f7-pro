import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { setTimeout, clearTimeout };

import { SidelineStore } from '../src/state/store.js';
import { createSeedPlaybook, rankPlaysForRival, resolvePlayToLineup } from '../src/engines/playbookEngine.js';
import { VoiceCommands } from '../src/services/voiceCommands.js';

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

function makeStore() {
  return new SidelineStore(createMemoryStorage());
}

function createFakeCoach() {
  const spoken = [];
  return {
    spoken,
    say(text, opts = {}) {
      spoken.push({ text, opts });
      return true;
    },
    stopAll() {},
    repeatLast() {},
  };
}

test('v2.6: rankPlaysForRival prioriza jugadas por esquema, bloque y etiquetas de peligro', () => {
  const playbook = createSeedPlaybook('test-team');
  const ranked = rankPlaysForRival(playbook, {
    formation: '2-2-2',
    style: { block: 'high', buildUp: 'short', transitions: 'fast' },
    threats: [{ pieceId: 'riv_7', zone: 'Centro', tags: ['Velocidad', 'Gol'] }],
  });

  assert.equal(ranked.length, 18);
  assert.ok(ranked[0].matchesRival);
  assert.ok(ranked[0].score >= 6, `Esperaba score alto vs 2-2-2 alto + Velocidad/Gol, obtuve ${ranked[0].score}`);
  assert.ok(ranked[0].matchReasons.some((r) => r.includes('2-2-2')));
  assert.ok(ranked[0].matchReasons.some((r) => r.includes('bloque alto')));
  assert.equal(ranked[0].play.code, 'TOF-CON-01-ESP');
});

test('v2.6: resolvePlayToLineup respeta bloqueos manuales (🔒) y avisa si el jugador no está en el campo', () => {
  const store = makeStore();
  const play = store.state.playbook.find((p) => p.id === 'play_abp_cor_01');
  const board = store.getActiveBoard();
  const starters = board.homeTokens.map((t) => t.playerId).filter(Boolean);
  const benchPlayer = store.state.match.players.find((p) => !starters.includes(p.id));
  const nonGkStarter = store.state.match.players.find(
    (p) => starters.includes(p.id) && p.primaryPos !== 'P'
  );

  // Lock a valid starter on pitch
  const resLocked = resolvePlayToLineup(play, starters, store.state.match.players, store.state.match.matrix, {
    LANZADOR_ABP: nonGkStarter.id,
  });
  const abpAssign = resLocked.assignments.find((a) => a.role === 'LANZADOR_ABP');
  assert.equal(abpAssign.playerId, nonGkStarter.id);
  assert.equal(abpAssign.locked, true);
  assert.equal(abpAssign.reason, 'Fijado manual');
  assert.equal(resLocked.warnings.length, 0);
  const abpTok = resLocked.homeTokens.find((t) => t.playRole === 'LANZADOR_ABP');
  assert.equal(abpTok.roleLocked, true);

  // Lock a bench player (not on pitch) -> must warn and still fill with an active starter
  assert.ok(benchPlayer, 'Se esperaba al menos un suplente');
  const resBench = resolvePlayToLineup(play, starters, store.state.match.players, store.state.match.matrix, {
    LANZADOR_ABP: benchPlayer.id,
  });
  const abpFallback = resBench.assignments.find((a) => a.role === 'LANZADOR_ABP');
  assert.ok(abpFallback.playerId && abpFallback.playerId !== benchPlayer.id);
  assert.equal(abpFallback.locked, false);
  assert.ok(resBench.warnings.some((w) => w.includes(benchPlayer.name)));
});

test('v2.6: setPlayRoleLock, togglePlayRoleLock y clearPlayRoleLocks re-adaptan la jugada activa', () => {
  const store = makeStore();
  const playId = 'play_abp_cor_01';
  store.applyPlayToActiveBoard(playId, 0);
  const board = store.getActiveBoard();
  const nonGk = board.homeTokens.find((t) => t.slot !== 'P' && t.playerId);
  const targetPid = nonGk.playerId;

  store.setPlayRoleLock(playId, 'REMATE_2P', targetPid);
  const play = store.state.playbook.find((p) => p.id === playId);
  assert.equal(play.lockedRoles.REMATE_2P, targetPid);
  const tok = store.getActiveBoard().homeTokens.find((t) => t.playRole === 'REMATE_2P');
  assert.equal(tok.playerId, targetPid);
  assert.equal(tok.roleLocked, true);

  const toggled = store.togglePlayRoleLock(playId, 'REMATE_2P', targetPid);
  assert.equal(toggled.locked, false);
  assert.equal(play.lockedRoles.REMATE_2P, undefined);

  store.setPlayRoleLock(playId, 'REMATE_2P', targetPid);
  store.clearPlayRoleLocks(playId);
  assert.deepEqual(play.lockedRoles, {});
});

test('v2.6: cada cambio en el rival genera una propuesta reactiva nueva en getActiveAutomations()', () => {
  const store = makeStore();
  store.setRivalFormation('2-2-2');
  const a1 = store.getActiveAutomations().find((s) => s.trigger === 'rival_change');
  assert.ok(a1, 'Debe aparecer propuesta reactiva al cambiar esquema rival');
  assert.match(a1.headline, /2-2-2/);

  // Dismiss proposal, then change rival block -> fresh analysis must re-appear
  store.dismissSuggestion(a1);
  assert.equal(store.getActiveAutomations().some((s) => s.trigger === 'rival_change'), false);

  store.updateRivalStyle({ block: 'high' });
  const a2 = store.getActiveAutomations().find((s) => s.trigger === 'rival_change');
  assert.ok(a2, 'Debe aparecer nueva propuesta tras cambiar el bloque rival');
  assert.match(a2.headline, /bloque alto/);
  assert.ok(a2.recommendedPlayId, 'Debe adjuntar una jugada recomendada vs rival');

  // Toggle danger threat -> refreshes analysis
  const rivId = store.getActiveBoard().awayTokens[6].id;
  store.toggleRivalThreat(rivId);
  const a3 = store.getActiveAutomations().find((s) => s.trigger === 'rival_change');
  assert.ok(a3 && a3.headline.includes('peligro marcado'));

  // Apply proposal -> clears rival_change suggestion
  const applied = store.applySuggestion(a3);
  assert.equal(applied, true);
  assert.equal(store.getActiveAutomations().some((s) => s.trigger === 'rival_change'), false);
});

test('v2.6: comando de voz "¿qué hago?" habla propuesta activa o literalmente "Nada." si no hay ninguna', () => {
  const store = makeStore();
  const coach = createFakeCoach();
  const vc = new VoiceCommands({ store, coach });

  // Clean state aligned with balanced rival & formation 'free' -> no proposal -> must say "Nada."
  store.state.match.rival.formation = 'free';
  store.state.match.rival.style = { block: 'mid', buildUp: 'short', transitions: 'balanced' };
  store.state.match.rival.threats = [];
  store.state.ui.lastRivalAnalysis = null;
  store.state.match.clock.elapsedSec = 0;

  const r1 = vc.executeTranscript('¿qué hago?');
  assert.equal(r1.ok, true);
  assert.equal(r1.intent, 'query_advice');
  assert.equal(r1.hasProposal, false);
  assert.equal(coach.spoken[coach.spoken.length - 1].text, 'Nada.');

  // Now change rival -> proposal becomes active -> "¿qué hago?" speaks actionable recommendation
  store.setRivalFormation('2-3-1');
  const r2 = vc.executeTranscript('que hago');
  assert.equal(r2.ok, true);
  assert.equal(r2.intent, 'query_advice');
  assert.equal(r2.hasProposal, true);
  assert.notEqual(coach.spoken[coach.spoken.length - 1].text, 'Nada.');
  assert.match(coach.spoken[coach.spoken.length - 1].text, /2-3-1|3-2-1|DEF/i);
});
