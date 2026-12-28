import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { setTimeout, clearTimeout };

import { generateLineup } from '../src/engines/lineupEngine.js';
import { computeStrategyRecommendation, getConcededStreakPlan } from '../src/engines/strategyEngine.js';
import { evaluateMatchAutomations } from '../src/services/matchAutomations.js';
import { computeTacticalMetrics, getRoundedSoftCooldownSec } from '../src/services/tacticalMetrics.js';
import { VoiceCoach } from '../src/services/voiceCoach.js';
import { VoiceCommands } from '../src/services/voiceCommands.js';
import { SidelineStore } from '../src/state/store.js';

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

test('parche v2.6: noiseRate separado de NCR normativo real, IIT desacoplado de VSR y cooldown redondeado a entero', () => {
  const store = makeStore();
  // Force all players to meet min periods -> NCR = 100
  store.autoGenerateAllParts();

  const eventsNoVoice = [
    { period: 1, trigger: 'multi_threat', suggestionId: 's1', priority: 'soft', outcome: 'applied' },
    { period: 1, trigger: 'multi_threat', suggestionId: 's2', priority: 'soft', outcome: 'dismissed' },
    { period: 1, trigger: 'multi_threat', suggestionId: 's3', priority: 'soft', outcome: 'dismissed' },
  ];
  const eventsBadVoice = [
    ...eventsNoVoice,
    { period: 1, trigger: 'voice:unknown', priority: 'soft', outcome: 'ignored', voiceLatencyMs: 900 },
    { period: 1, trigger: 'voice:unknown', priority: 'soft', outcome: 'ignored', voiceLatencyMs: 850 },
  ];

  const mBase = computeTacticalMetrics(eventsNoVoice, store.state.match);
  const mNoisy = computeTacticalMetrics(eventsBadVoice, store.state.match);

  assert.equal(mBase.noiseRate, 67, 'noiseRate debe ser dismissed/totalSuggestions (2/3 = 67%)');
  assert.equal(mBase.NCR, 100, 'NCR debe reflejar cumplimiento normativo real, no descartes');
  assert.equal(mNoisy.VSR, 0, 'VSR debe reflejar fallos de captura de voz');
  assert.equal(mNoisy.IIT, mBase.IIT, 'El fallo de voz (VSR) por ruido de grada NO debe hundir el IIT');

  // Rounded adaptive cooldown: 25 * 1.5 = 37.5 -> 38 s
  assert.equal(getRoundedSoftCooldownSec(eventsNoVoice, 1, 25), 38);
  const coach = new VoiceCoach({ getTelemetry: () => eventsNoVoice, getPeriod: () => 1 });
  assert.equal(coach.getSoftCooldownSec(), 38);
  assert.equal(coach.getSoftCooldownMs(), 38000);
});

test('parche v2.6: conceded_streak usa fuente única entre matchAutomations y strategyEngine', () => {
  const store = makeStore();
  // Early deficit (P2, 0-2) -> BOTH must recommend CONTENCIÓN (3-2-1 DEF)
  store.state.match.score = {
    team: 0,
    rival: 2,
    events: [
      { id: 'g1', team: 'away', partId: 'part2' },
      { id: 'g2', team: 'away', partId: 'part2' },
    ],
  };
  store.state.match.parts.part2.goals = [
    { id: 'g1', team: 'away', minute: 16 },
    { id: 'g2', team: 'away', minute: 18 },
  ];
  const autosP2 = evaluateMatchAutomations({ match: store.state.match, mode: 'part2', liveElapsedSec: 120 });
  const streakP2 = autosP2.find((a) => a.trigger === 'conceded_streak');
  const recP2 = computeStrategyRecommendation({
    scores: { home: 0, away: 2 },
    mode: 'part2',
    rival: store.state.match.rival,
    concededStreak: true,
  });
  assert.ok(streakP2);
  assert.equal(streakP2.applyPayload.formationId, '3-2-1');
  assert.equal(recP2.recommendedFormation, streakP2.applyPayload.formationId);
  assert.equal(recP2.recommendedPhase, streakP2.applyPayload.phaseId);

  // Late chase (P4, 0-2) -> BOTH must recommend REMONTADA (2-2-2 T-OF)
  const planP4 = getConcededStreakPlan({ diff: -2, periodNum: 4, objective: 'win' });
  const recP4 = computeStrategyRecommendation({
    scores: { home: 0, away: 2 },
    mode: 'part4',
    rival: store.state.match.rival,
    concededStreak: true,
  });
  assert.equal(planP4.formation, '2-2-2');
  assert.equal(recP4.recommendedFormation, '2-2-2');
  assert.equal(recP4.recommendedPhase, 'T-OF');
});

test('parche v2.6: rival_change nunca pisa ni tapa una alerta critical', () => {
  const store = makeStore();
  const part1 = store.state.match.parts.part1;
  const starterId = part1.homeTokens.find((t) => t.playerId && t.slot !== 'P').playerId;
  store.setPlayerStatus(starterId, 'blue_card', part1.homeTokens.find((t) => t.playerId === starterId).id);

  // Trigger a rival change AFTER the critical blue card
  store.setRivalFormation('2-2-2');

  const autos = store.getActiveAutomations();
  assert.equal(autos[0].priority, 'critical', 'La alerta crítica debe ir siempre en primer lugar');
  assert.equal(autos.some((a) => a.trigger === 'rival_change'), false, 'rival_change no debe tapar una alerta crítica');

  const spoken = [];
  const vc = new VoiceCommands({
    store,
    coach: { say: (text) => { spoken.push(text); return true; }, stopAll() {}, repeatLast() {} },
  });
  const res = vc.executeTranscript('qué hago');
  assert.equal(res.hasProposal, true);
  assert.match(spoken[0], /tarjeta azul/i);
});

test('parche v2.6: portero natural priorizado en P antes de urgencia de partes y aviso normativo en "¿qué hago?"', () => {
  const store = makeStore();
  const players = store.state.match.players;
  const gk = players.find((p) => p.primaryPos === 'P');
  assert.ok(gk, 'Debe existir un portero natural');

  // Even if GK already played 2 parts and all outfielders played 0, natural GK MUST stay in slot P
  const playedCounts = {};
  players.forEach((p) => { playedCounts[p.id] = p.id === gk.id ? 2 : 0; });

  const res = generateLineup({
    players,
    matrix: store.state.match.matrix,
    formation: '3-3',
    periodIndex: 2,
    rules: store.state.match.competitionRules,
    history: { playedCounts },
  });
  assert.equal(res.starters.P, gk.id, 'El portero natural debe mantener prioridad absoluta en P salvo sanción/lesión');

  // In P3 with balanced rival (no actionable delta) and players below min 2 periods, "¿qué hago?" warns instead of "Nada."
  store.state.mode = 'part3';
  store.state.match.clock.period = 3;
  store.state.match.rival.formation = 'free';
  store.state.match.rival.style = { block: 'mid', buildUp: 'short', transitions: 'balanced' };
  store.state.match.rival.threats = [];
  store.state.ui.lastRivalAnalysis = null;
  // Clear part3 & part4 so some bench players have < 2 parts
  store.state.match.parts.part3.homeTokens.forEach((t) => { t.playerId = null; });
  store.state.match.parts.part4.homeTokens.forEach((t) => { t.playerId = null; });

  const advice = store.getAssistantAdviceForVoice();
  assert.equal(advice.hasProposal, true);
  assert.notEqual(advice.speech, 'Nada.');
  assert.match(advice.speech, /mínimo|normativa/i);
});
