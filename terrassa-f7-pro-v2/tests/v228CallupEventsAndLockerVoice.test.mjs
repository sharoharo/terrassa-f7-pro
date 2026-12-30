import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import { APP_VERSION, CALLUP_STATUS_META, KEY_EVENT_META } from '../src/data/defaults.js';
import { SidelineStore } from '../src/state/store.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { renderBreakBanner } from '../src/hud/breakBanner.js';
import { renderPartNotes } from '../src/modes/partNotes.js';
import { buildLockerBriefingData, renderLockerBriefingModal } from '../src/modes/lockerBriefingModal.js';
import { VoiceCommands } from '../src/services/voiceCommands.js';

function createMemoryStorage() {
  const db = { match: null, players: [], playbook: [], telemetry: [], meta: {} };
  return {
    init: async () => 'memory',
    saveMatch: async (m) => { db.match = structuredClone(m); return db.match; },
    loadActiveMatch: async () => (db.match ? structuredClone(db.match) : null),
    savePlayers: async (p) => { db.players = structuredClone(p); },
    loadPlayers: async () => structuredClone(db.players),
    addTelemetryEvent: async (e) => { db.telemetry.push(e); },
    loadTelemetry: async (mid) => db.telemetry.filter((x) => !mid || x.matchId === mid),
    clearTelemetry: async (mid) => { db.telemetry = mid ? db.telemetry.filter((x) => x.matchId !== mid) : []; },
    savePlaybook: async (pb) => { db.playbook = structuredClone(pb); },
    loadPlaybook: async () => structuredClone(db.playbook),
    setMeta: async (k, v) => { db.meta[k] = v; },
    getMeta: async (k) => db.meta[k] ?? null,
    clearAll: async () => { db.match = null; db.players = []; db.playbook = []; db.telemetry = []; db.meta = {}; },
  };
}

function fakeContainer() {
  return {
    hidden: true,
    className: '',
    innerHTML: '',
    dataset: {},
    querySelector: () => null,
  };
}

