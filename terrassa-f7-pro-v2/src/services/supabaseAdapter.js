/**
 * Adaptador REST ligero para sincronización opcional con Supabase (Auth + RLS + JSONB).
 * Permanece 100 % desactivado/offline hasta que el usuario configure URL y anonKey.
 * NO guarda claves ni secretos en el repositorio.
 */

export class SupabaseSyncAdapter {
  constructor(config = null) {
    this.updateConfig(config);
  }

  updateConfig(config) {
    this.url = String(config?.url || '').trim().replace(/\/+$/, '');
    this.anonKey = String(config?.anonKey || '').trim();
    this.accessToken = String(config?.accessToken || '').trim();
    this.teamId = String(config?.teamId || '').trim();
    this.enabled = Boolean(config?.enabled && this.url && this.anonKey && this.teamId);
  }

  isConfigured() {
    return Boolean(this.url && this.anonKey && this.teamId);
  }

  _headers() {
    const token = this.accessToken || this.anonKey;
    return {
      apikey: this.anonKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    };
  }

  async pushPlayers(players) {
    if (!this.enabled) return { ok: false, skipped: true };
    const rows = (players || []).map((p) => ({
      id: p.id,
      team_id: this.teamId,
      payload: p,
      updated_at: p.updated_at || new Date().toISOString(),
    }));
    const res = await fetch(`${this.url}/rest/v1/players`, {
      method: 'POST',
      headers: this._headers(),
      body: JSON.stringify(rows),
    });
    if (!res.ok) throw new Error(`Supabase players push: HTTP ${res.status}`);
    return { ok: true, count: rows.length };
  }

  async pullPlayers() {
    if (!this.enabled) return [];
    const res = await fetch(
      `${this.url}/rest/v1/players?team_id=eq.${encodeURIComponent(this.teamId)}&select=payload`,
      { headers: this._headers() }
    );
    if (!res.ok) throw new Error(`Supabase players pull: HTTP ${res.status}`);
    const data = await res.json();
    return (data || []).map((r) => r.payload).filter(Boolean);
  }

  async pushMatch(matchDoc) {
    if (!this.enabled || !matchDoc?.id) return { ok: false, skipped: true };
    const row = {
      id: matchDoc.id,
      team_id: this.teamId,
      is_test: Boolean(matchDoc.testMode || matchDoc.clock?.testMode),
      payload: matchDoc,
      updated_at: matchDoc.updated_at || new Date().toISOString(),
    };
    const res = await fetch(`${this.url}/rest/v1/matches`, {
      method: 'POST',
      headers: this._headers(),
      body: JSON.stringify([row]),
    });
    if (!res.ok) throw new Error(`Supabase match push: HTTP ${res.status}`);
    return { ok: true };
  }

  async pushPlaybook(plays) {
    if (!this.enabled) return { ok: false, skipped: true };
    const rows = (plays || []).map((p) => ({
      id: p.id,
      team_id: this.teamId,
      payload: p,
      updated_at: p.updated_at || new Date().toISOString(),
    }));
    const res = await fetch(`${this.url}/rest/v1/playbook`, {
      method: 'POST',
      headers: this._headers(),
      body: JSON.stringify(rows),
    });
    if (!res.ok) throw new Error(`Supabase playbook push: HTTP ${res.status}`);
    return { ok: true, count: rows.length };
  }
}
