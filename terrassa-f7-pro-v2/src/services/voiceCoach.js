/**
 * Servicio de salida por voz offline (Web Speech API speechSynthesis, es-ES).
 * - Cola con prioridad: critical > query > soft
 * - Cooldown anti-spam (25s) para alertas suaves; críticas y consultas saltan la cola.
 * - Respeta modo Voz (off / alerts / all) y "Silenciar en Explicación"
 *   (manteniendo operativas las consultas bajo demanda).
 * - Notifica onSpeakStart / onSpeakEnd para pausar SpeechRecognition sin eco.
 */

const SOFT_COOLDOWN_MS = 25000;

const PRIORITY_RANK = {
  critical: 3,
  query: 2,
  soft: 1,
};

export class VoiceCoach {
  constructor({ getSettings, onSpeakStart, onSpeakEnd } = {}) {
    this.getSettings = getSettings || (() => ({ mode: 'alerts', muteInExplain: true, explainMode: false }));
    this.onSpeakStart = onSpeakStart || (() => {});
    this.onSpeakEnd = onSpeakEnd || (() => {});
    this.queue = [];
    this.speaking = false;
    this.lastSpokenText = '';
    this.cooldowns = new Map();
    this.supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  /**
   * Encola una locución con prioridad: 'critical' | 'query' | 'soft'.
   * `key` controla el cooldown anti-spam para alertas repetidas.
   */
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

    // Cooldown anti-spam solo para alertas suaves
    if (priority === 'soft' && key) {
      const lastAt = this.cooldowns.get(key) || 0;
      if (Date.now() - lastAt < SOFT_COOLDOWN_MS) return false;
      this.cooldowns.set(key, Date.now());
    }

    this.lastSpokenText = clean;

    if (!this.supported) {
      return true;
    }

    const item = { text: clean, priority, rank: PRIORITY_RANK[priority] || 1 };

    // Críticas y consultas saltan la cola y cortan cualquier alerta suave en curso
    if (isCritical || isQuery) {
      if (this.speaking) {
        try { window.speechSynthesis.cancel(); } catch { /* noop */ }
        this.speaking = false;
      }
      this.queue = [item, ...this.queue.filter((q) => q.rank >= 2)];
    } else {
      // Evita duplicar la misma alerta suave pendiente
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
    if (this.supported) {
      try { window.speechSynthesis.cancel(); } catch { /* noop */ }
    }
    this.onSpeakEnd();
  }

  _drain() {
    if (!this.supported || this.speaking || !this.queue.length) return;
    const next = this.queue.shift();
    if (!next) return;

    const utter = new SpeechSynthesisUtterance(next.text);
    utter.lang = 'es-ES';
    utter.rate = 1.06;
    utter.pitch = 1.0;

    // Preferir voz local española si está instalada en el dispositivo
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
      this.onSpeakEnd();
      if (this.queue.length > 0) this._drain();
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

  // 1. Alerta crítica de tarjeta azul con sugerencia de relevo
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

  // 2. Ventana de cambios / descanso al cambiar a una parte
  if (reason === 'mode' && part) {
    const pending = part.pendingSubs?.length || 0;
    if (pending > 0) {
      coach.say(`Parte ${part.number}. Hay ${pending} cambio${pending > 1 ? 's' : ''} pendiente${pending > 1 ? 's' : ''} de descanso.`, {
        priority: 'soft',
        key: `pending_${part.id}`,
      });
    }
  }

  // 3. Huecos sin cubrir o falta portero (solo en partes)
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

  // 4. Riesgo de incumplir el mínimo de partes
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
