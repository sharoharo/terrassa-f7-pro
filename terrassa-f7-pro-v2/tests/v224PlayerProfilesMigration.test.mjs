import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import {
  APP_VERSION,
  OFFICIAL_PLAYER_PROFILES,
  OFFICIAL_SQUAD_VERSION,
  applyOfficialProfilesPreservingDorsals,
  migrateLegacySeedPlayers,
} from '../src/data/defaults.js';
import { SidelineStore } from '../src/state/store.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { renderConfigView } from '../src/modes/configView.js';

function createMemoryStorage({ players = [], match = null, meta = {} } = {}) {
  const db = {
    match,
    players: players.map((p) => structuredClone(p)),
    playbook: [],
    telemetry: [],
    meta: { ...meta },
  };
  return {
    db,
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
  return { hidden: false, className: '', innerHTML: '', dataset: {} };
}

const EXPECTED_PROFILES = [
  { key: 'Pepe',   dorsal: 91, aliases: ['cristian', 'pepe-custom'], primaryPos: 'ED', secondaryPos: ['DD'],       skills: { ritmo: 5, gol: 2, defensa: 5, pase: 4, unoVsUno: 3, balonParado: 3 } },
  { key: 'Mael',   dorsal: 82, aliases: ['maelo'],                   primaryPos: 'DD', secondaryPos: ['ED', 'C'],  skills: { ritmo: 4, gol: 2, defensa: 5, pase: 4, unoVsUno: 3, balonParado: 3 } },
  { key: 'Montes', dorsal: 83, aliases: ['hugom'],                   primaryPos: 'ED', secondaryPos: ['EI', 'DC'], skills: { ritmo: 5, gol: 4, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 3 } },
  { key: 'Enzo',   dorsal: 84, aliases: ['enzito'],                  primaryPos: 'ED', secondaryPos: ['EI', 'DC'], skills: { ritmo: 5, gol: 4, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 4 } },
  { key: 'Fructu', dorsal: 85, aliases: ['hugof'],                   primaryPos: 'DI', secondaryPos: ['DD', 'C'],  skills: { ritmo: 4, gol: 2, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 3 } },
  { key: 'Jairo',  dorsal: 86, aliases: ['jair'],                    primaryPos: 'EI', secondaryPos: ['DC', 'ED'], skills: { ritmo: 5, gol: 4, defensa: 3, pase: 4, unoVsUno: 5, balonParado: 5 } },
  { key: 'Nelson', dorsal: 87, aliases: ['nels'],                    primaryPos: 'C',  secondaryPos: ['DC', 'EI'], skills: { ritmo: 3, gol: 3, defensa: 4, pase: 5, unoVsUno: 4, balonParado: 4 } },
  { key: 'Luc',    dorsal: 88, aliases: ['luki'],                    primaryPos: 'DC', secondaryPos: ['EI', 'ED'], skills: { ritmo: 4, gol: 5, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 3 } },
  { key: 'Dani',   dorsal: 89, aliases: ['dan'],                     primaryPos: 'DI', secondaryPos: ['EI', 'C'],  skills: { ritmo: 4, gol: 3, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 4 } },
  { key: 'Akon',   dorsal: 99, aliases: ['oto'],                     primaryPos: 'P',  secondaryPos: [],           skills: { ritmo: 3, gol: 1, defensa: 4, pase: 4, unoVsUno: 2, balonParado: 3 } },
];

test('v2.24: Aplicar perfiles oficiales (mantener dorsales) sobrescribe primaryPos, secondaryPos (orden exacto) y skills sin pisar dorsal/jersey ni aliases', async () => {
  // Simula una IndexedDB con dorsales personalizados, alias personalizados y posiciones/skills viejos
  const existingPlayers = EXPECTED_PROFILES.map((spec, idx) => ({
    id: `custom_id_${idx}`,
    name: spec.key,
    dorsal: spec.dorsal,
    jersey: spec.dorsal,
    aliases: [...spec.aliases],
    primaryPos: 'MC',
    secondaryPos: ['BI', 'BD', 'DC'],
    skills: { ritmo: 1, gol: 1, defensa: 1, pase: 1, unoVsUno: 1, balonParado: 1 },
    userEdited: true,
  }));

  const storage = createMemoryStorage({
    players: existingPlayers,
    meta: { playersCatalogVersion: 'terrassa-s12c-official-2026-v2.22' },
  });

  const store = new SidelineStore(storage);
  await store.hydrate();

  const res = await store.applyOfficialProfilesPreservingDorsals();
  assert.equal(res.updatedCount, 10);

  // Verificar en store y en IndexedDB persistida (storage.db.players)
  EXPECTED_PROFILES.forEach((spec, idx) => {
    const id = `custom_id_${idx}`;
    const inStore = store.getPlayerById(id);
    const inDb = storage.db.players.find((p) => p.id === id);

    [inStore, inDb].forEach((pl) => {
      assert.ok(pl, `Debe existir ${spec.key}`);
      assert.equal(pl.dorsal, spec.dorsal, `Dorsal de ${spec.key} no debe pisarse`);
      assert.equal(pl.number, spec.dorsal, `Number de ${spec.key} no debe pisarse`);
      assert.equal(pl.jersey, spec.dorsal, `Jersey de ${spec.key} no debe pisarse`);
      assert.deepEqual(pl.aliases, spec.aliases, `Aliases de ${spec.key} no deben pisarse`);
      assert.equal(pl.primaryPos, spec.primaryPos, `primaryPos de ${spec.key}`);
      assert.deepEqual(pl.secondaryPos, spec.secondaryPos, `secondaryPos en orden exacto de ${spec.key}`);
      assert.deepEqual(pl.skills, spec.skills, `skills exactas de ${spec.key}`);
    });
  });

  // Recarga en un nuevo store desde IndexedDB -> mantiene todo exacto y sin pisar dorsales
  const storeReload = new SidelineStore(storage);
  await storeReload.hydrate();
  EXPECTED_PROFILES.forEach((spec, idx) => {
    const pl = storeReload.getPlayerById(`custom_id_${idx}`);
    assert.equal(pl.dorsal, spec.dorsal);
    assert.deepEqual(pl.aliases, spec.aliases);
    assert.equal(pl.primaryPos, spec.primaryPos);
    assert.deepEqual(pl.secondaryPos, spec.secondaryPos);
    assert.deepEqual(pl.skills, spec.skills);
  });

  if (store.persistTimer) clearTimeout(store.persistTimer);
  if (storeReload.persistTimer) clearTimeout(storeReload.persistTimer);
});

test('v2.24: la migración automática nunca hace shallow-merge de skills/secondaryPos viejos y respeta dorsales personalizados de semillas anteriores', () => {
  assert.equal(OFFICIAL_PLAYER_PROFILES.length, 10);

  // Registro proveniente de semilla v2.21 con dorsal custom (77) y secundarias/skills antiguos
  const legacyCustomDorsalMontes = {
    id: 'p_montes',
    name: 'Montes',
    dorsal: 77,
    jersey: 77,
    aliases: ['mi-montes'],
    primaryPos: 'MC',
    secondaryPos: ['DC', 'BD', 'BI'],
    skills: { ritmo: 4, gol: 4, defensa: 3, pase: 5, unoVsUno: 4, balonParado: 4 },
    traits: { velocidad: 2, salida: 10 },
    userEdited: false,
  };

  const mig = migrateLegacySeedPlayers([legacyCustomDorsalMontes], { currentVersion: 'v2.21' });
  assert.equal(mig.migrated, true);
  const m = mig.players[0];
  // Dorsal y alias intactos
  assert.equal(m.dorsal, 77);
  assert.equal(m.jersey, 77);
  assert.deepEqual(m.aliases, ['mi-montes']);
  // primaryPos, secondaryPos y skills reemplazados en profundidad (sin BD/BI viejos ni pase:5 viejo)
  assert.equal(m.primaryPos, 'ED');
  assert.deepEqual(m.secondaryPos, ['EI', 'DC']);
  assert.deepEqual(m.skills, { ritmo: 5, gol: 4, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 3 });
  // traits recalculados desde las nuevas skills (velocidad = 5*2 = 10, salida = 3*2 = 6)
  assert.equal(m.traits.velocidad, 10);
  assert.equal(m.traits.salida, 6);

  // Helper puro applyOfficialProfilesPreservingDorsals no toca jugadores añadidos por el usuario
  const customAdded = {
    id: 'p_extra',
    name: 'Pol',
    dorsal: 21,
    aliases: ['poli'],
    primaryPos: 'BD',
    secondaryPos: ['DD'],
    skills: { ritmo: 4, gol: 3, defensa: 3, pase: 4, unoVsUno: 4, balonParado: 2 },
  };
  const pureRes = applyOfficialProfilesPreservingDorsals([customAdded]);
  assert.equal(pureRes.updatedCount, 0);
  assert.equal(pureRes.players[0].name, 'Pol');
  assert.equal(pureRes.players[0].dorsal, 21);
});

test('v2.24: guardar y cerrar editor de jugador actualiza cabecera (RIT/GOL/DEF/PAS/1v1/ABP y chips ·1/·2), store e IndexedDB, y sw.js v2.24', async () => {
  const storage = createMemoryStorage();
  const store = new SidelineStore(storage);
  await store.hydrate();

  store.setDrawer('players');
  store.state.ui.editingPlayerId = 'p_dani';

  const drawerEl = fakeContainer();
  renderDrawer(drawerEl, store);
  // Botón de acción explícita en Jugadores + botón Guardar y cerrar en editor
  assert.ok(drawerEl.innerHTML.includes('data-action="players:applyOfficialProfiles"'));
  assert.ok(drawerEl.innerHTML.includes('Aplicar perfiles oficiales (mantener dorsales)'));
  assert.ok(drawerEl.innerHTML.includes('data-action="player:save:p_dani"'));
  assert.ok(drawerEl.innerHTML.includes('Guardar y cerrar'));

  // También accesible en Ajustes → Plantilla
  store.setMode('config');
  store.state.ui.configTab = 'squad';
  const cfgEl = fakeContainer();
  renderConfigView(cfgEl, store);
  assert.ok(cfgEl.innerHTML.includes('data-action="players:applyOfficialProfiles"'));

  // Volver a Jugadores, editar secundarias en orden exacto + skills y guardar/cerrar
  store.setMode('tactic');
  store.setDrawer('players');
  store.state.ui.editingPlayerId = 'p_dani';

  await store.saveAndClosePlayerEditor('p_dani', {
    primaryPos: 'MC',
    secondaryPos: ['DI', 'C'],
    skills: { ritmo: 5, gol: 4, defensa: 5, pase: 5, unoVsUno: 4, balonParado: 5 },
  });

  // Editor cerrado + store actualizado + IndexedDB actualizada
  assert.equal(store.state.ui.editingPlayerId, null);
  const daniStore = store.getPlayerById('p_dani');
  const daniDb = storage.db.players.find((p) => p.id === 'p_dani');
  assert.equal(daniStore.primaryPos, 'MC');
  assert.deepEqual(daniStore.secondaryPos, ['DI', 'C']);
  assert.deepEqual(daniStore.skills, { ritmo: 5, gol: 4, defensa: 5, pase: 5, unoVsUno: 4, balonParado: 5 });
  assert.deepEqual(daniDb.secondaryPos, ['DI', 'C']);
  assert.deepEqual(daniDb.skills, { ritmo: 5, gol: 4, defensa: 5, pase: 5, unoVsUno: 4, balonParado: 5 });

  // Re-render de la cabecera del cajón Jugadores muestra RIT/GOL/DEF/PAS/1v1/ABP y chips ·1, ·2 actualizados
  renderDrawer(drawerEl, store);
  assert.ok(drawerEl.innerHTML.includes('DI·1'), 'Cabecera debe mostrar chip secundario ·1');
  assert.ok(drawerEl.innerHTML.includes('C·2'), 'Cabecera debe mostrar chip secundario ·2');
  assert.ok(drawerEl.innerHTML.includes('RIT:5'));
  assert.ok(drawerEl.innerHTML.includes('GOL:4'));
  assert.ok(drawerEl.innerHTML.includes('DEF:5'));
  assert.ok(drawerEl.innerHTML.includes('PAS:5'));
  assert.ok(drawerEl.innerHTML.includes('1v1:4'));
  assert.ok(drawerEl.innerHTML.includes('ABP:5'));

  // Versión y caché sw.js
  assert.match(APP_VERSION, /^(?:v2\.(2[4-9]|[3-9]\d)|v[3-9]\.\d+)$/);
  assert.equal(OFFICIAL_SQUAD_VERSION, 'terrassa-s12c-official-2026-v2.24');
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(2[4-9]|[3-9]\d)|v[3-9]\.\d+)-/);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});
