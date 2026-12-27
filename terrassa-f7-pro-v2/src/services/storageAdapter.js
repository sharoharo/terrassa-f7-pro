/**
 * Adaptador de persistencia Local-First sobre IndexedDB (con respaldo en localStorage).
 * Todas las entidades llevan `id` (UUID), `team_id` y `updated_at` para permitir
 * conectar Supabase (Auth + RLS + JSONB) en Fase 2 sin tocar la UI.
 */

const DB_NAME = 'terrassa_f7_pro_v2_db';
const DB_VERSION = 1;
const STORE_MATCHES = 'matches';
const STORE_PLAYBOOK = 'playbook';
const STORE_META = 'meta';

const FALLBACK_KEY = 'terrassa_f7_pro_v2_idb_fallback';

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MATCHES)) {
        db.createObjectStore(STORE_MATCHES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PLAYBOOK)) {
        db.createObjectStore(STORE_PLAYBOOK, { keyPath: 'id' });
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
    return raw ? JSON.parse(raw) : { matches: {}, playbook: {}, meta: {} };
  } catch {
    return { matches: {}, playbook: {}, meta: {} };
  }
}

function writeFallback(data) {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(data));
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

  async saveMatch(matchDoc) {
    if (!matchDoc || !matchDoc.id) return null;
    const stamped = {
      ...matchDoc,
      isTestMatch: Boolean(matchDoc.clock?.testMode),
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
    return stamped;
  }

  async loadActiveMatch() {
    const activeId = await this.getMeta('activeMatchId');
    if (activeId) {
      const found = await this.getMatch(activeId);
      if (found) return found;
    }
    const all = await this.listMatches();
    return all[0] || null;
  }

  async getMatch(id) {
    if (this.db) {
      return txPromise(this.db, STORE_MATCHES, 'readonly', (s) => s.get(id));
    }
    return readFallback().matches[id] || null;
  }

  async listMatches({ includeTests = true } = {}) {
    let items;
    if (this.db) {
      items = (await txPromise(this.db, STORE_MATCHES, 'readonly', (s) => s.getAll())) || [];
    } else {
      items = Object.values(readFallback().matches);
    }
    if (!includeTests) {
      items = items.filter((m) => !(m.clock?.testMode || m.isTestMatch));
    }
    return items.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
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

  async clearAll() {
    if (this.db) {
      const tx = this.db.transaction([STORE_MATCHES, STORE_PLAYBOOK, STORE_META], 'readwrite');
      tx.objectStore(STORE_MATCHES).clear();
      tx.objectStore(STORE_PLAYBOOK).clear();
      tx.objectStore(STORE_META).clear();
      await new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } else {
      localStorage.removeItem(FALLBACK_KEY);
    }
  }

  /** Exporta un paquete JSON compatible con partidos + biblioteca (y futura migración Supabase). */
  buildExportBundle(matchDoc, playbook) {
    return JSON.stringify(
      {
        schema: 'terrassa-f7-pro/v2',
        exported_at: new Date().toISOString(),
        team_id: matchDoc.team_id,
        test_mode: Boolean(matchDoc.clock?.testMode),
        match: matchDoc,
        playbook,
      },
      null,
      2
    );
  }

  parseImportBundle(rawString) {
    const parsed = JSON.parse(rawString);
    if (parsed?.schema === 'terrassa-f7-pro/v2' && parsed.match) {
      return {
        match: parsed.match,
        playbook: Array.isArray(parsed.playbook) ? parsed.playbook : null,
      };
    }
    if (parsed?.match && parsed?.parts) {
      return { match: parsed, playbook: null };
    }
    throw new Error('Archivo JSON no compatible con Terrassa F7 Pro v2.');
  }
}
