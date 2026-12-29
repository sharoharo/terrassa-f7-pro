/**
 * Barra de progreso segmentada de partido (`P1 | P2 | P3 | P4`) — Terrassa F7 Pro.
 * Vive integrada en la franja inferior de la barra superior (entre marcador/reloj y el campo):
 *   - 4 segmentos proporcionales con separación y relleno en tiempo real (`elapsedSec / periodDurationSec`)
 *   - Estados: completada (verde sólido), activa corriendo (degradado + pulso), activa pausada (ámbar),
 *     tiempo cumplido sin auto-pausa (100% + botón rápido `Fin parte`), pendiente (translúcido)
 *   - Marcadores de eventos sobre cada segmento (`goal_team`, `goal_rival`, `blue_card`)
 *   - Lectura ultra-compacta (`P2 · 00:45 / 01:30`), etiqueta `TEST` y modo atenuado `MODO PIZARRA`
 */

import { escapeHtml } from '../utils/ids.js';

function fmtMMSS(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function eventPct(ev, durationSec) {
  const dur = Math.max(10, Number(durationSec) || 900);
  if (typeof ev?.elapsedSec === 'number' && Number.isFinite(ev.elapsedSec)) {
    return Math.max(6, Math.min(94, (ev.elapsedSec / dur) * 100));
  }
  const min = Math.max(1, Number(ev?.minute) || 1);
  const approxSec = (min - 0.5) * 60;
  return Math.max(6, Math.min(94, (approxSec / dur) * 100));
}

function collectSegmentMarkers(part, match, durationSec) {
  const markers = [];
  const goals = Array.isArray(part?.goals) ? part.goals : [];
  const cards = Array.isArray(part?.cardEvents) ? part.cardEvents : [];

  goals.forEach((g) => {
    const isHome = g.team === 'home';
    const pct = eventPct(g, durationSec);
    const label = isHome
      ? `Gol ${match.homeName || 'Local'} · ${g.minute || '?'}'${g.playerName ? ` · ${g.playerName}` : ''}`
      : `Gol ${match.rival?.name || 'Rival'} · ${g.minute || '?'}'`;
    markers.push({
      kind: isHome ? 'goal_team' : 'goal_rival',
      pct,
      label,
      color: isHome ? match.homeColor || '#ef4444' : match.rival?.color || '#38bdf8',
    });
  });

  cards.forEach((c) => {
    if (c.type !== 'blue_card') return;
    const pct = eventPct(c, durationSec);
    const label = `Tarjeta azul · ${c.dorsal ? `#${c.dorsal} ` : ''}${c.playerName || ''} · ${c.minute || '?'}'`;
    markers.push({
      kind: 'blue_card',
      pct,
      label,
      color: '#38bdf8',
    });
  });

  return markers;
}

export function computeMatchProgressState(store) {
  const { state } = store;
  const { match } = state;
  const periodCount = Math.max(
    1,
    Math.min(4, Number(store.getPeriodCount ? store.getPeriodCount() : (match.periodCount ?? match.competitionRules?.periodCount ?? match.competitionRules?.periodsCount ?? 4)) || 4)
  );
  const clock = match.clock || { period: 1, elapsedSec: 0, running: false };
  const activePeriod = Math.max(1, Math.min(periodCount, Number(clock.period) || 1));
  const elapsedSec = Math.max(0, store.getLiveElapsedSec());
  const durationSec = Math.max(10, store.getPeriodDurationSec());
  const running = Boolean(clock.running);
  const isFin = match.status === 'FIN';
  const isPizarra = state.mode === 'tactic';
  const testMode = Boolean(match.testMode);
  const overtime = !isFin && elapsedSec >= durationSec;

  const segments = Array.from({ length: periodCount }, (_, idx) => idx + 1).map((p) => {
    const partId = `part${p}`;
    const part = match.parts?.[partId] || { goals: [], cardEvents: [] };
    let status = 'pending';
    let pct = 0;

    if (isFin || p < activePeriod) {
      status = 'completed';
      pct = 100;
    } else if (p === activePeriod) {
      pct = Math.max(0, Math.min(100, (elapsedSec / durationSec) * 100));
      if (overtime) {
        status = 'overtime';
        pct = 100;
      } else if (running) {
        status = 'running';
      } else {
        status = 'paused';
      }
    }

    return {
      period: p,
      partId,
      status,
      pct,
      markers: collectSegmentMarkers(part, match, durationSec),
    };
  });

  const shownElapsed = Math.min(elapsedSec, durationSec);
  const readout = isPizarra
    ? 'MODO PIZARRA'
    : isFin
      ? 'FINAL'
      : `P${activePeriod} · ${fmtMMSS(overtime ? elapsedSec : shownElapsed)} / ${fmtMMSS(durationSec)}`;

  return {
    isPizarra,
    isFin,
    periodCount,
    activePeriod,
    elapsedSec,
    durationSec,
    running,
    testMode,
    overtime,
    readout,
    segments,
  };
}

const STATUS_LABEL_ES = {
  completed: 'completada',
  running: 'en juego',
  paused: 'pausada',
  overtime: 'tiempo cumplido',
  pending: 'pendiente',
};

export function renderMatchProgressBar(store) {
  const prog = computeMatchProgressState(store);

  const segHtml = prog.segments
    .map((seg) => {
      const stLbl = STATUS_LABEL_ES[seg.status] || seg.status;
      const markersHtml = seg.markers
        .map(
          (m) => `<span class="mp-marker is-${m.kind}" style="left:${m.pct.toFixed(1)}%;--mk:${escapeHtml(m.color)}" title="${escapeHtml(m.label)}"></span>`
        )
        .join('');
      const evCount = seg.markers.length ? ` · ${seg.markers.length} evento(s)` : '';
      return `
        <button
          type="button"
          class="mp-seg is-${seg.status} ${seg.period === prog.activePeriod && !prog.isFin ? 'is-current' : ''}"
          data-action="mode:badge:${seg.period}"
          data-mp-period="${seg.period}"
          role="progressbar"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow="${Math.round(seg.pct)}"
          aria-label="Parte ${seg.period} (${stLbl})${evCount}"
          title="Parte ${seg.period} (${stLbl})${evCount} — pulsar para abrir"
        >
          <span class="mp-seg-lbl">P${seg.period}</span>
          <span class="mp-seg-bar">
            <span class="mp-seg-track">
              <span class="mp-seg-fill" style="width:${seg.pct.toFixed(1)}%"></span>
            </span>
            ${markersHtml}
          </span>
        </button>
      `;
    })
    .join('');

  return `
    <div id="match-progress-bar" class="match-progress-bar ${prog.isPizarra ? 'is-pizarra-mode' : ''} ${prog.overtime ? 'is-overtime' : ''}" data-period-count="${prog.periodCount}" role="group" aria-label="Progreso del partido por partes">
      <div class="mp-segments" style="--mp-cols:${prog.periodCount}">${segHtml}</div>
      <div class="mp-meta">
        ${prog.testMode ? '<span class="mp-test-pill" title="Modo prueba activo">TEST</span>' : ''}
        <span id="mp-readout" class="mp-readout ${prog.isPizarra ? 'is-pizarra' : ''}">${escapeHtml(prog.readout)}</span>
        <button
          type="button"
          id="mp-end-btn"
          class="mp-end-btn"
          data-action="period:end"
          ${prog.overtime && !prog.isFin ? '' : 'hidden'}
          title="${prog.activePeriod >= prog.periodCount ? 'Finalizar partido' : `Cerrar Parte ${prog.activePeriod}`}"
        >${prog.activePeriod >= prog.periodCount ? 'Final' : 'Fin parte'}</button>
      </div>
    </div>
  `;
}

/**
 * Actualización ultraligera en cada tick del cronómetro (sin re-renderizar HUD ni campo).
 */
export function updateMatchProgressOnly(store) {
  const root = document.getElementById('match-progress-bar');
  if (!root) return;
  const prog = computeMatchProgressState(store);

  root.classList.toggle('is-pizarra-mode', prog.isPizarra);
  root.classList.toggle('is-overtime', prog.overtime);
  root.dataset.periodCount = String(prog.periodCount);

  prog.segments.forEach((seg) => {
    const btn = root.querySelector(`[data-mp-period="${seg.period}"]`);
    if (!btn) return;
    btn.classList.remove('is-completed', 'is-running', 'is-paused', 'is-overtime', 'is-pending');
    btn.classList.add(`is-${seg.status}`);
    btn.classList.toggle('is-current', seg.period === prog.activePeriod && !prog.isFin);
    btn.setAttribute('aria-valuenow', String(Math.round(seg.pct)));
    const fill = btn.querySelector('.mp-seg-fill');
    if (fill) fill.style.width = `${seg.pct.toFixed(1)}%`;
  });

  const readoutEl = document.getElementById('mp-readout');
  if (readoutEl) {
    readoutEl.textContent = prog.readout;
    readoutEl.classList.toggle('is-pizarra', prog.isPizarra);
  }

  const endBtn = document.getElementById('mp-end-btn');
  if (endBtn) {
    endBtn.hidden = !(prog.overtime && !prog.isFin);
    endBtn.textContent = prog.activePeriod >= prog.periodCount ? 'Final' : 'Fin parte';
  }
}
