/**
 * Adaptador de persistencia Local-First sobre IndexedDB (con respaldo en localStorage).
 * DB v4 con stores separados y aislamiento por equipo (`team_id`):
 *   - teams:             equipos con su plantilla (jugadores, alias, posiciones y habilidades 1–5)
 *   - matches:           partidos aislados por `team_id` (índice `by_team_id`)
 *   - trainingTemplates: plantillas y sesiones de entreno reutilizables (adaptables a cualquier equipo)
 *   - training:          estado vivo de pizarra, notas y preferencias de entrenamiento (100% aislado de partidos)
 *   - players:           espejo retrocompatible de la plantilla del equipo activo
 *   - matchTelemetry:    telemetría táctica y de voz por partido
 *   - playbook:          biblioteca conceptual de jugadas
 *   - meta:              metadatos generales (`activeTeamId`, `teamsClearedByUser`, `activeMatchByTeam`, etc.)
 *
 * Todas las entidades llevan `id` (UUID), `team_id` y `updated_at` para futura
 * sincronización con Supabase (Auth + RLS + JSONB).
 */

export const DB_NAME = 'terrassa_f7_pro_v2_db';
export const DB_VERSION = 4;
export const STORE_TEAMS = 'teams';
export const STORE_MATCHES = 'matches';
export const STORE_PLAYERS = 'players';
export const STORE_TELEMETRY = 'matchTelemetry';
export const STORE_PLAYBOOK = 'playbook';
export const STORE_TRAINING_TEMPLATES = 'trainingTemplates';
export const STORE_TRAINING = 'training';
export const STORE_META = 'meta';

const FALLBACK_KEY = 'terrassa_f7_pro_v2_idb_fallback';
const FALLBACK_TRAINING_KEY = 'terrassa_f7_pro_v2_training_fallback';

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      const tx = event?.target?.transaction || req.transaction;
      if (!db.objectStoreNames.contains(STORE_TEAMS)) {
        db.createObjectStore(STORE_TEAMS, { keyPath: 'id' });
      }
      let matchStore;
      if (!db.objectStoreNames.contains(STORE_MATCHES)) {
        matchStore = db.createObjectStore(STORE_MATCHES, { keyPath: 'id' });
      } else if (tx) {
        matchStore = tx.objectStore(STORE_MATCHES);
      }
      if (matchStore && !matchStore.indexNames.contains('by_team_id')) {
        matchStore.createIndex('by_team_id', 'team_id', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PLAYERS)) {
        db.createObjectStore(STORE_PLAYERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_TELEMETRY)) {
        db.createObjectStore(STORE_TELEMETRY, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PLAYBOOK)) {
        db.createObjectStore(STORE_PLAYBOOK, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_TRAINING_TEMPLATES)) {
        db.createObjectStore(STORE_TRAINING_TEMPLATES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_TRAINING)) {
        db.createObjectStore(STORE_TRAINING, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Error abriendo IndexedDB'));
  });
}

function txPromise(db, storeName, mode, op) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = op(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readFallback() {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      teams: parsed.teams || {},
      matches: parsed.matches || {},
      players: parsed.players || {},
      matchTelemetry: parsed.matchTelemetry || {},
      playbook: parsed.playbook || {},
      trainingTemplates: parsed.trainingTemplates || {},
      meta: parsed.meta || {},
    };
  } catch {
    return { teams: {}, matches: {}, players: {}, matchTelemetry: {}, playbook: {}, trainingTemplates: {}, meta: {} };
  }
}

function writeFallback(data) {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota limits
  }
}

