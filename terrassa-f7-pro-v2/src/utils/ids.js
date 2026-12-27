/**
 * Utilidades puras de identidad (UUID v4), marcas temporales ISO y escape HTML.
 * Preparado para sincronización futura con Supabase (Auth + RLS + JSONB).
 */

export const DEFAULT_TEAM_ID = 'team_terrassa_f7_001';

export function uuidv4() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function nowIso() {
  return new Date().toISOString();
}

export function stampEntity(obj, teamId = DEFAULT_TEAM_ID) {
  return {
    ...obj,
    id: obj.id || uuidv4(),
    team_id: obj.team_id || teamId,
    updated_at: nowIso(),
  };
}

export function deepClone(value) {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function clamp01(val, pad = 0.02) {
  return Math.max(pad, Math.min(1 - pad, Number(val) || 0));
}