test('v2.28 (2): Convocatoria rápida (Convocado / Tocado / Tarde P2+ / Baja) recalcula P1–P4 respetando ausencias, llegadas tarde y aviso de portero', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  assert.ok(CALLUP_STATUS_META.present && CALLUP_STATUS_META.doubtful && CALLUP_STATUS_META.late && CALLUP_STATUS_META.absent);

  const players = store.state.match.players;
  const gk = players.find((p) => (p.primaryPos || p.primarySlot) === 'P');
  const outfield1 = players.find((p) => p.id !== gk.id);
  const outfield2 = players.find((p) => p.id !== gk.id && p.id !== outfield1.id);

  // 1 baja + 1 llega tarde (P2+)
  store.setPlayerCallupStatus(outfield1.id, 'absent');
  store.setPlayerCallupStatus(outfield2.id, 'late');

  const sum = store.getCallupSummary();
  assert.equal(sum.absent, 1);
  assert.equal(sum.late, 1);
  assert.equal(sum.availableForP1, players.length - 2);
  assert.equal(sum.availableMatch, players.length - 1);
  assert.equal(sum.gkMissing, false);

  // Recalcular P1–P4: absent fuera de todas las partes, late fuera de P1 pero entra en P2–P4
  store.recalculateLineupsFromCallup();
  const p1Ids = new Set(store.state.match.parts.part1.homeTokens.map((t) => t.playerId).filter(Boolean));
  const allPartsIds = new Set(
    ['part1', 'part2', 'part3', 'part4'].flatMap((pid) =>
      store.state.match.parts[pid].homeTokens.map((t) => t.playerId).filter(Boolean)
    )
  );
  assert.ok(!allPartsIds.has(outfield1.id), 'Jugador en Baja no debe aparecer en ninguna parte');
  assert.ok(!p1Ids.has(outfield2.id), 'Jugador Tarde (P2+) no debe ser titular en P1');
  assert.ok(allPartsIds.has(outfield2.id), 'Jugador Tarde (P2+) sí debe jugar a partir de P2');

  // Si el portero natural es baja, gkMissing debe avisar
  store.setPlayerCallupStatus(gk.id, 'absent');
  const sumNoGk = store.getCallupSummary();
  assert.equal(sumNoGk.gkMissing, true);

  // Renderizado del cajón Convocatoria rápida
  store.setDrawer('callup');
  const drawerEl = fakeContainer();
  renderDrawer(drawerEl, store);
  assert.ok(drawerEl.innerHTML.includes('Convocatoria rápida'));
  assert.ok(drawerEl.innerHTML.includes('data-action="callup:recalc"'));
  assert.ok(drawerEl.innerHTML.includes('Sin portero natural convocado'));

  // Restaurar todos OK
  store.resetAllCallupPresent();
  assert.equal(store.getCallupSummary().absent, 0);
  assert.equal(store.getCallupSummary().late, 0);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.28 (4): Registro exprés de jugadas clave guarda minuto/parte, se muestra en Marcador/Notas y alimenta la Charla de 60 s en el descanso', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.autoGenerateAllParts();

  assert.ok(KEY_EVENT_META.chance_home && KEY_EVENT_META.save_gk && KEY_EVENT_META.corner_home && KEY_EVENT_META.abp_danger);

  // Simular Parte 1 en minuto 8 con 2 córners a favor sin gol y 2 paradas de portero
  store.state.match.clock = { period: 1, elapsedSec: 450, running: false, lastTickAt: null };
  const ev1 = store.addKeyEvent('corner_home');
  const ev2 = store.addKeyEvent('corner_home');
  const ev3 = store.addKeyEvent('save_gk');
  const ev4 = store.addKeyEvent('save_gk');
  assert.equal(ev1.period, 1);
  assert.equal(ev1.minute, 8);
  assert.equal(store.getKeyEventsSummary(1).counts.corner_home, 2);
  assert.equal(store.getKeyEventsSummary(1).counts.save_gk, 2);

  // Verificar integración en buildHalfTimeBriefing (Charla 60 s) y Break Banner
  const briefing = store.getHalfTimeBriefing(1, 2);
  assert.equal(briefing.eventSummary.corner_home, 2);
  assert.equal(briefing.eventSummary.save_gk, 2);
  assert.ok(briefing.eventInsights.some((t) => t.includes('córners a favor sin gol')));
  assert.ok(briefing.eventInsights.some((t) => t.includes('paradas del portero')));
  assert.ok(briefing.spokenScript.includes('segundo palo'));

  store.openBreakTimer({ fromPeriod: 1, nextPeriod: 2, durationSec: 180 });
  const breakEl = fakeContainer();
  renderBreakBanner(breakEl, store);
  assert.ok(breakEl.innerHTML.includes('Córners: 2'));
  assert.ok(breakEl.innerHTML.includes('Paradas: 2'));
  assert.ok(breakEl.innerHTML.includes('segundo palo'));

  // Verificar chips exprés en Marcador y en Notas 180°
  store.setDrawer('score');
  const scoreEl = fakeContainer();
  renderDrawer(scoreEl, store);
  assert.ok(scoreEl.innerHTML.includes('data-action="keyEvent:add:corner_home"'));
  assert.ok(scoreEl.innerHTML.includes(`data-action="keyEvent:remove:${ev1.id}"`));

  store.setDrawer(null);
  store.setNotesOpen(true);
  const notesEl = fakeContainer();
  renderPartNotes(notesEl, store);
  assert.ok(notesEl.innerHTML.includes('data-action="keyEvent:add:save_gk"'));

  // Eliminar evento funciona
  assert.equal(store.removeKeyEvent(ev2.id), true);
  assert.equal(store.getKeyEventsSummary(1).counts.corner_home, 1);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.28 (5): Comandos de voz de Charla de vestuario y eventos exprés + Auto-avance y swipe en modal de vestuario', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();
  store.autoGenerateAllParts();

  const spoken = [];
  const coach = {
    say: (msg) => { spoken.push(msg); return true; },
    stopAll: () => {},
    repeatLast: () => {},
  };
  const vc = new VoiceCommands({ store, coach });

  // Abrir charla por voz
  const rOpen = vc.executeTranscript('abrir charla de vestuario');
  assert.equal(rOpen.ok, true);
  assert.equal(rOpen.intent, 'locker_open');
  assert.equal(store.state.ui.lockerBriefingOpen, true);
  assert.equal(store.state.ui.lockerBriefingSlide, 0);

  // Avanzar pantalla por voz y activar auto-avance
  const rNext = vc.executeTranscript('siguiente pantalla');
  assert.equal(rNext.ok, true);
  assert.equal(store.state.ui.lockerBriefingSlide, 1);

  assert.equal(store.toggleLockerAutoAdvance(), true);
  const lbData = buildLockerBriefingData(store);
  assert.equal(lbData.autoAdvance, true);
  const modalEl = fakeContainer();
  renderLockerBriefingModal(modalEl, store);
  assert.ok(modalEl.innerHTML.includes('data-locker-swipe="true"'));
  assert.ok(modalEl.innerHTML.includes('data-action="locker:toggleAutoAdvance"'));

  // Leer pantalla por voz
  const rSpeak = vc.executeTranscript('leer pantalla');
  assert.equal(rSpeak.ok, true);
  assert.equal(rSpeak.intent, 'locker_speak');
  assert.ok(spoken.length >= 3);

  // Volver atrás y cerrar con "a jugar"
  vc.executeTranscript('pantalla anterior');
  assert.equal(store.state.ui.lockerBriefingSlide, 0);
  const rClose = vc.executeTranscript('a jugar');
  assert.equal(rClose.ok, true);
  assert.equal(store.state.ui.lockerBriefingOpen, false);

  // Registrar evento exprés por voz
  const rEv = vc.executeTranscript('parada de akon');
  assert.equal(rEv.ok, true);
  assert.equal(rEv.intent, 'key_event:save_gk');
  assert.equal(store.getKeyEventsSummary().counts.save_gk, 1);

  // Versión v2.28 y caché sw.js
  assert.match(APP_VERSION, /^(?:v2\.(2[8-9]|[3-9]\d)|v[3-9]\.\d+)$/);
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(2[8-9]|[3-9]\d)|v[3-9]\.\d+)-/);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});

