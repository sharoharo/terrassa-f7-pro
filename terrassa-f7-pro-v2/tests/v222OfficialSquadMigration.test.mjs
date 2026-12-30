import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.window = { setTimeout, clearTimeout };

import {
  APP_VERSION,
  OFFICIAL_SQUAD_VERSION,
  createSeedPlayers,
  isDesyncedLegacyDani,
  migrateLegacySeedPlayers,
} from '../src/data/defaults.js';
import { SidelineStore } from '../src/state/store.js';
import { findPlayerByNameOrDorsal } from '../src/state/slices/playersSlice.js';
import { normalizeVoiceText } from '../src/services/voiceNormalizer.js';
import { renderDrawer } from '../src/hud/drawers.js';
import { renderConfigView } from '../src/modes/configView.js';

function createMemoryStorage({ players = [], match = null, meta = {} } = {}) {
  const db = {
    match,
    players: players.map((p) => ({ ...p, skills: { ...(p.skills || {}) } })),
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

test('v2.22: plantilla oficial web/acta contiene los 10 jugadores exactos con dorsales, posiciones, alias y skills', () => {
  const { players } = createSeedPlayers();
  assert.equal(players.length, 10);

  const expected = [
    {
      id: 'p_pepe', dorsal: 3, fullName: 'Christian Magalhaes de Oliveira',
      aliases: ['pepe', 'cristian'], primaryPos: 'ED', secondaryPos: ['DD'],
      skills: { ritmo: 5, gol: 2, defensa: 5, pase: 4, unoVsUno: 3, balonParado: 3 },
    },
    {
      id: 'p_mael', dorsal: 4, fullName: 'Mael Caballero Perez',
      primaryPos: 'DD', secondaryPos: ['ED', 'C'],
      skills: { ritmo: 4, gol: 2, defensa: 5, pase: 4, unoVsUno: 3, balonParado: 3 },
    },
    {
      id: 'p_montes', dorsal: 5, fullName: 'Hugo Montes Bello',
      primaryPos: 'ED', secondaryPos: ['EI', 'DC'],
      skills: { ritmo: 5, gol: 4, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 3 },
    },
    {
      id: 'p_enzo', dorsal: 7, fullName: 'Enzo López Canet',
      primaryPos: 'ED', secondaryPos: ['EI', 'DC'],
      skills: { ritmo: 5, gol: 4, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 4 },
    },
    {
      id: 'p_fructu', dorsal: 9, fullName: 'Hugo Fructuoso Castro',
      primaryPos: 'DI', secondaryPos: ['DD', 'C'],
      skills: { ritmo: 4, gol: 2, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 3 },
    },
    {
      id: 'p_jairo', dorsal: 10, fullName: 'Jairo Tomás Alarcón',
      primaryPos: 'EI', secondaryPos: ['DC', 'ED'],
      skills: { ritmo: 5, gol: 4, defensa: 3, pase: 4, unoVsUno: 5, balonParado: 5 },
    },
    {
      id: 'p_nelson', dorsal: 11, fullName: 'Nelson Matala Boleka',
      primaryPos: 'C', secondaryPos: ['DC', 'EI'],
      skills: { ritmo: 3, gol: 3, defensa: 4, pase: 5, unoVsUno: 4, balonParado: 4 },
    },
    {
      id: 'p_luc', dorsal: 14, fullName: 'Luc Alfred Sprey Martin',
      primaryPos: 'DC', secondaryPos: ['EI', 'ED'],
      skills: { ritmo: 4, gol: 5, defensa: 3, pase: 3, unoVsUno: 4, balonParado: 3 },
    },
    {
      id: 'p_dani', dorsal: 18, fullName: 'Daniel Sánchez Vilches',
      primaryPos: 'DI', secondaryPos: ['EI', 'C'],
      skills: { ritmo: 4, gol: 3, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 4 },
    },
    {
      id: 'p_akon', dorsal: 25, fullName: 'Akon Otoniel Bello Rodríguez',
      primaryPos: 'P', secondaryPos: [],
      skills: { ritmo: 3, gol: 1, defensa: 4, pase: 4, unoVsUno: 2, balonParado: 3 },
    },
  ];

  expected.forEach((spec, idx) => {
    const p = players[idx];
    assert.equal(p.id, spec.id);
    assert.equal(p.dorsal, spec.dorsal);
    assert.equal(p.fullName, spec.fullName);
    assert.equal(p.primaryPos, spec.primaryPos);
    assert.deepEqual(p.secondaryPos, spec.secondaryPos);
    assert.deepEqual(p.skills, spec.skills);
    if (spec.aliases) {
      for (const a of spec.aliases) {
        assert.ok(p.aliases.includes(a), `falta alias ${a} en #${spec.dorsal}`);
      }
    }
  });

  // Búsqueda por nombre y alias (Christian / Pepe / Cristian)
  assert.equal(findPlayerByNameOrDorsal({ players }, 'Christian')?.dorsal, 3);
  assert.equal(findPlayerByNameOrDorsal({ players }, 'pepe')?.dorsal, 3);
  assert.equal(findPlayerByNameOrDorsal({ players }, 'cristian')?.dorsal, 3);
  assert.equal(normalizeVoiceText('entra cristian por dani'), 'entra pepe por dani');
});

test('v2.22: migración IndexedDB corrige el Dani desincronizado (RIT 3/GOL 2/1v1 4/ABP 3) y no regresa al recargar ni en Nuevo Partido', async () => {
  const desyncedDani = {
    id: 'p_dani',
    name: 'Dani',
    dorsal: 3,
    primaryPos: 'DI',
    secondaryPos: ['EI', 'C'],
    skills: { ritmo: 3, gol: 2, defensa: 4, pase: 4, unoVsUno: 4, balonParado: 3 },
  };
  const legacyPepe = {
    id: 'p_pepe',
    name: 'Pepe',
    dorsal: 4,
    primaryPos: 'C',
    secondaryPos: ['DI', 'DD'],
    skills: { ritmo: 3, gol: 2, defensa: 5, pase: 4, unoVsUno: 3, balonParado: 3 },
  };
  // Jugador editado manualmente por el entrenador -> NO se debe sobrescribir en silencio
  const manuallyEditedLuc = {
    id: 'p_luc',
    name: 'Luc Pro',
    dorsal: 14,
    primaryPos: 'DC',
    secondaryPos: ['ED'],
    userEdited: true,
    skills: { ritmo: 5, gol: 5, defensa: 4, pase: 4, unoVsUno: 5, balonParado: 4 },
  };
  // Jugador con valores personalizados (incluso sin flag userEdited previo) -> tampoco se sobrescribe
  const customDorsalEnzo = {
    id: 'p_enzo',
    name: 'Enzo',
    dorsal: 77,
    primaryPos: 'MC',
    secondaryPos: ['ED'],
    skills: { ritmo: 5, gol: 5, defensa: 5, pase: 5, unoVsUno: 5, balonParado: 5 },
  };

  assert.equal(isDesyncedLegacyDani(desyncedDani), true);

  const storage = createMemoryStorage({
    players: [desyncedDani, legacyPepe, manuallyEditedLuc, customDorsalEnzo],
  });

  // 1) Primer arranque (hydrate) migra los registros semilla antiguos/desincronizados y preserva ediciones manuales
  const store1 = new SidelineStore(storage);
  await store1.hydrate();
  const daniAfter1 = store1.getPlayerById('p_dani');
  assert.equal(daniAfter1.dorsal, 18);
  assert.deepEqual(daniAfter1.skills, { ritmo: 4, gol: 3, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 4 });
  assert.equal(isDesyncedLegacyDani(daniAfter1), false);

  const pepeAfter1 = store1.getPlayerById('p_pepe');
  assert.equal(pepeAfter1.dorsal, 3);
  assert.equal(pepeAfter1.primaryPos, 'ED');
  assert.deepEqual(pepeAfter1.secondaryPos, ['DD']);
  assert.equal(pepeAfter1.skills.ritmo, 5);

  // Ediciones manuales intactas (NO borradas en silencio)
  assert.equal(store1.getPlayerById('p_luc').name, 'Luc Pro');
  assert.equal(store1.getPlayerById('p_luc').skills.ritmo, 5);
  assert.equal(store1.getPlayerById('p_enzo').dorsal, 77);
  assert.equal(storage.db.meta.playersCatalogVersion, OFFICIAL_SQUAD_VERSION);

  // 2) Recarga (nuevo SidelineStore sobre la misma IndexedDB) -> Dani sigue sincronizado
  const store2 = new SidelineStore(storage);
  await store2.hydrate();
  assert.deepEqual(store2.getPlayerById('p_dani').skills, { ritmo: 4, gol: 3, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 4 });
  assert.equal(store2.getPlayerById('p_luc').name, 'Luc Pro');

  // 3) Nuevo Partido (resetMatch) + nueva recarga -> Dani sigue sincronizado, nunca vuelve RIT 3/GOL 2/1v1 4/ABP 3
  await store2.resetMatch({ keepRival: true });
  assert.deepEqual(store2.getPlayerById('p_dani').skills, { ritmo: 4, gol: 3, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 4 });

  const store3 = new SidelineStore(storage);
  await store3.hydrate();
  assert.deepEqual(store3.getPlayerById('p_dani').skills, { ritmo: 4, gol: 3, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 4 });
  assert.equal(store3.getPlayerById('p_dani').dorsal, 18);

  // 4) Botón explícito "Sincronizar plantilla oficial" sí reemplaza todo por los 10 oficiales y persiste
  const syncedCount = await store3.syncOfficialSeedPlayers();
  assert.equal(syncedCount, 10);
  const store4 = new SidelineStore(storage);
  await store4.hydrate();
  assert.equal(store4.state.match.players.length, 10);
  assert.equal(store4.getPlayerById('p_luc').name, 'Luc');
  assert.equal(store4.getPlayerById('p_enzo').dorsal, 7);
  assert.deepEqual(store4.getPlayerById('p_dani').skills, { ritmo: 4, gol: 3, defensa: 4, pase: 4, unoVsUno: 3, balonParado: 4 });

  [store1, store2, store3, store4].forEach((s) => {
    if (s.persistTimer) clearTimeout(s.persistTimer);
  });
});

test('v2.22: botón explícito Sincronizar plantilla oficial en Jugadores y Ajustes, versión v2.22 y sw.js actualizado', async () => {
  const store = new SidelineStore(createMemoryStorage());
  await store.hydrate();

  store.setDrawer('players');
  const drawerEl = fakeContainer();
  renderDrawer(drawerEl, store);
  assert.ok(drawerEl.innerHTML.includes('data-action="players:syncOfficial"'));
  assert.ok(drawerEl.innerHTML.includes('Sincronizar plantilla oficial'));

  store.setMode('config');
  store.state.ui.configTab = 'squad';
  const cfgEl = fakeContainer();
  renderConfigView(cfgEl, store);
  assert.ok(cfgEl.innerHTML.includes('data-action="players:syncOfficial"'));
  assert.ok(cfgEl.innerHTML.includes('Sincronizar plantilla oficial'));

  // migrateLegacySeedPlayers puro nunca sobrescribe a un Dani marcado userEdited: true
  const userEditedDani = {
    id: 'p_dani',
    name: 'Dani',
    dorsal: 18,
    primaryPos: 'DI',
    secondaryPos: ['EI', 'C'],
    userEdited: true,
    skills: { ritmo: 3, gol: 2, defensa: 4, pase: 4, unoVsUno: 4, balonParado: 3 },
  };
  const noOverwrite = migrateLegacySeedPlayers([userEditedDani], { currentVersion: null });
  assert.equal(noOverwrite.migrated, false);
  assert.equal(noOverwrite.players[0].skills.ritmo, 3);

  assert.match(APP_VERSION, /^(?:v2\.(2[2-9]|[3-9]\d)|v[3-9]\.\d+)$/);
  const swText = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  assert.match(swText, /CACHE_NAME\s*=\s*'terrassa-f7-pro-(?:v2\.(2[2-9]|[3-9]\d)|v[3-9]\.\d+)-/);

  if (store.persistTimer) clearTimeout(store.persistTimer);
});