function readTrainingFallback() {
  try {
    const raw = localStorage.getItem(FALLBACK_TRAINING_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeTrainingFallback(data) {
  try {
    localStorage.setItem(FALLBACK_TRAINING_KEY, JSON.stringify(data || {}));
  } catch {
    // Ignore quota limits
  }
}

export class StorageAdapter {
  constructor() {
    this.db = null;
    this.driver = 'pending';
  }

  async init() {
    try {
      this.db = await openDatabase();
      this.driver = 'indexeddb';
    } catch {
      this.db = null;
      this.driver = 'localstorage';
    }
    return this.driver;
  }

  // ---- Teams Store (`teams`) ----
  async saveTeam(teamDoc) {
    if (!teamDoc || !teamDoc.id) return null;
    const stamped = {
      ...teamDoc,
      team_id: teamDoc.team_id || teamDoc.id,
      updated_at: new Date().toISOString(),
    };
    if (this.db && this.db.objectStoreNames.contains(STORE_TEAMS)) {
      await txPromise(this.db, STORE_TEAMS, 'readwrite', (s) => s.put(stamped));
    } else {
      const fb = readFallback();
      fb.teams[stamped.id] = stamped;
      writeFallback(fb);
    }
    return stamped;
  }

  async getTeam(id) {
    if (!id) return null;
    if (this.db && this.db.objectStoreNames.contains(STORE_TEAMS)) {
      return (await txPromise(this.db, STORE_TEAMS, 'readonly', (s) => s.get(id))) || null;
    }
    return readFallback().teams[id] || null;
  }

  async listTeams() {
    let items;
    if (this.db && this.db.objectStoreNames.contains(STORE_TEAMS)) {
      items = (await txPromise(this.db, STORE_TEAMS, 'readonly', (s) => s.getAll())) || [];
    } else {
      items = Object.values(readFallback().teams || {});
    }
    return items.sort((a, b) => String(a.created_at || a.updated_at || '').localeCompare(String(b.created_at || b.updated_at || '')));
  }

  async deleteTeam(id) {
    if (!id) return;
    if (this.db && this.db.objectStoreNames.contains(STORE_TEAMS)) {
      await txPromise(this.db, STORE_TEAMS, 'readwrite', (s) => s.delete(id));
    } else {
      const fb = readFallback();
      delete fb.teams[id];
      writeFallback(fb);
    }
  }

  // ---- Matches (isolated per `team_id`) ----
  async saveMatch(matchDoc) {
    if (!matchDoc || !matchDoc.id) return null;
    const stamped = {
      ...matchDoc,
      isTestMatch: Boolean(matchDoc.testMode || matchDoc.clock?.testMode),
      updated_at: new Date().toISOString(),
    };
    if (this.db) {
      await txPromise(this.db, STORE_MATCHES, 'readwrite', (s) => s.put(stamped));
    } else {
      const fb = readFallback();
      fb.matches[stamped.id] = stamped;
      writeFallback(fb);
    }
    await this.setMeta('activeMatchId', stamped.id);
    if (stamped.team_id) {
      const map = (await this.getMeta('activeMatchByTeam')) || {};
      await this.setMeta('activeMatchByTeam', { ...map, [stamped.team_id]: stamped.id });
    }
    return stamped;
  }

  async loadActiveMatch(teamId = null) {
    if (teamId) {
      return this.loadActiveMatchForTeam(teamId);
    }
    const activeId = await this.getMeta('activeMatchId');
    if (activeId) {
      const found = await this.getMatch(activeId);
      if (found) return found;
    }
    const all = await this.listMatches();
    return all[0] || null;
  }

  async loadActiveMatchForTeam(teamId) {
    if (!teamId) return null;
    const map = (await this.getMeta('activeMatchByTeam')) || {};
    const teamActiveId = map[teamId];
    if (teamActiveId) {
      const found = await this.getMatch(teamActiveId);
      if (found && found.team_id === teamId) return found;
    }
    const teamMatches = await this.listMatchesByTeam(teamId, { includeTests: true });
    return teamMatches[0] || null;
  }

  async getMatch(id) {
    if (this.db) {
      return txPromise(this.db, STORE_MATCHES, 'readonly', (s) => s.get(id));
    }
    return readFallback().matches[id] || null;
  }

  async listMatches({ includeTests = true, teamId = null } = {}) {
    let items;
    if (this.db) {
      items = (await txPromise(this.db, STORE_MATCHES, 'readonly', (s) => s.getAll())) || [];
    } else {
      items = Object.values(readFallback().matches);
    }
    if (teamId) {
      items = items.filter((m) => m.team_id === teamId);
    }
    if (!includeTests) {
      items = items.filter((m) => !(m.clock?.testMode || m.isTestMatch));
    }
    return items.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  }

  async listMatchesByTeam(teamId, { includeTests = true } = {}) {
    if (!teamId) return [];
    if (this.db) {
      try {
        const items = await txPromise(this.db, STORE_MATCHES, 'readonly', (s) => {
          if (s.indexNames.contains('by_team_id')) {
            return s.index('by_team_id').getAll(teamId);
          }
          return s.getAll();
        });
        let filtered = (items || []).filter((m) => m.team_id === teamId);
        if (!includeTests) {
          filtered = filtered.filter((m) => !(m.clock?.testMode || m.isTestMatch));
        }
        return filtered.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
      } catch {
        return this.listMatches({ includeTests, teamId });
      }
    }
    return this.listMatches({ includeTests, teamId });
  }

  async deleteMatch(id) {
    if (this.db) {
      await txPromise(this.db, STORE_MATCHES, 'readwrite', (s) => s.delete(id));
    } else {
      const fb = readFallback();
      delete fb.matches[id];
      writeFallback(fb);
    }
  }

  async deleteMatchesByTeam(teamId) {
    if (!teamId) return;
    const list = await this.listMatchesByTeam(teamId, { includeTests: true });
    for (const m of list) {
      await this.clearTelemetry(m.id);
      await this.deleteMatch(m.id);
    }
    const map = (await this.getMeta('activeMatchByTeam')) || {};
    if (map[teamId]) {
      const next = { ...map };
      delete next[teamId];
      await this.setMeta('activeMatchByTeam', next);
    }
  }

  // ---- Persistent Players Store (never wiped on match reset) ----
  async savePlayers(players) {
    const list = Array.isArray(players) ? players : [];
    const now = new Date().toISOString();
    if (this.db) {
      const tx = this.db.transaction(STORE_PLAYERS, 'readwrite');
      const store = tx.objectStore(STORE_PLAYERS);
      store.clear();
      list.forEach((p) => {
        if (!p?.id) return;
        store.put({ ...p, updated_at: p.updated_at || now });
      });
      await new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } else {
      const fb = readFallback();
      fb.players = {};
      list.forEach((p) => {
        if (p?.id) fb.players[p.id] = { ...p, updated_at: p.updated_at || now };
      });
      writeFallback(fb);
    }
  }

  async loadPlayers() {
    if (this.db) {
      const items = await txPromise(this.db, STORE_PLAYERS, 'readonly', (s) => s.getAll());
      return Array.isArray(items) ? items : [];
    }
    return Object.values(readFallback().players || {});
  }

  // ---- Match Telemetry Store ----
  async addTelemetryEvent(event) {
    if (!event?.id) return null;
    const stamped = { ...event, timestamp: event.timestamp || new Date().toISOString() };
    if (this.db) {
      await txPromise(this.db, STORE_TELEMETRY, 'readwrite', (s) => s.put(stamped));
    } else {
      const fb = readFallback();
      fb.matchTelemetry[stamped.id] = stamped;
      writeFallback(fb);
    }
    return stamped;
  }

  async loadTelemetry(matchId = null) {
    let items = [];
    if (this.db) {
      items = (await txPromise(this.db, STORE_TELEMETRY, 'readonly', (s) => s.getAll())) || [];
    } else {
      items = Object.values(readFallback().matchTelemetry || {});
    }
    const filtered = matchId ? items.filter((e) => e.matchId === matchId) : items;
    return filtered.sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)));
  }

  async clearTelemetry(matchId = null) {
    if (this.db) {
      if (!matchId) {
        await txPromise(this.db, STORE_TELEMETRY, 'readwrite', (s) => s.clear());
        return;
      }
      const all = await this.loadTelemetry(matchId);
      const tx = this.db.transaction(STORE_TELEMETRY, 'readwrite');
      const s = tx.objectStore(STORE_TELEMETRY);
      all.forEach((ev) => s.delete(ev.id));
      await new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } else {
      const fb = readFallback();
      if (!matchId) {
        fb.matchTelemetry = {};
      } else {
        Object.keys(fb.matchTelemetry).forEach((k) => {
          if (fb.matchTelemetry[k]?.matchId === matchId) delete fb.matchTelemetry[k];
        });
      }
      writeFallback(fb);
    }
  }

  // ---- Playbook ----
  async savePlaybook(plays) {
    if (this.db) {
      const tx = this.db.transaction(STORE_PLAYBOOK, 'readwrite');
      const store = tx.objectStore(STORE_PLAYBOOK);
      store.clear();
      (plays || []).forEach((p) => {
        store.put({ ...p, updated_at: p.updated_at || new Date().toISOString() });
      });
      await new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } else {
      const fb = readFallback();
      fb.playbook = {};
      (plays || []).forEach((p) => {
        fb.playbook[p.id] = p;
      });
      writeFallback(fb);
    }
  }

  async loadPlaybook() {
    if (this.db) {
      const items = await txPromise(this.db, STORE_PLAYBOOK, 'readonly', (s) => s.getAll());
      return Array.isArray(items) ? items : [];
    }
    return Object.values(readFallback().playbook || {});
  }

  // ---- Reusable Training Templates Store (`trainingTemplates`) ----
  async saveTrainingTemplate(tpl) {
    if (!tpl || !tpl.id) return null;
    const stamped = {
      ...tpl,
      reusable: tpl.reusable !== false,
      updated_at: new Date().toISOString(),
    };
    if (this.db && this.db.objectStoreNames.contains(STORE_TRAINING_TEMPLATES)) {
      await txPromise(this.db, STORE_TRAINING_TEMPLATES, 'readwrite', (s) => s.put(stamped));
    } else {
      const fb = readFallback();
      fb.trainingTemplates[stamped.id] = stamped;
      writeFallback(fb);
    }
    return stamped;
  }

  async getTrainingTemplate(id) {
    if (!id) return null;
    if (this.db && this.db.objectStoreNames.contains(STORE_TRAINING_TEMPLATES)) {
      return (await txPromise(this.db, STORE_TRAINING_TEMPLATES, 'readonly', (s) => s.get(id))) || null;
    }
    return readFallback().trainingTemplates?.[id] || null;
  }

  async listTrainingTemplates() {
    let items;
    if (this.db && this.db.objectStoreNames.contains(STORE_TRAINING_TEMPLATES)) {
      items = (await txPromise(this.db, STORE_TRAINING_TEMPLATES, 'readonly', (s) => s.getAll())) || [];
    } else {
      items = Object.values(readFallback().trainingTemplates || {});
    }
    return items.sort((a, b) => String(b.updated_at || b.date || '').localeCompare(String(a.updated_at || a.date || '')));
  }

  async deleteTrainingTemplate(id) {
    if (!id) return;
    if (this.db && this.db.objectStoreNames.contains(STORE_TRAINING_TEMPLATES)) {
      await txPromise(this.db, STORE_TRAINING_TEMPLATES, 'readwrite', (s) => s.delete(id));
    } else {
      const fb = readFallback();
      if (fb.trainingTemplates) delete fb.trainingTemplates[id];
      writeFallback(fb);
    }
  }

  // ---- Training Store (100% isolated from matches / matchTelemetry) ----
  async setTrainingItem(key, value) {
    if (!key) return;
    const updated_at = new Date().toISOString();
    if (this.db && this.db.objectStoreNames.contains(STORE_TRAINING)) {
      await txPromise(this.db, STORE_TRAINING, 'readwrite', (s) => s.put({ key, value, updated_at }));
    } else {
      const fb = readTrainingFallback();
      fb[key] = value;
      writeTrainingFallback(fb);
    }
  }

  async getTrainingItem(key) {
    if (!key) return null;
    if (this.db && this.db.objectStoreNames.contains(STORE_TRAINING)) {
      const row = await txPromise(this.db, STORE_TRAINING, 'readonly', (s) => s.get(key));
      return row ? row.value : null;
    }
    const fb = readTrainingFallback();
    return Object.prototype.hasOwnProperty.call(fb, key) ? fb[key] : null;
  }

  async loadAllTraining() {
    if (this.db && this.db.objectStoreNames.contains(STORE_TRAINING)) {
      const rows = (await txPromise(this.db, STORE_TRAINING, 'readonly', (s) => s.getAll())) || [];
      const out = {};
      rows.forEach((r) => {
        if (r?.key) out[r.key] = r.value;
      });
      return out;
    }
    return readTrainingFallback();
  }

  async clearTraining() {
    if (this.db && this.db.objectStoreNames.contains(STORE_TRAINING)) {
      await txPromise(this.db, STORE_TRAINING, 'readwrite', (s) => s.clear());
    } else {
      try { localStorage.removeItem(FALLBACK_TRAINING_KEY); } catch { /* noop */ }
    }
  }

  // ---- Meta ----
  async setMeta(key, value) {
    if (this.db) {
      await txPromise(this.db, STORE_META, 'readwrite', (s) => s.put({ key, value }));
    } else {
      const fb = readFallback();
      fb.meta[key] = value;
      writeFallback(fb);
    }
  }

  async getMeta(key) {
    if (this.db) {
      const row = await txPromise(this.db, STORE_META, 'readonly', (s) => s.get(key));
      return row ? row.value : null;
    }
    return readFallback().meta[key] ?? null;
  }

  async clearMatchOnly(matchId = null) {
    await this.clearTelemetry(matchId);
    if (matchId) await this.deleteMatch(matchId);
  }

  async clearAll() {
    if (this.db) {
      const candidates = [
        STORE_TEAMS,
        STORE_MATCHES,
        STORE_PLAYERS,
        STORE_TELEMETRY,
        STORE_PLAYBOOK,
        STORE_TRAINING_TEMPLATES,
        STORE_TRAINING,
        STORE_META,
      ];
      const stores = candidates.filter((name) => this.db.objectStoreNames.contains(name));
      const tx = this.db.transaction(stores, 'readwrite');
      stores.forEach((name) => tx.objectStore(name).clear());
      await new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } else {
      localStorage.removeItem(FALLBACK_KEY);
      try { localStorage.removeItem(FALLBACK_TRAINING_KEY); } catch { /* noop */ }
    }
  }

  // ---- JSON Export / Import Helpers ----
  buildExportBundle(matchDoc, playbook, players = null, telemetry = null, extra = {}) {
    return JSON.stringify(
      {
        schema: 'terrassa-f7-pro/v2',
        exported_at: new Date().toISOString(),
        team_id: matchDoc.team_id,
        test_mode: Boolean(matchDoc.testMode || matchDoc.clock?.testMode),
        match: matchDoc,
        rival: matchDoc.rival || null,
        players: players || matchDoc.players || [],
        playbook: Array.isArray(playbook) ? playbook : [],
        matchTelemetry: Array.isArray(telemetry) ? telemetry : [],
        matchHistory: Array.isArray(extra.matchHistory) ? extra.matchHistory : [],
        settings: extra.settings || {},
      },
      null,
      2
    );
  }

  buildPlayersExportJSON(players, teamId) {
    return JSON.stringify(
      {
        schema: 'terrassa-f7-players/v1',
        exported_at: new Date().toISOString(),
        team_id: teamId,
        players: players || [],
      },
      null,
      2
    );
  }

  parsePlayersImportJSON(rawString) {
    const parsed = JSON.parse(rawString);
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.players)
        ? parsed.players
        : Array.isArray(parsed?.match?.players)
          ? parsed.match.players
          : null;
    if (!list) throw new Error('JSON de plantilla no válido.');
    return list;
  }

  buildRivalExportJSON(rival) {
    return JSON.stringify(
      {
        schema: 'terrassa-f7-rival/v1',
        exported_at: new Date().toISOString(),
        rival: {
          name: rival?.name || 'RIVAL',
          color: rival?.color || '#0ea5e9',
          formation: rival?.formation || '2-3-1',
          style: rival?.style || { block: 'mid', buildUp: 'short', transitions: 'fast' },
          threats: Array.isArray(rival?.threats) ? rival.threats : [],
        },
      },
      null,
      2
    );
  }

  parseRivalImportJSON(rawString) {
    const parsed = JSON.parse(rawString);
    const r = parsed?.rival || (parsed?.name && parsed?.formation ? parsed : null);
    if (!r) throw new Error('JSON de rival no válido.');
    return {
      name: String(r.name || 'RIVAL').slice(0, 28),
      color: String(r.color || '#0ea5e9'),
      formation: String(r.formation || '2-3-1'),
      style: {
        block: ['high', 'mid', 'low'].includes(r.style?.block) ? r.style.block : 'mid',
        buildUp: ['short', 'direct', 'wide'].includes(r.style?.buildUp) ? r.style.buildUp : 'short',
        transitions: ['fast', 'controlled'].includes(r.style?.transitions) ? r.style.transitions : 'fast',
      },
      threats: Array.isArray(r.threats) ? r.threats : [],
    };
  }

  parseImportBundle(rawString) {
    const parsed = JSON.parse(rawString);
    if (parsed?.schema === 'terrassa-f7-pro/v2' && parsed.match) {
      return {
        match: parsed.match,
        players: Array.isArray(parsed.players) ? parsed.players : parsed.match.players || null,
        playbook: Array.isArray(parsed.playbook) ? parsed.playbook : null,
        telemetry: Array.isArray(parsed.matchTelemetry) ? parsed.matchTelemetry : null,
        matchHistory: Array.isArray(parsed.matchHistory) ? parsed.matchHistory : null,
        settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : null,
      };
    }
    if (parsed?.match && parsed?.parts) {
      return { match: parsed, players: parsed.players || null, playbook: null, telemetry: null, matchHistory: null, settings: null };
    }
    throw new Error('Archivo JSON no compatible con Terrassa F7 Pro v2.');
  }
}
