import test from 'node:test';
import assert from 'node:assert/strict';

import { SidelineStore } from '../src/state/store.js';
import { MatchAutomations, MATCH_EVENTS } from '../src/services/matchAutomations.js';
import { VoiceCoach, handleMatchAutomationEvent } from '../src/services/voiceCoach.js';
import { VoiceCommands, parseDurationSeconds } from '../src/services/voiceCommands.js';
import { SPEECH_TEMPLATES } from '../src/services/speechTemplates.js';

function createMemoryStorage() {
  return {
    init: async () => 'memory',
    loadActiveMatch: async () => null,
    saveMatch: async (doc) => doc,
    loadPlaybook: async () => [],
    savePlaybook: async (p) => p,
    clearAll: async () => {},
  };
}

function createHarness({ voiceMode = 'alerts' } = {}) {
  const store = new SidelineStore(createMemoryStorage());
  store.state.voice.mode = voiceMode;

  const spoken = [];
  const coach = new VoiceCoach({
    getSettings: () => ({
      mode: store.state.voice.mode,
      muteInExplain: store.state.voice.muteInExplain,
      explainMode: store.state.ui.explainMode,
    }),
    onSpoken: (entry) => spoken.push(entry),
  });

  const events = [];
  const automations = new MatchAutomations({ store });
  automations.on('*', (event) => {
    events.push(event);
    handleMatchAutomationEvent(event, coach);
  });

  const commands = new VoiceCommands({
    store,
    coach,
    onToast: () => {},
  });

  return { store, coach, automations, commands, events, spoken };
}

