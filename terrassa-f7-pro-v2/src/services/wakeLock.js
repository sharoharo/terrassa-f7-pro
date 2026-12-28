/**
 * Wake Lock API helper — Terrassa F7 Pro v2.4.
 * Mantiene la pantalla encendida automáticamente mientras el cronómetro corre.
 * Falla de forma silenciosa en navegadores sin soporte (nunca bloquea la app).
 */

export class WakeLockService {
  constructor() {
    this.sentinel = null;
    this.wanted = false;
    this.supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  }

  async setActive(active) {
    this.wanted = Boolean(active);
    if (!this.supported) return false;
    if (this.wanted) return this.acquire();
    return this.release();
  }

  async acquire() {
    if (!this.supported || !this.wanted) return false;
    if (this.sentinel && !this.sentinel.released) return true;
    try {
      this.sentinel = await navigator.wakeLock.request('screen');
      this.sentinel.addEventListener?.('release', () => {
        this.sentinel = null;
      });
      return true;
    } catch {
      this.sentinel = null;
      return false;
    }
  }

  async release() {
    if (!this.sentinel) return false;
    try {
      await this.sentinel.release();
    } catch { /* noop */ }
    this.sentinel = null;
    return true;
  }

  async handleVisibilityChange() {
    if (typeof document !== 'undefined' && !document.hidden && this.wanted) {
      await this.acquire();
    }
  }
}
