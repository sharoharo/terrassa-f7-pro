import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import {
  evaluateLineupMatchups,
  evaluateSanctionDomino,
  validateSubFutureImpact,
} from '../src/engines/lineupEngine.js';
import {
  createSeedPlaybook,
  rankPlaysForRival,
} from '../src/engines/playbookEngine.js';
import {
  evaluateMatchAutomations,
  isSuggestionSuppressed,
  scoreSuggestionPriority,
} from '../src/services/matchAutomations.js';
import { VoiceCoach, evaluateVoiceAlerts } from '../src/services/voiceCoach.js';
import { SidelineStore } from '../src/state/store.js';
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

test('v2.18 Caso 1: matchupScore detecta desajuste de banda por Velocidad y expone motivo corto para ASSISTANT y voiceCoach', async () => {
  const players = [
    { id: 'p1', name: 'Akon', dorsal: 1, isGK: true, primaryPos: 'P', skills: { ritmo: 2, gol: 1, defensa: 4, pase: 4, unoVsUno: 2, balonParado: 2 } },
    { id: 'p2', name: 'LentoDD', dorsal: 2, primaryPos: 'DD', skills: { ritmo: 2, gol: 2, defensa: 3, pase: 3, unoVsUno: 2, balonParado: 2 } },
    { id: 'p3', name: 'Central', dorsal: 4, primaryPos: 'C', skills: { ritmo: 3, gol: 2, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 4 } },
    { id: 'p4', name: 'LatIzq', dorsal: 3, primaryPos: 'DI', skills: { ritmo: 4, gol: 2, defensa: 4, pase: 3, unoVsUno: 3, balonParado: 2 } },
    { id: 'p5', name: 'ExtD', dorsal: 7, primaryPos: 'ED', skills: { ritmo: 4, gol: 3, defensa: 2, pase: 3, unoVsUno: 4, balonParado: 3 } },
    { id: 'p6', name: 'ExtI', dorsal: 11, primaryPos: 'EI', skills: { ritmo: 4, gol: 3, defensa: 3, pase: 4, unoVsUno: 4, balonParado: 3 } },
    { id: 'p7', name: 'Punta', dorsal: 9, primaryPos: 'DC', skills: { ritmo: 4, gol: 5, defensa: 2, pase: 3, unoVsUno: 4, balonParado: 2 } },
  ];
  const homeTokens = [
    { id: 'h0', slot: 'P',  playerId: 'p1', x: 0.10, y: 0.50 },
    { id: 'h1', slot: 'DD', playerId: 'p2', x: 0.30, y: 0.80 },
    { id: 'h2', slot: 'C',  playerId: 'p3', x: 0.32, y: 0.50 },
    { id: 'h3', slot: 'DI', playerId: 'p4', x: 0.30, y: 0.20 },
    { id: 'h4', slot: 'ED', playerId: 'p5', x: 0.62, y: 0.80 },
    { id: 'h5', slot: 'EI', playerId: 'p6', x: 0.62, y: 0.20 },
    { id: 'h6', slot: 'DC', playerId: 'p7', x: 0.78, y: 0.50 },
  ];
  const awayTokens = [
    { id: 'riv_9', slot: 'DC', number: 9, x: 0.35, y: 0.82 },
  ];
  const threats = [{ pieceId: 'riv_9', zone: 'Der.', tags: ['Velocidad'] }];

  const res = evaluateLineupMatchups({ homeTokens, awayTokens, players, threats });
  assert.ok(res.matchupScore < 90, `esperaba penalización en matchupScore, obtuve ${res.matchupScore}`);
  assert.ok(res.topAlert, 'debe generar alerta principal');
  assert.equal(res.topAlert.tag, 'Velocidad');
  assert.equal(res.topAlert.zone, 'Der.');
  assert.match(res.topAlert.shortCue, /banda derecha/i);
  assert.ok(res.topAlert.shortCue.split(/\s+/).length <= 8, `motivo debe ser <= 8 palabras: "${res.topAlert.shortCue}"`);

  // También detecta ausencia de especialista ABP cuando estamos en momento ABP
  const noAbpPlayers = players.map((p) => ({ ...p, skills: { ...p.skills, balonParado: 2 } }));
  const abpGap = evaluateLineupMatchups({ homeTokens, awayTokens: [], players: noAbpPlayers, threats: [], activeMoment: 'ABP' });
  assert.ok(abpGap.xiGaps.some((g) => g.gapType === 'balonParado'));

  // Integración en store + voiceCoach
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.setMode('part1');
  const part = store.getCurrentPart();
  const ddTok = part.homeTokens.find((t) => t.slot === 'DD');
  const ddPlayer = store.getPlayerById(ddTok.playerId);
  ddPlayer.skills.ritmo = 2;
  const rivalTok = part.awayTokens[0];
  rivalTok.x = 0.34;
  rivalTok.y = 0.84;
  store.state.match.rival.threats = [{ pieceId: rivalTok.id, zone: 'Der.', tags: ['Velocidad'] }];

  const autos = store.getActiveAutomations();
  const gapSug = autos.find((a) => a.trigger === 'matchup_gap');
  assert.ok(gapSug, 'ASSISTANT debe exponer la sugerencia matchup_gap');
  assert.ok(gapSug.priorityScore > 0);

  const spoken = [];
  const coach = new VoiceCoach({ getSettings: () => ({ mode: 'all', muteInExplain: false, explainMode: false }) });
  coach.say = (txt) => { spoken.push(txt); return true; };
  evaluateVoiceAlerts(store, coach, 'rival');
  assert.ok(spoken.some((s) => /banda derecha/i.test(s)), `voiceCoach debe leer el motivo corto, leyó: ${spoken.join(' | ')}`);
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.18 Caso 2: validador futuro detecta riesgo de mínimo de partes, efecto dominó ABP y fusión de crisis simultánea', async () => {
  const players = Array.from({ length: 9 }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Jug${i + 1}`,
    dorsal: i + 1,
    isGK: i === 0,
    available: true,
    status: 'available',
    primaryPos: ['P', 'DI', 'C', 'DD', 'EI', 'ED', 'DC', 'C', 'ED'][i],
    secondaryPos: ['C'],
    skills: {
      ritmo: 3,
      gol: 3,
      defensa: 3,
      pase: i === 2 ? 5 : 3,
      unoVsUno: 3,
      balonParado: i === 2 ? 5 : i === 7 ? 4 : 2,
    },
  }));

  // Parte 3 de 4 (solo queda 1 parte tras P3). Jug8 (banquillo) lleva 0 partes jugadas -> si sale Jug3 (0 partes en P1-P2) en cambio pre-parte, ambos quedan sin margen para min 2 partes
  const parts = {
    part1: { homeTokens: players.slice(0, 7).map((p, idx) => ({ id: `h_${idx}`, slot: p.primaryPos, playerId: p.id })), stints: [] },
    part2: { homeTokens: players.slice(0, 7).map((p, idx) => ({ id: `h_${idx}`, slot: p.primaryPos, playerId: p.id })), stints: [] },
    part3: { homeTokens: [players[0], players[1], players[2], players[3], players[4], players[5], players[6]].map((p, idx) => ({ id: `h_${idx}`, slot: p.primaryPos, playerId: p.id })), stints: [] },
    part4: { homeTokens: players.slice(0, 7).map((p, idx) => ({ id: `h_${idx}`, slot: p.primaryPos, playerId: p.id })), stints: [] },
  };
  const rules = { periodCount: 4, minPeriodsPerPlayer: 2, strictNormative: true, blueCardLocksRest: true };

  // Si en P3 metemos a Jug9 (0p) en vez de Jug8 (0p), Jug8 queda con 0p y solo 1 parte restante (maxReachable 1 < 2)
  const impact = validateSubFutureImpact({
    parts,
    players,
    rules,
    currentPeriod: 3,
    outPlayerId: 'p7',
    inPlayerId: 'p9',
    isLive: false,
  });
  assert.equal(impact.ok, false);
  assert.ok(impact.atRiskPlayers.some((r) => r.player.id === 'p8'), 'debe detectar que Jug8 queda sin margen para cumplir 2 partes');
  assert.match(impact.reason, /Riesgo mínimo 2p/);

  // Efecto dominó: Jug3 (especialista ABP:5 y salida:5) recibe tarjeta azul
  players[2].status = 'blue_card';
  const domino = evaluateSanctionDomino({
    part: parts.part3,
    parts,
    players,
    matrix: {},
    rules,
    currentPeriod: 3,
    lockedPlayerId: 'p3',
    slot: 'C',
  });
  assert.ok(domino.suggestedPlayer, 'debe proponer un relevo');
  assert.ok(domino.nextAbpOwner, 'debe reasignar responsabilidad de ABP al salir el especialista');
  assert.ok(domino.dominoSummary.includes('ABP →'));

  // Crisis simultánea: tarjeta azul + 2 goles seguidos del rival en misma parte -> 1 sola acción secuencial `crisis_fused`
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.setMode('part1');
  const p1 = store.getCurrentPart();
  const fieldTok = p1.homeTokens.find((t) => t.slot !== 'P' && t.playerId);
  store.setPlayerStatus(fieldTok.playerId, 'blue_card');
  store.addGoal({ partId: 'part1', team: 'away', minute: 4 });
  store.addGoal({ partId: 'part1', team: 'away', minute: 6 });

  const autos = store.getActiveAutomations();
  const fused = autos.find((a) => a.trigger === 'crisis_fused');
  assert.ok(fused, 'debe fusionar tarjeta azul + racha en contra en una sola acción crisis_fused');
  assert.equal(fused.actionType, 'apply_crisis_plan');
  assert.equal(autos.some((a) => a.trigger === 'blue_card'), false, 'no debe apilar tarjeta azul separada');
  assert.equal(autos.some((a) => a.trigger === 'conceded_streak'), false, 'no debe apilar racha separada');
  assert.ok(fused.priorityScore >= scoreSuggestionPriority({ trigger: 'multi_threat' }).priorityScore);

  // Aplicar el plan de crisis ejecuta el relevo + ajuste táctico en 1 toque
  const oldPid = fieldTok.playerId;
  assert.equal(store.applySuggestion(fused), true);
  assert.notEqual(store.getCurrentPart().homeTokens.find((t) => t.id === fieldTok.id).playerId, oldPid);
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.18 Caso 3: memoria intra-partido suprime tras 2 descartes no-críticos hasta cambio de parte o rival_change + Playbook XI', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.setMode('part1');

  // Provocamos sugerencia no-crítica (multi_threat)
  const part1 = store.getCurrentPart();
  store.state.match.rival.threats = [
    { pieceId: part1.awayTokens[0].id, zone: 'Izq.', tags: [] },
    { pieceId: part1.awayTokens[1].id, zone: 'Der.', tags: [] },
  ];

  // Descartamos 2 veces la familia `multi_threat` en Parte 1 (simulando reaparición con 3 focos)
  const firstSug = store.getActiveAutomations().find((a) => a.trigger === 'multi_threat');
  assert.ok(firstSug);
  store.dismissSuggestion(firstSug);

  store.state.match.rival.threats.push({ pieceId: part1.awayTokens[2].id, zone: 'Centro', tags: [] });
  const secondSug = store.getActiveAutomations().find((a) => a.trigger === 'multi_threat');
  assert.ok(secondSug);
  store.dismissSuggestion(secondSug);

  // Tras 2 descartes en la misma parte -> queda suprimida incluso si sube a 4 focos
  store.state.match.rival.threats.push({ pieceId: part1.awayTokens[3].id, zone: 'Centro', tags: [] });
  assert.equal(
    isSuggestionSuppressed({ trigger: 'multi_threat', suppressionKey: 'multi_threat', priority: 'soft' }, store.state.ui.sessionDecisions, 1),
    true
  );
  assert.equal(store.getActiveAutomations().some((a) => a.trigger === 'multi_threat'), false);

  // Las alertas CRITICAL nunca se suprimen
  assert.equal(
    isSuggestionSuppressed({ trigger: 'blue_card', suppressionKey: 'multi_threat', priority: 'critical' }, store.state.ui.sessionDecisions, 1),
    false
  );

  // Al cambiar de parte (Parte 2) se levanta la supresión
  store.setMode('part2');
  assert.equal(
    isSuggestionSuppressed({ trigger: 'multi_threat', suppressionKey: 'multi_threat', priority: 'soft' }, store.state.ui.sessionDecisions, 2),
    false
  );

  // Volvemos a Parte 1 y probamos que un cambio relevante del rival (rival_change) también levanta el bloqueo
  store.setMode('part1');
  assert.equal(
    isSuggestionSuppressed({ trigger: 'multi_threat', suppressionKey: 'multi_threat', priority: 'soft' }, store.state.ui.sessionDecisions, 1),
    true
  );
  store.triggerRivalAnalysis('bloque alto rival');
  assert.equal(
    isSuggestionSuppressed({ trigger: 'multi_threat', suppressionKey: 'multi_threat', priority: 'soft' }, store.state.ui.sessionDecisions, 1),
    false
  );

  // Playbook prioriza jugadas coherentes con los 7 en campo y avisa si el lanzador fijado está fuera
  const seeds = createSeedPlaybook();
  const starters = store.getActiveBoard().homeTokens.map((t) => t.playerId).filter(Boolean);
  const benchPlayer = store.state.match.players.find((p) => !starters.includes(p.id));
  const abpPlay = seeds.find((p) => p.id === 'play_abp_cor_01');
  abpPlay.lockedRoles = { LANZADOR_ABP: benchPlayer.id };

  const ranked = rankPlaysForRival(seeds, store.state.match.rival, {
    activeStarters: starters,
    players: store.state.match.players,
  });
  const abpEntry = ranked.find((r) => r.play.id === 'play_abp_cor_01');
  assert.equal(abpEntry.missingLockedTaker, true);
  assert.ok(abpEntry.missingLockedWarnings.some((w) => w.includes('Lanzador fijado') && w.includes(benchPlayer.name)));

  // Versión y sw.js v2.18+
  assert.match(APP_VERSION, /^(?:v2\.(1[8-9]|[2-9]\d)|v[3-9]\.\d+)$/);
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(1[8-9]|[2-9]\d)|v[3-9]\.\d+)-/);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});
