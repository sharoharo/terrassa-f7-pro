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

function scoreSpanishVoice(v) {
  if (!v || !v.lang) return -1;
  const lang = v.lang.toLowerCase();
  if (!lang.startsWith('es')) return -1;
  const name = String(v.name || '').toLowerCase();
  let score = lang.startsWith('es-es') ? 40 : 20;
  if (/natural|neural|online.*natural|premium|enhanced|siri/.test(name)) score += 60;
  if (/google/.test(name)) score += 32;
  if (/monica|mónica|jorge|helena|lucia|lucía|paulina|diego|marisol|sabina|elvira|alvaro|álvaro|sofia|sofía/.test(name)) score += 26;
  if (/compact|espeak|festival/.test(name)) score -= 40;
  if (v.localService) score += 6;
  return score;
}

export function listSpanishVoices() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    const raw = window.speechSynthesis.getVoices() || [];
    return raw
      .map((v) => ({ v, score: scoreSpanishVoice(v) }))
      .filter((item) => item.score >= 0)
      .sort((a, b) => b.score - a.score)
      .map(({ v, score }) => ({
        voiceURI: v.voiceURI,
        name: v.name,
        lang: v.lang,
        localService: Boolean(v.localService),
        tier: score >= 95 ? 'Natural' : score >= 60 ? 'Mejorada' : 'Estándar',
      }));
  } catch {
    return [];
  }
}

export function pickBestSpanishVoice(voices = [], preferredURI = '') {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  if (preferredURI) {
    const exact = voices.find((v) => v.voiceURI === preferredURI);
    if (exact) return exact;
  }
  const scored = voices
    .map((v) => ({ v, score: scoreSpanishVoice(v) }))
    .filter((item) => item.score >= 0)
    .sort((a, b) => b.score - a.score);
  return scored[0]?.v || null;
}

export class VoiceCoach {
  constructor({ getSettings, getTelemetry, getPeriod, onSpeakStart, onSpeakEnd, onVoicesLoaded } = {}) {
    this.getSettings = getSettings || (() => ({ mode: 'alerts', muteInExplain: true, explainMode: false, voiceURI: '', voiceRate: 0.98 }));
    this.getTelemetry = getTelemetry || (() => []);
    this.getPeriod = getPeriod || (() => 1);
    this.onSpeakStart = onSpeakStart || (() => {});
    this.onSpeakEnd = onSpeakEnd || (() => {});
    this.onVoicesLoaded = onVoicesLoaded || (() => {});
    this.queue = [];
    this.speaking = false;
    this.lastSpokenText = '';
    this.cooldowns = new Map();
    this._endTimer = null;
    this.supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
    this._voices = [];

    if (this.supported) {
      this._refreshVoices();
      if (typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', () => {
          this._refreshVoices();
          this.onVoicesLoaded(listSpanishVoices());
        });
      }
    }
  }

  _refreshVoices() {
    try {
      this._voices = window.speechSynthesis.getVoices() || [];
    } catch {
      this._voices = [];
    }
  }

  getSoftCooldownSec() {
    return getRoundedSoftCooldownSec(this.getTelemetry(), this.getPeriod(), BASE_SOFT_COOLDOWN_SEC);
  }

  getSoftCooldownMs() {
    return this.getSoftCooldownSec() * 1000;
  }

  say(text, { priority = 'soft', key = null, force = false, onDone = null } = {}) {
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
      if (typeof onDone === 'function') {
        setTimeout(() => onDone({ cancelled: false, fallback: true }), 0);
      }
      return true;
    }

    const item = { text: clean, priority, rank: PRIORITY_RANK[priority] || 1, onDone };

    if (isCritical || isQuery) {
      if (this.speaking) {
        this._cancelledCurrent = true;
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
    this._cancelledCurrent = true;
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

    const settings = this.getSettings();
    const rate = Number(settings.voiceRate);
    const utter = new SpeechSynthesisUtterance(next.text);
    utter.lang = 'es-ES';
    utter.rate = Number.isFinite(rate) ? Math.max(0.8, Math.min(1.3, rate)) : 0.98;
    utter.pitch = 1.0;

    try {
      if (!this._voices.length) this._refreshVoices();
      const chosen = pickBestSpanishVoice(this._voices, settings.voiceURI || '');
      if (chosen) {
        utter.voice = chosen;
        utter.lang = chosen.lang || 'es-ES';
      }
    } catch { /* noop */ }

    this.speaking = true;
    this._cancelledCurrent = false;
    this.onSpeakStart();

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      const wasCancelled = Boolean(this._cancelledCurrent);
      this._cancelledCurrent = false;
      this.speaking = false;
      if (typeof next.onDone === 'function') {
        try { next.onDone({ cancelled: wasCancelled }); } catch { /* noop */ }
      }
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
  if (!coach || store?.isTrainingMode?.()) return;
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

  // Desajuste de emparejamiento / hueco del XI (`matchupScore`) o crisis fusionada
  if (['rival', 'swap', 'formation', 'playbookApply', 'roster', 'goal'].includes(reason)) {
    const autos = store.getActiveAutomations?.() || [];
    const crisis = autos.find((a) => a.trigger === 'crisis_fused');
    if (crisis) {
      coach.say(crisis.speech || crisis.headline, {
        priority: 'critical',
        key: crisis.id,
      });
      return;
    }
    const gap = autos.find((a) => a.trigger === 'matchup_gap' && a.priority === 'high');
    if (gap) {
      coach.say(gap.speech || gap.headline, {
        priority: 'soft',
        key: `matchup_${gap.suppressionKey || gap.id}`,
      });
    }
  }

  // Riesgo de incumplir el mínimo de partes
  if (['mode', 'swap', 'autoLineup', 'periodEnd'].includes(reason)) {
    const strictNorm = state.match.competitionRules?.strictNormative !== false && state.match.strictNormative !== false;
    const minReq = Number(state.match.competitionRules?.minPeriodsPerPlayer || 0);
    if (strictNorm && minReq > 0) {
      const warns = store.getWarnings().filter((w) => w.includes('bajo mínimo'));
      if (warns.length > 0) {
        coach.say(`Aviso de normativa: ${warns.length} jugador${warns.length > 1 ? 'es' : ''} bajo mínimo de ${minReq} ${minReq === 1 ? 'parte' : 'partes'}.`, {
          priority: 'soft',
          key: `minwarn_${warns.length}`,
        });
      }
    }
  }
}