test('v2.28 (UI): barras izquierda y derecha normalizadas al tamaño de la barra de flechas (sin Volumen/Candado/Ayuda duplicados en rail izquierdo)', async () => {
  const { renderLeftRail, renderRightRail } = await import('../src/hud/sideRails.js');
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  const leftEl = fakeContainer();
  const rightEl = fakeContainer();
  renderLeftRail(leftEl, store);
  renderRightRail(rightEl, store);

  // Rail izquierdo: sin bloque redundante de Volumen, Candado ni Ayuda (movidos a barra inferior, esquina superior y Config)
  assert.ok(!leftEl.innerHTML.includes('data-action="voice:cycle"'));
  assert.ok(!leftEl.innerHTML.includes('data-action="screen:toggleLock"'));
  assert.ok(!leftEl.innerHTML.includes('data-action="drawer:voiceHelp"'));
  assert.ok(!leftEl.innerHTML.includes('rail-ico-sm'));

  // Botones < y Notas normalizados con rail-tool-btn + is-icon-only + rail-ico-tool
  assert.ok(leftEl.innerHTML.includes('class="rail-tool-btn rail-close-btn is-icon-only"'));
  assert.ok(leftEl.innerHTML.includes('class="rail-tool-btn rail-note-btn is-icon-only'));

  // Rail derecho: todos los botones de icono normalizados (sin rail-circle-btn ni rail-ico-sm pequeños)
  assert.ok(!rightEl.innerHTML.includes('rail-circle-btn'));
  assert.ok(!rightEl.innerHTML.includes('rail-ico-sm'));
  assert.ok(rightEl.innerHTML.includes('class="rail-tool-btn rail-close-btn is-icon-only"'));
  assert.ok(rightEl.innerHTML.includes('data-action="mode:config"'));

  if (store.persistTimer) clearTimeout(store.persistTimer);
});
