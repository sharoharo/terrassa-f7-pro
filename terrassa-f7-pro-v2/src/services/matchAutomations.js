/**
 * Automatizaciones de partido en tiempo real — Terrassa F7 Pro v2.
 * Detecta con precisión (incluso tras bloqueo de pantalla o pestaña en segundo plano)
 * el pre-aviso y el fin exacto de cada parte usando el cálculo real del reloj:
 *   elapsedSec + (running ? (Date.now() - lastTickAt) / 1000 : 0)
 *
 * Garantiza emisión única por parte mediante `clock.periodEndAnnounced` y
 * `clock.periodWarningAnnounced`.
 */

import { SPEECH_TEMPLATES } from './speechTemplates.js';

export const MATCH_EVENTS = {
  PERIOD_ENDED: 'PERIOD_ENDED',
  PERIOD_WARNING: 'PERIOD_WARNING',
};

export const MIN_DURATION_FOR_PREWARNING_SEC = 45;
export const DEFAULT_PREWARNING_SEC = 15;
export const DEFAULT_PERIOD_DURATION_SEC = 15 * 60; // 900 s (15 min estándar F7)

export class MatchAutomations {
  constructor({ store, onEvent } = {}) {
    this.store = store;
    this.listeners = new Map();
    if (typeof onEvent === 'function') {
      this.on('*', onEvent);
    }
  }

  on(eventType, handler) {
    if (typeof handler !== 'function') return () => {};
    if (!this.listeners.has(eventType)) this.listeners.set(eventType, new Set());
    this.listeners.get(eventType).add(handler);
    return () => this.off(eventType, handler);
  }

  off(eventType, handler) {
    this.listeners.get(eventType)?.delete(handler);
  }

  emit(event) {
    const specific = this.listeners.get(event.type);
    if (specific) specific.forEach((fn) => fn(event));
    const wildcard = this.listeners.get('*');
    if (wildcard) wildcard.forEach((fn) => fn(event));

    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('terrassa:match-event', { detail: event }));
    }
  }

  /**
   * Evalúa el estado real del cronómetro en `now` (por defecto Date.now()).
   * Devuelve el array de eventos emitidos en esta evaluación (0 o 1).
   */
  evaluate(now = Date.now()) {
    const clock = this.store?.state?.match?.clock;
    if (!clock || !clock.running) return [];

    const periodDurationSec = Math.max(10, Number(clock.periodDurationSec) || DEFAULT_PERIOD_DURATION_SEC);
    const elapsedSec = this.store.getLiveElapsedSec(now);
    const period = Math.max(1, Math.min(4, Number(clock.period) || 1));
    const testMode = Boolean(clock.testMode);

    // 1. Fin exacto de parte (prioridad máxima: si el bloqueo saltó el pre-aviso, solo avisa fin de parte)
    if (elapsedSec >= periodDurationSec && !clock.periodEndAnnounced) {
      const message = SPEECH_TEMPLATES.CRITICAL.periodEnd(period);
      const event = {
        type: MATCH_EVENTS.PERIOD_ENDED,
        period,
        elapsedSec,
        periodDurationSec,
        testMode,
        autoPaused: Boolean(clock.autoPauseOnPeriodEnd),
        message,
        at: now,
      };

      this.store.markPeriodEnded({ elapsedSec, now, alert: event });
      this.emit(event);
      return [event];
    }

    // 2. Pre-aviso único opcional cuando falten <= preEndWarningSec (por defecto 15 s) y la parte dure >= 45 s
    const preWarnSec = Number(clock.preEndWarningSec ?? DEFAULT_PREWARNING_SEC);
    const remainingSec = periodDurationSec - elapsedSec;
    if (
      !clock.periodEndAnnounced &&
      !clock.periodWarningAnnounced &&
      preWarnSec > 0 &&
      periodDurationSec >= MIN_DURATION_FOR_PREWARNING_SEC &&
      remainingSec > 0 &&
      remainingSec <= preWarnSec
    ) {
      const remRounded = Math.max(1, Math.ceil(remainingSec));
      const message = SPEECH_TEMPLATES.CRITICAL.periodWarning(remRounded);
      const event = {
        type: MATCH_EVENTS.PERIOD_WARNING,
        period,
        remainingSec: remRounded,
        elapsedSec,
        periodDurationSec,
        testMode,
        message,
        at: now,
      };

      this.store.markPeriodWarning({ remainingSec: remRounded, elapsedSec, now, alert: event });
      this.emit(event);
      return [event];
    }

    return [];
  }
}