test('bloqueo de pantalla 2 minutos en un tramo de 90 s avisa UNA SOLA VEZ', () => {
  const { store, automations, events, spoken } = createHarness({ voiceMode: 'alerts' });

  store.setPeriodDuration(90, { testMode: true });
  store.setAutoPauseOnPeriodEnd(false);
  assert.equal(store.getTestModeBadge(), 'TEST 1:30');

  const t0 = 1_700_000_000_000;
  store.startPeriod(1, t0);
  assert.equal(store.state.match.clock.periodEndAnnounced, false);

  // Simular pantalla bloqueada durante 2 minutos (120 s > 90 s)
  const tUnlock = t0 + 120_000;
  const firstBatch = automations.evaluate(tUnlock);

  // Simular eventos repetidos al desbloquear (visibilitychange + focus + múltiples ticks del setInterval)
  const secondBatch = automations.evaluate(tUnlock + 250);
  const thirdBatch = automations.evaluate(tUnlock + 1_000);
  const fourthBatch = automations.evaluate(tUnlock + 5_000);

  assert.equal(firstBatch.length, 1);
  assert.equal(secondBatch.length, 0);
  assert.equal(thirdBatch.length, 0);
  assert.equal(fourthBatch.length, 0);

  // Debe emitir PERIOD_ENDED exactamente una vez (sin pre-aviso tardío)
  assert.equal(events.length, 1);
  assert.equal(events[0].type, MATCH_EVENTS.PERIOD_ENDED);
  assert.equal(events[0].period, 1);
  assert.equal(events[0].testMode, true);

  // Debe consolidar tiempo real y marcar periodEndAnnounced = true
  assert.equal(store.state.match.clock.periodEndAnnounced, true);
  assert.equal(store.state.match.clock.elapsedSec, 120);
  assert.equal(store.state.match.clock.running, true);
  assert.equal(store.state.ui.periodAlert?.type, MATCH_EVENTS.PERIOD_ENDED);

  // Debe hablar exactamente una vez con la plantilla CRITICAL
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].priority, 'critical');
  assert.equal(spoken[0].text, 'Fin de la primera parte. Revisa cambios.');

  // Limpiar persistTimer pendiente para que Node salga limpio
  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('autoPauseOnPeriodEnd pausa automáticamente el reloj al alcanzar el fin de parte', () => {
  const { store, automations, events, spoken } = createHarness({ voiceMode: 'alerts' });

  store.setPeriodDuration(90, { testMode: true });
  store.setAutoPauseOnPeriodEnd(true);

  const t0 = 1_700_000_000_000;
  store.startPeriod(2, t0);
  automations.evaluate(t0 + 120_000);

  assert.equal(events.length, 1);
  assert.equal(store.state.match.clock.running, false);
  assert.equal(store.state.match.clock.lastTickAt, null);
  assert.equal(store.state.match.clock.periodEndAnnounced, true);
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].text, 'Fin de la segunda parte. Revisa cambios.');

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('pre-aviso único <= 15 s solo aplica si la parte dura >= 45 s', () => {
  const { store, automations, events, spoken } = createHarness({ voiceMode: 'alerts' });

  // Parte de 90 s (>= 45 s): sí emite pre-aviso único a falta de <= 15 s
  store.setPeriodDuration(90, { testMode: true });
  const t0 = 1_700_000_000_000;
  store.startPeriod(1, t0);

  assert.equal(automations.evaluate(t0 + 70_000).length, 0); // quedan 20 s
  assert.equal(automations.evaluate(t0 + 76_000).length, 1); // quedan 14 s -> PERIOD_WARNING
  assert.equal(automations.evaluate(t0 + 82_000).length, 0); // ya anunciado
  assert.equal(automations.evaluate(t0 + 90_000).length, 1); // fin parte -> PERIOD_ENDED

  assert.equal(events.length, 2);
  assert.equal(events[0].type, MATCH_EVENTS.PERIOD_WARNING);
  assert.equal(spoken[0].text, 'Quedan 14 segundos de parte.');
  assert.equal(events[1].type, MATCH_EVENTS.PERIOD_ENDED);

  // Parte corta de 30 s (< 45 s): NO emite pre-aviso, solo PERIOD_ENDED
  store.setPeriodDuration(30, { testMode: true });
  store.startPeriod(2, t0);
  assert.equal(automations.evaluate(t0 + 20_000).length, 0); // quedan 10 s, pero dur < 45 s
  assert.equal(automations.evaluate(t0 + 30_000).length, 1);
  assert.equal(events[2].type, MATCH_EVENTS.PERIOD_ENDED);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('respeta modos Off / Alertas / Todo y cierre en la 4.ª parte', () => {
  const t0 = 1_700_000_000_000;

  // Modo Off: no habla, pero sí genera aviso visual para ASSISTANT y barra
  const offH = createHarness({ voiceMode: 'off' });
  offH.store.setPeriodDuration(90, { testMode: true });
  offH.store.startPeriod(4, t0);
  offH.automations.evaluate(t0 + 95_000);
  assert.equal(offH.events.length, 1);
  assert.equal(offH.spoken.length, 0);
  assert.equal(offH.store.state.ui.periodAlert?.type, MATCH_EVENTS.PERIOD_ENDED);
  assert.equal(offH.store.state.ui.periodAlert?.message, SPEECH_TEMPLATES.CRITICAL.periodEnd(4));
  if (offH.store.persistTimer) clearTimeout(offH.store.persistTimer);

  // Modo Todo: habla cierre de partido en 4.ª parte
  const allH = createHarness({ voiceMode: 'all' });
  allH.store.setPeriodDuration(90, { testMode: false });
  allH.store.startPeriod(4, t0);
  allH.automations.evaluate(t0 + 90_000);
  assert.equal(allH.spoken.length, 1);
  assert.equal(allH.spoken[0].text, 'Fin de la cuarta parte. Cierre de partido.');
  if (allH.store.persistTimer) clearTimeout(allH.store.persistTimer);
});

test('comandos de voz configuran duración de parte, modo prueba y duración normal', () => {
  const { store, commands } = createHarness({ voiceMode: 'alerts' });

  assert.equal(parseDurationSeconds('1 minuto y medio'), 90);
  assert.equal(parseDurationSeconds('90 segundos'), 90);
  assert.equal(parseDurationSeconds('1,5 minutos'), 90);
  assert.equal(parseDurationSeconds('2 minutos y 30 segundos'), 150);

  const r1 = commands.executeTranscript('duración parte 1 minuto y medio');
  assert.equal(r1.ok, true);
  assert.equal(store.state.match.clock.periodDurationSec, 90);
  assert.equal(store.state.match.clock.testMode, true);
  assert.equal(store.getTestModeBadge(), 'TEST 1:30');

  const r2 = commands.executeTranscript('modo prueba 90 segundos');
  assert.equal(r2.ok, true);
  assert.equal(store.state.match.clock.periodDurationSec, 90);
  assert.equal(store.state.match.clock.testMode, true);

  const r3 = commands.executeTranscript('duración normal');
  assert.equal(r3.ok, true);
  assert.equal(store.state.match.clock.periodDurationSec, 900);
  assert.equal(store.state.match.clock.testMode, false);
  assert.equal(store.getTestModeBadge(), null);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('iniciar o cerrar parte resetea periodEndAnnounced conservando periodDurationSec y testMode', () => {
  const { store, automations, events } = createHarness({ voiceMode: 'alerts' });

  store.setPeriodDuration(90, { testMode: true });
  const t0 = 1_700_000_000_000;
  store.startPeriod(1, t0);
  automations.evaluate(t0 + 120_000);

  assert.equal(store.state.match.clock.periodEndAnnounced, true);
  assert.equal(store.state.ui.periodAlert?.type, MATCH_EVENTS.PERIOD_ENDED);

  // Acción rápida "Fin parte" limpia el aviso y prepara la Parte 2 conservando 90 s y testMode
  const endRes = store.endPeriod(t0 + 125_000);
  assert.equal(endRes.nextPeriod, 2);
  assert.equal(store.state.match.clock.period, 2);
  assert.equal(store.state.match.clock.periodDurationSec, 90);
  assert.equal(store.state.match.clock.testMode, true);
  assert.equal(store.state.match.clock.periodEndAnnounced, false);
  assert.equal(store.state.ui.periodAlert, null);

  // Al iniciar Parte 2 y superar 90 s vuelve a avisar exactamente una vez para Parte 2
  store.startPeriod(2, t0 + 200_000);
  automations.evaluate(t0 + 320_000);
  automations.evaluate(t0 + 325_000);
  assert.equal(events.length, 2);
  assert.equal(events[1].period, 2);
  assert.equal(events[1].testMode, true);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});
