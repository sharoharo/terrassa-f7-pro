/**
 * Modal de Vídeo de Inicio de Partido (Presentación de Alineación Parte 1) — Terrassa F7 Pro.
 * Permite:
 *   1) Comprobar si los 7 titulares de Parte 1 están configurados (con accesos directos a Parte 1 / Autogenerar)
 *   2) Reproducir en vivo la presentación con "llumetes" y chimes opcionales en pantalla completa
 *   3) Generar y descargar un vídeo real (.mp4 / .webm 720×1280 vertical) 100 % offline
 *   4) Compartir directamente desde tablet/móvil (`navigator.share` si está disponible)
 */

import {
  buildPart1VideoPayload,
  createSynthAudio,
  drawIntroFrame,
  getVideoTiming,
  playCueSound,
  recordLineupVideo,
} from '../utils/lineupVideo.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from '../hud/icons.js';

export class LineupVideoModal {
  constructor(container, store, { onToast } = {}) {
    this.container = container;
    this.store = store;
    this.onToast = onToast || (() => {});
    this.isOpen = false;
    this.motto = '¡VAMOS TERRASSA!';
    this.showBench = true;
    this.withSound = true;
    this._rafId = null;
    this._audio = null;
    this._recordCtrl = null;
    this._recording = false;
    this._lastVideo = null;
    this._bindEvents();
  }

