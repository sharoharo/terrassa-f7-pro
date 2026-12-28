/**
 * Servicio de salida por voz offline (Web Speech API speechSynthesis, es-ES).
 * - Cola con prioridad: critical > query > soft
 * - Cooldown adaptativo anti-spam: 25 s base; +50% (37.5 s) si >= 60% de alertas suaves
 *   de la parte actual han sido descartadas (`tacticalMetrics.getSoftCooldownMultiplier`).
 * - Pausa `SpeechRecognition` mientras habla `speechSynthesis` + **300 ms de margen**.
 */

import { getRoundedSoftCooldownSec } from './tacticalMetrics.js';

const BASE_SOFT_COOLDOWN_SEC = 25;
const ECHO_MARGIN_MS = 300;

const PRIORITY_RANK = {
  critical: 3,
  query: 2,
  soft: 1,
};

export class VoiceCoach {
  constructor({ getSettings, getTelemetry, getPeriod, onSpeakStart, onSpeakEnd } = {}) {
    this.getSettings = getSettings || (() => ({ mode: 'alerts', muteInExplain: true, explainMode: false }));
    this.getTelemetry = getTelemetry || (() => []);
    this.getPeriod = getPeriod || (() => 1);
    this.onSpeakStart = onSpeakStart || (() => {});
    this.onSpeakEnd = onSpeakEnd || (() => {});
    this.queue = [];
    this.speaking = false;
    this.lastSpokenText = '';
    this.cooldowns = new Map();
    this._endTimer = null;
    this.supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  getSoftCooldownSec() {
    return getRoundedSoftCooldownSec(this.getTelemetry(), this.getPeriod(), BASE_SOFT_COOLDOWN_SEC);
  }

  getSoftCooldownMs() {
    return this.getSoftCooldownSec() * 1000;
  }

  say(text, { priority = 'soft', key = null, force = false } = {}) {
    const clean = String(text || '').trim();
    if (!clean) return false;

    const settings = this.getSettings();
    const isQuery = priority === 'query';
    const isCritical = priority === 'critical';

    if (!force) {
      if (settings.mode === 'off' && !isQuery) return false;
      if (settings.mode === 'alerts' && priority === 'soft') return false;
      if (settings.explainMode && settings.muteInExplain && !isQuery && !isCritical) return false;
    }

    // Adaptive anti-spam cooldown for soft alerts ONLY (critical and query bypass completely)
    if (priority === 'soft' && key) {
      const lastAt = this.cooldowns.get(key) || 0;
      const cooldownMs = this.getSoftCooldownMs();
      if (Date.now() - lastAt < cooldownMs) return false;
      this.cooldowns.set(key, Date.now());
    }

    this.lastSpokenText = clean;

    if (!this.supported) {
      return true;
    }

    const item = { text: clean, priority, rank: PRIORITY_RANK[priority] || 1 };

    if (isCritical || isQuery) {
      if (this.speaking) {
        try { window.speechSynthesis.cancel(); } catch { /* noop */ }
        this.speaking = false;
      }
      this.queue = [item, ...this.queue.filter((q) => q.rank >= 2)];
    } else {
      if (this.queue.some((q) => q.text === clean)) return false;
      this.queue.push(item);
      this.queue.sort((a, b) => b.rank - a.rank);
    }

    this._drain();
    return true;
  }

  repeatLast() {
    if (!this.lastSpokenText) {
      return this.say('Aún no he dicho nada.', { priority: 'query', force: true });
    }
    return this.say(this.lastSpokenText, { priority: 'query', force: true });
  }

  stopAll() {
    this.queue = [];
    this.speaking = false;
    if (this._endTimer) {
      clearTimeout(this._endTimer);
      this._endTimer = null;
    }
    if (this.supported) {
      try { window.speechSynthesis.cancel(); } catch { /* noop */ }
    }
    this._notifyEndWithMargin();
  }

  _notifyEndWithMargin() {
    if (this._endTimer) clearTimeout(this._endTimer);
    this._endTimer = setTimeout(() => {
      this._endTimer = null;
      this.onSpeakEnd();
    }, ECHO_MARGIN_MS);
  }

  _drain() {
    if (!this.supported || this.speaking || !this.queue.length) return;
    const next = this.queue.shift();
    if (!next) return;

    if (this._endTimer) {
      clearTimeout(this._endTimer);
      this._endTimer = null;
    }

    const utter = new SpeechSynthesisUtterance(next.text);
    utter.lang = 'es-ES';
    utter.rate = 1.06;
    utter.pitch = 1.0;

    try {
      const voices = window.speechSynthesis.getVoices() || [];
      const esVoice = voices.find((v) => v.lang?.toLowerCase().startsWith('es-es')) ||
        voices.find((v) => v.lang?.toLowerCase().startsWith('es'));
      if (esVoice) utter.voice = esVoice;
    } catch { /* noop */ }

    this.speaking = true;
    this.onSpeakStart();

    const finish = () => {
      this.speaking = false;
      if (this.queue.length > 0) {
        this._drain();
      } else {
        this._notifyEndWithMargin();
      }
    };
    utter.onend = finish;
    utter.onerror = finish;

    try {
      window.speechSynthesis.speak(utter);
    } catch {
      finish();
    }
  }
}

/**
 * Evaluador de alertas automáticas de alta señal para el banquillo.
 */
export function evaluateVoiceAlerts(store, coach, reason = '') {
  if (!coach) return;
  const { state } = store;
  const part = store.getCurrentPart();

  // Alerta crítica de tarjeta azul con sugerencia de relevo
  if (reason === 'blueCard' && state.ui.blueCardPrompt) {
    const bp = state.ui.blueCardPrompt;
    const locked = store.getPlayerById(bp.playerId);
    const sug = bp.suggestedName
      ? `Sugiero meter a ${bp.suggestedName} en ${bp.slot}.`
      : 'Sin suplentes disponibles.';
    coach.say(`Tarjeta azul para ${locked?.name || 'jugador'}. ${sug}`, {
      priority: 'critical',
      key: `blue_${bp.playerId}`,
    });
    return;
  }

  // Ventana de cambios / descanso al cambiar a una parte
  if (reason === 'mode' && part) {
    const pending = part.pendingSubs?.length || 0;
    if (pending > 0) {
      coach.say(`Parte ${part.number}. Hay ${pending} cambio${pending > 1 ? 's' : ''} pendiente${pending > 1 ? 's' : ''} de descanso.`, {
        priority: 'soft',
        key: `pending_${part.id}`,
      });
    }
  }

  // Huecos sin cubrir o falta portero (solo en partes)
  if (part && ['mode', 'formation', 'swap', 'periodStart', 'roster'].includes(reason)) {
    const tokens = part.homeTokens || [];
    const hasGK = tokens.some((t) => t.slot === 'P' && t.playerId);
    const empties = tokens.filter((t) => !t.playerId).length;
    if (!hasGK) {
      coach.say(`Atención: falta portero asignado en parte ${part.number}.`, {
        priority: 'soft',
        key: `nogk_${part.id}`,
      });
    } else if (empties > 0) {
      coach.say(`Atención: ${empties} puesto${empties > 1 ? 's' : ''} sin cubrir.`, {
        priority: 'soft',
        key: `empty_${part.id}_${empties}`,
      });
    }
  }

  // Riesgo de incumplir el mínimo de partes
  if (['mode', 'swap', 'autoLineup', 'periodEnd'].includes(reason)) {
    const minReq = Number(state.match.competitionRules?.minPeriodsPerPlayer || 0);
    if (minReq > 0) {
      const warns = store.getWarnings().filter((w) => w.includes('bajo mínimo'));
      if (warns.length > 0) {
        coach.say(`Aviso de normativa: ${warns.length} jugador${warns.length > 1 ? 'es' : ''} bajo mínimo de ${minReq} partes.`, {
          priority: 'soft',
          key: `minwarn_${warns.length}`,
        });
      }
    }
  }
}