  _bindEvents() {
    this.container.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-lv-action]');
      if (!btn) return;
      const act = btn.dataset.lvAction;
      if (act === 'close') this.close();
      else if (act === 'goPart1') {
        this.close();
        this.store.setMode('part1');
      } else if (act === 'autoP1') {
        this.store.autoGenerateAllParts();
        this.onToast('Parte 1 autogenerada (7/7)');
        this._render();
      } else if (act === 'play') {
        this._playLivePreview();
      } else if (act === 'stop') {
        this._stopPreview();
        this._drawHeroFrame();
      } else if (act === 'export') {
        this._exportVideo();
      } else if (act === 'download') {
        this._triggerDownload();
      } else if (act === 'share') {
        this._shareVideo();
      }
    });

    this.container.addEventListener('input', (e) => {
      if (e.target.id === 'lv-motto') {
        this.motto = e.target.value;
        this._drawHeroFrame();
      }
    });

    this.container.addEventListener('change', (e) => {
      if (e.target.id === 'lv-bench') {
        this.showBench = e.target.checked;
        this._drawHeroFrame();
      } else if (e.target.id === 'lv-sound') {
        this.withSound = e.target.checked;
      }
    });
  }

  open() {
    this.isOpen = true;
    this.container.hidden = false;
    this._render();
  }

  close() {
    this._stopPreview();
    if (this._recordCtrl) {
      this._recordCtrl.cancelled = true;
      this._recordCtrl = null;
    }
    this._recording = false;
    this.isOpen = false;
    this.container.hidden = true;
    this.container.innerHTML = '';
  }

  _payload() {
    return buildPart1VideoPayload(this.store, {
      motto: this.motto,
      showBench: this.showBench,
    });
  }

  _stopPreview() {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    try { this._audio?.ctx?.close(); } catch { /* noop */ }
    this._audio = null;
    const playBtn = this.container.querySelector('[data-lv-action="stop"]');
    if (playBtn) {
      playBtn.dataset.lvAction = 'play';
      playBtn.innerHTML = `${icon('play', 'hud-ico-sm')}<span>Reproducir en vivo</span>`;
    }
  }

  _drawHeroFrame() {
    const canvas = this.container.querySelector('#lv-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const payload = this._payload();
    const timing = getVideoTiming(payload.starters.length, payload.showBench);
    // Show an exciting mid-reveal hero frame if ready, or intro card otherwise
    const heroT = payload.ok
      ? timing.pitchEnd + Math.min(3, payload.starters.length - 1) * timing.perPlayer + 0.5
      : 0.9;
    drawIntroFrame(ctx, canvas.width, canvas.height, heroT, payload);
  }

  _playLivePreview() {
    const payload = this._payload();
    if (!payload.ok) {
      this.onToast('Primero configura los 7 titulares de Parte 1');
      return;
    }
    const canvas = this.container.querySelector('#lv-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const timing = getVideoTiming(payload.starters.length, payload.showBench);
    this._stopPreview();

    if (this.withSound) {
      try { this._audio = createSynthAudio(); } catch { this._audio = null; }
    }

    const playBtn = this.container.querySelector('[data-lv-action="play"]');
    if (playBtn) {
      playBtn.dataset.lvAction = 'stop';
      playBtn.innerHTML = `${icon('stop', 'hud-ico-sm')}<span>Detener</span>`;
    }

    const startMs = performance.now();
    let firedIntro = false;
    let lastRevealIdx = -1;
    let firedFinale = false;

    const tick = () => {
      if (!this.isOpen) return;
      const elapsed = (performance.now() - startMs) / 1000;
      const t = Math.min(timing.totalSec, elapsed);
      drawIntroFrame(ctx, canvas.width, canvas.height, t, payload);

      if (this.withSound && this._audio) {
        if (!firedIntro) { firedIntro = true; playCueSound(this._audio, 'intro'); }
        const curIdx = t >= timing.pitchEnd && t < timing.revealEnd
          ? Math.floor((t - timing.pitchEnd) / timing.perPlayer)
          : -1;
        if (curIdx > lastRevealIdx && curIdx < payload.starters.length) {
          lastRevealIdx = curIdx;
          playCueSound(this._audio, 'pop', curIdx);
        }
        if (!firedFinale && t >= timing.revealEnd) {
          firedFinale = true;
          playCueSound(this._audio, 'finale');
        }
      }

      if (elapsed >= timing.totalSec) {
        this._stopPreview();
        return;
      }
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  async _exportVideo() {
    const payload = this._payload();
    if (!payload.ok) {
      this.onToast('Primero configura los 7 titulares de Parte 1');
      return;
    }
    if (this._recording) return;
    this._stopPreview();

    if (this._lastVideo?.url) {
      try { URL.revokeObjectURL(this._lastVideo.url); } catch { /* noop */ }
      this._lastVideo = null;
    }

    const bar = this.container.querySelector('#lv-progress-wrap');
    const fill = this.container.querySelector('#lv-progress-fill');
    const pct = this.container.querySelector('#lv-progress-txt');
    const exportBtn = this.container.querySelector('[data-lv-action="export"]');
    const doneRow = this.container.querySelector('#lv-done-row');

    if (bar) bar.hidden = false;
    if (doneRow) doneRow.hidden = true;
    if (exportBtn) { exportBtn.disabled = true; exportBtn.innerHTML = `${icon('film', 'hud-ico-sm')}<span>Grabando…</span>`; }

    this._recording = true;
    const ctrl = { cancelled: false };
    this._recordCtrl = ctrl;

    try {
      const res = await recordLineupVideo(payload, {
        withSound: this.withSound,
        fps: 30,
        controller: ctrl,
        onProgress: (ratio) => {
          const p = Math.round(ratio * 100);
          if (fill) fill.style.width = `${p}%`;
          if (pct) pct.textContent = `Grabando vídeo 9:16… ${p}%`;
        },
      });
      this._lastVideo = res;
      if (pct) pct.textContent = `¡Listo! ${res.fileName} (${res.durationSec}s)`;
      if (doneRow) doneRow.hidden = false;
      this.onToast(`Vídeo listo (${res.ext.toUpperCase()})`);
    } catch (err) {
      if (!ctrl.cancelled) this.onToast(err.message || 'No se pudo generar el vídeo');
    } finally {
      this._recording = false;
      this._recordCtrl = null;
      if (exportBtn) { exportBtn.disabled = false; exportBtn.innerHTML = `${icon('film', 'hud-ico-sm')}<span>Crear vídeo</span>`; }
    }
  }

  _triggerDownload() {
    if (!this._lastVideo?.url) return;
    const a = document.createElement('a');
    a.href = this._lastVideo.url;
    a.download = this._lastVideo.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    this.onToast(`Descargando ${this._lastVideo.fileName}`);
  }

  async _shareVideo() {
    if (!this._lastVideo?.blob) return;
    try {
      const file = new File([this._lastVideo.blob], this._lastVideo.fileName, { type: this._lastVideo.mimeType });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Alineación Terrassa F7',
          text: `${this.motto} — Once inicial Parte 1`,
          files: [file],
        });
      } else {
        this._triggerDownload();
      }
    } catch { /* cancelled share */ }
  }

  _render() {
    const payload = this._payload();
    const timing = getVideoTiming(payload.starters.length, payload.showBench);
    const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    const statusHtml = payload.ok
      ? `<div class="lv-status is-ok"><span class="ico-inline">${icon('check', 'hud-ico-xs')}<span><strong>Parte 1 lista (7/7)</strong> · Sistema ${escapeHtml(payload.formationId)} · ~${timing.totalSec}s</span></span></div>`
      : `
        <div class="lv-status is-warn">
          <span class="ico-inline">${icon('alert', 'hud-ico-xs')}<span>Faltan <strong>${payload.missingCount}</strong> titular(es) en <strong>Parte 1</strong> (${payload.count}/7).</span></span>
          <div class="lv-status-actions">
            <button type="button" class="chip-btn sm-chip" data-lv-action="goPart1">Ir a Parte 1</button>
            <button type="button" class="chip-btn sm-chip is-active ico-inline" data-lv-action="autoP1">${icon('sparkles', 'hud-ico-2xs')}<span>Autogenerar P1</span></button>
          </div>
        </div>
      `;

    this.container.innerHTML = `
      <div class="cfg-backdrop" data-lv-action="close"></div>
      <section class="lv-sheet" role="document" aria-label="Vídeo de presentación de alineación">
        <header class="cfg-head">
          <div>
            <h2 class="ico-inline" style="margin:0;font-family:var(--font-display);font-size:20px;">${icon('film', 'hud-ico')}<span>Vídeo Inicio de Partido</span></h2>
            <p class="muted-xs">Presentación 9:16 con «llumetes» de estadio · 100 % offline</p>
          </div>
          <button type="button" class="icon-btn-sm" data-lv-action="close" aria-label="Cerrar">${icon('close', 'hud-ico-sm')}</button>
        </header>

        ${statusHtml}

        <div class="lv-layout">
          <div class="lv-preview-wrap">
            <canvas id="lv-canvas" width="720" height="1280" class="lv-canvas"></canvas>
          </div>

          <div class="lv-controls">
            <label class="cfg-field">
              <span>Lema final</span>
              <input id="lv-motto" type="text" maxlength="28" value="${escapeHtml(this.motto)}" placeholder="¡VAMOS TERRASSA!" />
            </label>
            <label class="cfg-switch">
              <input id="lv-bench" type="checkbox" ${this.showBench ? 'checked' : ''} />
              <span>Mostrar banquillo al final</span>
            </label>
            <label class="cfg-switch">
              <input id="lv-sound" type="checkbox" ${this.withSound ? 'checked' : ''} />
              <span>Sonido y efectos («llumetes»)</span>
            </label>

            <div class="lv-btns">
              <button type="button" class="btn-primary full-w" data-lv-action="play" ${payload.ok ? '' : 'disabled'}>${icon('play', 'hud-ico-sm')}<span>Reproducir en vivo</span></button>
              <button type="button" class="btn-secondary full-w" data-lv-action="export" ${payload.ok ? '' : 'disabled'}>${icon('film', 'hud-ico-sm')}<span>Crear vídeo</span></button>
            </div>

            <div id="lv-progress-wrap" class="lv-progress-wrap" hidden>
              <div class="lv-progress-bar"><div id="lv-progress-fill" class="lv-progress-fill"></div></div>
              <span id="lv-progress-txt" class="muted-xs">Preparando…</span>
            </div>

            <div id="lv-done-row" class="lv-done-row" hidden>
              <button type="button" class="btn-primary sm-btn" data-lv-action="download">${icon('download', 'hud-ico-xs')}<span>Descargar</span></button>
              ${canShare ? `<button type="button" class="btn-secondary sm-btn" data-lv-action="share">${icon('share', 'hud-ico-xs')}<span>Compartir</span></button>` : ''}
            </div>
          </div>
        </div>
      </section>
    `;

    this._drawHeroFrame();
  }
}
