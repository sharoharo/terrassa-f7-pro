/**
 * z-46: Modo Entrenamiento — Rediseño anti-estrés móvil portrait (regla visual 3-5-2).
 * Lógica 100% intacta (trainingEngine, store, voz, asistencia, notas, planificador y export).
 *
 * Jerarquía limpia:
 *   - Cabecera 1 fila: [← Modos] [Sesión 75'] [🔊 único toggle de voz] [⋯ menú secundario]
 *   - 3 pestañas limpias: Ejercicios | Plan | Asistencia
 *   - Vista Ejercicios: buscador simple + 1 fila de chips sin paréntesis + tarjetas en 1 columna
 *     (máx. 3 datos por tarjeta: Nombre, Duración, Cargar; detalles al expandir la ficha)
 *   - Barra inferior fija (2 acciones): [Ir a Partido] [▶ Cargar en campo]
 */

import {
  TRAINING_CATEGORIES,
  TRAINING_DRILLS,
  TRAINING_REST_PRESETS_SEC,
  TRAINING_SERIES_PRESETS,
  TRAINING_SESSION_TEMPLATES,
  TRAINING_WORK_PRESETS_SEC,
  buildWeeklyTrainingHistory,
  computeRivalTrainingRecommendations,
  estimateSessionDurationMin,
  filterTrainingDrills,
  formatShortDateEs,
  formatTrainingClock,
  getDrillAdaptation,
  getDrillDurationMin,
  getTrainingCategoryMeta,
  getTrainingDrillById,
  groupSessionsByPeriod,
  resolveDrillToPlayers,
  searchTrainingDrills,
} from '../engines/trainingEngine.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from '../hud/icons.js';

const CLEAN_CATEGORY_LABELS = {
  SESSION: "Sesión 75'",
  ALL: 'Todos',
  CAL: 'Calent.',
  POS: 'Posesión',
  ATA: 'Ataque',
  TRA: 'Transic.',
  ABP: 'ABP',
  POR: 'Portero',
  DEF: 'Defensa',
  SEG: '2.ª Jugada',
  PRE: 'Presión',
  ABD: 'ABP Def.',
  DEC: 'Decisiones',
  TRS: '5m Agua',
};

function shortName(name = '') {
  const clean = String(name || '').trim();
  if (!clean) return 'Libre';
  const first = clean.split(/\s+/)[0];
  return first.length <= 9 ? first : `${first.slice(0, 8)}.`;
}

function difficultyClass(diff = '') {
  const d = String(diff || '').toLowerCase();
  if (d.includes('fácil') || d.includes('facil')) return 'is-easy';
  if (d.includes('difícil') || d.includes('dificil')) return 'is-hard';
  return 'is-mid';
}

function separatePreviewPoints(items, minDist, bounds) {
  if (!items || items.length < 2) return;
  for (let iter = 0; iter < 14; iter++) {
    let moved = false;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);
        if (dist < 0.1) {
          dx = (j % 2 === 0 ? 1 : -1) * 1;
          dy = (i % 2 === 0 ? 1 : -1) * 0.7;
          dist = Math.hypot(dx, dy);
        }
        if (dist < minDist) {
          const push = (minDist - dist) * 0.52;
          const ux = dx / dist;
          const uy = dy / dist;
          a.x = Math.max(bounds.minX, Math.min(bounds.maxX, a.x - ux * push));
          a.y = Math.max(bounds.minY, Math.min(bounds.maxY, a.y - uy * push));
          b.x = Math.max(bounds.minX, Math.min(bounds.maxX, b.x + ux * push));
          b.y = Math.max(bounds.minY, Math.min(bounds.maxY, b.y + uy * push));
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
}

function renderDrillPreviewSvg(drill, players, homeColor, rivalColor) {
  const W = 400;
  const H = 310;
  const padX = 16;
  const padY = 16;
  const pw = W - padX * 2;
  const ph = H - padY * 2;
  const toXY = (nx, ny) => ({
    x: +(padX + Math.max(0.08, Math.min(0.92, ny)) * pw).toFixed(1),
    y: +(padY + (1 - Math.max(0.07, Math.min(0.93, nx))) * ph).toFixed(1),
  });

  const resolved = resolveDrillToPlayers(drill, players);
  const byId = new Map((players || []).map((p) => [p.id, p]));

  const stripes = Array.from({ length: 8 }, (_, i) =>
    `<rect x="${padX}" y="${(padY + (ph / 8) * i).toFixed(1)}" width="${pw}" height="${(ph / 8).toFixed(1)}" fill="${i % 2 === 0 ? '#1b6d31' : '#175e2a'}"/>`
  ).join('');

  // 1) Compute and separate displayed tokens first so discs never crowd in compact drills (e.g., CAL-01)
  const displayNodes = [
    ...(resolved.homeTokens || []).map((t) => {
      const p = toXY(t.x, t.y);
      const pl = t.playerId ? byId.get(t.playerId) : null;
      return {
        kind: 'home',
        x: p.x,
        y: p.y,
        r: 15.5,
        isGk: t.slot === 'P',
        dorsal: pl ? String(pl.dorsal ?? pl.number) : t.slot,
        label: pl ? shortName(pl.name) : t.slot,
      };
    }),
    ...(resolved.awayTokens || []).map((a) => {
      const p = toXY(a.x, a.y);
      return {
        kind: 'away',
        x: p.x,
        y: p.y,
        r: 14.5,
        number: String(a.number),
      };
    }),
  ];

  separatePreviewPoints(displayNodes, 56, {
    minX: padX + 34,
    maxX: W - padX - 34,
    minY: padY + 42,
    maxY: H - padY - 36,
  });

  const boxesOverlap = (a, b) =>
    a.x < b.x + b.w + 3 && a.x + a.w + 3 > b.x && a.y < b.y + b.h + 3 && a.y + a.h + 3 > b.y;

  const discBoxes = displayNodes.map((n) => ({
    x: n.x - n.r - 2,
    y: n.y - n.r - 2,
    w: (n.r + 2) * 2,
    h: (n.r + 2) * 2,
  }));

  const placedLabelBoxes = [];
  const zonesSvg = (resolved.zones || []).map((z) => {
    const p1 = toXY(z.x1 ?? 0.6, z.y0 ?? 0.2);
    const p2 = toXY(z.x0 ?? 0.4, z.y1 ?? 0.8);
    const x = Math.min(p1.x, p2.x);
    const y = Math.min(p1.y, p2.y);
    const w = Math.max(24, Math.abs(p2.x - p1.x));
    const h = Math.max(24, Math.abs(p2.y - p1.y));
    const col = z.color || '#38bdf8';
    const shapeEl = z.shape === 'ellipse'
      ? `<ellipse cx="${(x + w / 2).toFixed(1)}" cy="${(y + h / 2).toFixed(1)}" rx="${(w / 2).toFixed(1)}" ry="${(h / 2).toFixed(1)}" fill="${col}" fill-opacity="0.16" stroke="${col}" stroke-opacity="0.72" stroke-width="1.6" stroke-dasharray="5 4"/>`
      : `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="7" fill="${col}" fill-opacity="0.16" stroke="${col}" stroke-opacity="0.72" stroke-width="1.6" stroke-dasharray="5 4"/>`;
    let lbl = '';
    if (z.label) {
      const lw = Math.min(pw - 16, Math.max(66, z.label.length * 7.2 + 16));
      const lh = 19;
      const cx = Math.max(padX + 4, Math.min(W - padX - lw - 4, x + w / 2 - lw / 2));
      const zCandidates = [
        { x: padX + 6, y: padY + 4, w: lw, h: lh },
        { x: W - padX - lw - 6, y: padY + 4, w: lw, h: lh },
        { x: cx, y: Math.max(padY + 4, y - 22), w: lw, h: lh },
        { x: cx, y: Math.min(H - padY - lh - 4, y + h + 4), w: lw, h: lh },
        { x: padX + 6, y: H - padY - lh - 4, w: lw, h: lh },
      ];
      const chosen =
        zCandidates.find(
          (c) =>
            !discBoxes.some((d) => boxesOverlap(c, d)) &&
            !placedLabelBoxes.some((b) => boxesOverlap(c, b))
        ) || zCandidates[0];
      placedLabelBoxes.push(chosen);
      lbl = `<rect x="${chosen.x.toFixed(1)}" y="${chosen.y.toFixed(1)}" width="${chosen.w.toFixed(1)}" height="${chosen.h}" rx="5" fill="rgba(10,16,28,0.9)" stroke="${col}" stroke-opacity="0.7" stroke-width="1"/><text x="${(chosen.x + chosen.w / 2).toFixed(1)}" y="${(chosen.y + 14).toFixed(1)}" text-anchor="middle" fill="#f8fafc" font-size="12.5" font-weight="800" font-family="Barlow Condensed, sans-serif">${escapeHtml(z.label)}</text>`;
    }
    return `${shapeEl}${lbl}`;
  }).join('');

  const conesSvg = (resolved.extraItems || []).map((c) => {
    const p = toXY(c.x, c.y);
    return `<polygon points="${p.x},${(p.y - 7).toFixed(1)} ${(p.x + 6.5).toFixed(1)},${(p.y + 5.5).toFixed(1)} ${(p.x - 6.5).toFixed(1)},${(p.y + 5.5).toFixed(1)}" fill="${c.color || '#f97316'}" stroke="#ffffff" stroke-width="1.4"/>`;
  }).join('');

  const vectorsSvg = (resolved.vectors || []).map((v) => {
    const s = toXY(v.start.x, v.start.y);
    const e = toXY(v.end.x, v.end.y);
    const dash = v.dash || v.type === 'dashed' ? 'stroke-dasharray="6 4"' : '';
    const d = v.type === 'curve' && v.control
      ? (() => { const c = toXY(v.control.x, v.control.y); return `M ${s.x} ${s.y} Q ${c.x} ${c.y} ${e.x} ${e.y}`; })()
      : `M ${s.x} ${s.y} L ${e.x} ${e.y}`;
    return `<path d="${d}" fill="none" stroke="${v.color || '#facc15'}" stroke-width="2.2" stroke-linecap="round" ${dash} marker-end="url(#tr-arrow)"/>`;
  }).join('');

  const awaySvg = displayNodes
    .filter((n) => n.kind === 'away')
    .map((a) => `
      <g>
        <circle cx="${a.x.toFixed(1)}" cy="${a.y.toFixed(1)}" r="14.5" fill="${rivalColor}" stroke="#ffffff" stroke-width="1.8"/>
        <text x="${a.x.toFixed(1)}" y="${(a.y + 4.8).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="13.5" font-weight="800" font-family="Barlow Condensed, sans-serif">${escapeHtml(a.number)}</text>
      </g>
    `).join('');

  const homeNodes = displayNodes.filter((n) => n.kind === 'home');
  const homeSvg = homeNodes.map((t, idx) => {
    const lblText = t.label || '';
    const lblW = Math.max(46, lblText.length * 7.6 + 14);
    const lblH = 18;
    const baseLblX = Math.max(padX + 4, Math.min(W - padX - lblW - 4, t.x - lblW / 2));
    const otherDiscs = discBoxes.filter((_, di) => di !== idx);
    const candidates = [
      { x: baseLblX, y: t.y + 18, w: lblW, h: lblH },
      { x: baseLblX, y: t.y - 36, w: lblW, h: lblH },
      { x: Math.min(W - padX - lblW - 4, t.x + 18), y: t.y - lblH / 2, w: lblW, h: lblH },
      { x: Math.max(padX + 4, t.x - 18 - lblW), y: t.y - lblH / 2, w: lblW, h: lblH },
    ].filter((c) => c.y >= padY + 2 && c.y + c.h <= H - padY - 2);

    const chosen =
      candidates.find(
        (c) =>
          !placedLabelBoxes.some((b) => boxesOverlap(c, b)) &&
          !otherDiscs.some((d) => boxesOverlap(c, d))
      ) ||
      candidates.find((c) => !placedLabelBoxes.some((b) => boxesOverlap(c, b))) ||
      candidates[0] || {
        x: baseLblX,
        y: Math.min(H - padY - lblH - 2, t.y + 18),
        w: lblW,
        h: lblH,
      };
    placedLabelBoxes.push(chosen);
    const textY = chosen.y + 13.5;

    return `
      <g>
        <circle cx="${t.x.toFixed(1)}" cy="${t.y.toFixed(1)}" r="15.5" fill="${t.isGk ? '#0f172a' : homeColor}" stroke="${t.isGk ? '#facc15' : '#ffffff'}" stroke-width="2"/>
        <text x="${t.x.toFixed(1)}" y="${(t.y + 5).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="14" font-weight="800" font-family="Barlow Condensed, sans-serif">${escapeHtml(t.dorsal)}</text>
        <rect x="${chosen.x.toFixed(1)}" y="${chosen.y.toFixed(1)}" width="${chosen.w.toFixed(1)}" height="${chosen.h}" rx="5" fill="rgba(10,16,28,0.9)" stroke="rgba(255,255,255,0.24)" stroke-width="0.9"/>
        <text x="${(chosen.x + chosen.w / 2).toFixed(1)}" y="${textY.toFixed(1)}" text-anchor="middle" fill="#f8fafc" font-size="12.5" font-weight="700" font-family="Inter, sans-serif">${escapeHtml(lblText)}</text>
      </g>
    `;
  }).join('');

  const bp = toXY(resolved.ball.x, resolved.ball.y);
  const ballSvg = `
    <g>
      <circle cx="${bp.x}" cy="${bp.y}" r="8" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
      <circle cx="${bp.x}" cy="${bp.y}" r="3" fill="#0f172a"/>
    </g>
  `;

  return `
    <svg class="tr-preview-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Esquema del ejercicio ${escapeHtml(drill.title)}">
      <defs>
        <marker id="tr-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#facc15"/>
        </marker>
      </defs>
      ${stripes}
      <rect x="${padX}" y="${padY}" width="${pw}" height="${ph}" fill="none" stroke="rgba(255,255,255,0.8)" stroke-width="1.8"/>
      <line x1="${padX}" y1="${(padY + ph / 2).toFixed(1)}" x2="${padX + pw}" y2="${(padY + ph / 2).toFixed(1)}" stroke="rgba(255,255,255,0.68)" stroke-width="1.4"/>
      <circle cx="${(padX + pw / 2).toFixed(1)}" cy="${(padY + ph / 2).toFixed(1)}" r="28" fill="none" stroke="rgba(255,255,255,0.68)" stroke-width="1.4"/>
      <rect x="${(padX + pw * 0.24).toFixed(1)}" y="${padY}" width="${(pw * 0.52).toFixed(1)}" height="${(ph * 0.16).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.72)" stroke-width="1.4"/>
      <rect x="${(padX + pw * 0.24).toFixed(1)}" y="${(padY + ph * 0.84).toFixed(1)}" width="${(pw * 0.52).toFixed(1)}" height="${(ph * 0.16).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.72)" stroke-width="1.4"/>
      ${zonesSvg}
      ${conesSvg}
      ${vectorsSvg}
      ${awaySvg}
      ${homeSvg}
      ${ballSvg}
    </svg>
  `;
}

export function buildTrainingViewData(store) {
  const { state } = store;
  const ui = state.ui || {};
  const plannerTab = ui.trainingPlannerTab || 'drills';
  const category = ui.trainingCategory || 'SESSION';
  const searchQuery = String(ui.trainingSearchQuery || '');
  const maxPlayers = String(ui.trainingMaxPlayers || 'all');
  const materialFilter = String(ui.trainingMaterialFilter || 'all');
  const hasSearchOrFilters = Boolean(searchQuery.trim() || maxPlayers !== 'all' || materialFilter !== 'all');
  const sessionIds = Array.isArray(ui.trainingSessionIds) ? ui.trainingSessionIds : [];

  const basePool = hasSearchOrFilters && category === 'SESSION'
    ? [...TRAINING_DRILLS]
    : filterTrainingDrills(category, sessionIds);

  const filtered = searchTrainingDrills(basePool, {
    query: searchQuery,
    maxPlayers,
    material: materialFilter,
  });

  const assistantSuggestions = store.getActiveAutomations ? store.getActiveAutomations() : [];
  const recommendations = computeRivalTrainingRecommendations({
    rival: state.match?.rival,
    assistantSuggestions,
  });

  const list =
    category === 'SESSION' && !hasSearchOrFilters
      ? filtered
      : [...filtered].sort((a, b) => {
          const sa = recommendations.byDrillId[a.id]?.score || 0;
          const sb = recommendations.byDrillId[b.id]?.score || 0;
          return sb - sa;
        });

  const selected = getTrainingDrillById(ui.trainingSelectedId || list[0]?.id || TRAINING_DRILLS[0].id);
  const series = Number(ui.trainingSeries) || selected.series || 3;
  const workSec = Number(ui.trainingWorkSec) || selected.workSec || 180;
  const restSec = ui.trainingRestSec !== undefined && ui.trainingRestSec !== null
    ? Number(ui.trainingRestSec)
    : (selected.restSec ?? 45);
  const inSession = sessionIds.includes(selected.id);
  const sessionMin = estimateSessionDurationMin(sessionIds);
  const sessionDrills = sessionIds.map((id) => TRAINING_DRILLS.find((d) => d.id === id)).filter(Boolean);

  const savedSessions = Array.isArray(ui.trainingSavedSessions) ? ui.trainingSavedSessions : [];
  const historyScope = ui.trainingHistoryScope || 'week';
  const refDate = ui.trainingSessionDate || new Date().toISOString().slice(0, 10);
  const scopedSessions = groupSessionsByPeriod(savedSessions, historyScope, refDate);
  const weeklyHistory = buildWeeklyTrainingHistory(savedSessions, refDate);

  const players = Array.isArray(state.match?.players) ? state.match.players : [];
  const attendance = ui.trainingAttendance || {};
  const presentCount = players.filter((p) => attendance[p.id] !== false).length;
  const allNotes = Array.isArray(ui.trainingPlayerNotes) ? ui.trainingPlayerNotes : [];

  return {
    plannerTab,
    category,
    searchQuery,
    maxPlayers,
    materialFilter,
    hasSearchOrFilters,
    voiceEnabled: ui.trainingVoiceEnabled !== false,
    sessionIds,
    sessionDrills,
    sessionCount: sessionDrills.length,
    sessionMin,
    sessionName: ui.trainingSessionName || '',
    sessionDate: refDate,
    activeSessionId: ui.trainingActiveSessionId || null,
    savedSessions,
    historyScope,
    scopedSessions,
    weeklyHistory,
    recommendations,
    players,
    attendance,
    presentCount,
    allNotes,
    list,
    selected,
    selectedAdaptation: getDrillAdaptation(selected),
    selectedRec: recommendations.byDrillId[selected.id] || null,
    inSession,
    series,
    workSec,
    restSec,
    isActiveOnPitch: Boolean(ui.trainingActive),
    activeDrillId: ui.trainingActive?.drillId || null,
  };
}

function renderDrillDetailDrawer(data, match) {
  const {
    selected,
    selectedAdaptation,
    selectedRec,
    inSession,
    series,
    workSec,
    restSec,
    players,
    allNotes,
  } = data;

  const seriesBtns = TRAINING_SERIES_PRESETS.map((n) =>
    `<button type="button" class="tr-cfg-chip ${series === n ? 'is-active' : ''}" data-action="training:series:${n}">${n}×</button>`
  ).join('');
  const workBtns = TRAINING_WORK_PRESETS_SEC.map((sec) =>
    `<button type="button" class="tr-cfg-chip ${workSec === sec ? 'is-active' : ''}" data-action="training:work:${sec}">${Math.round(sec / 60)}m</button>`
  ).join('');
  const restBtns = TRAINING_REST_PRESETS_SEC.map((sec) =>
    `<button type="button" class="tr-cfg-chip ${restSec === sec ? 'is-active' : ''}" data-action="training:rest:${sec}">${sec}s</button>`
  ).join('');

  const svgPreview = renderDrillPreviewSvg(selected, match.players, match.homeColor || '#d91b24', match.rival?.color || '#0ea5e9');
  const pointsHtml = (selected.coachingPoints || []).map((pt) => `<li>${escapeHtml(pt)}</li>`).join('');
  const approxMin = Math.round((series * workSec + Math.max(0, series - 1) * restSec) / 60);
  const drillNotes = allNotes.filter((n) => n.drillId === selected.id).slice(0, 4);
  const playerOpts = players
    .map((p) => `<option value="${p.id}">#${p.dorsal ?? p.number} ${escapeHtml(p.name)}</option>`)
    .join('');

  return `
    <article class="tr-detail ${selected.isTransition ? 'is-transition' : ''}" data-training-drill="${selected.id}">
      <div class="tr-detail-top">
        <div class="tr-badge-row">
          <span class="tr-badge">${escapeHtml(selected.code)} · ${series}×${formatTrainingClock(workSec)} · ${approxMin} min</span>
          <span class="tr-diff-badge ${difficultyClass(selectedAdaptation.difficulty)}">${escapeHtml(selectedAdaptation.difficulty)}</span>
          ${selectedRec ? `<span class="tr-rec-pill">${escapeHtml(selectedRec.badge)}</span>` : ''}
        </div>
        <h2 class="tr-detail-title">${escapeHtml(selected.title)}</h2>
        ${selectedRec?.reasons?.length ? `<p class="tr-rec-why">${escapeHtml(selectedRec.reasons.join(' · '))}</p>` : ''}
        <div class="tr-detail-actions">
          <button type="button" class="tr-mini-btn ${inSession ? 'is-starred' : ''}" data-action="training:toggleSession:${selected.id}" title="${inSession ? 'Quitar de la sesión actual' : 'Añadir a la sesión actual'}">
            ${icon(inSession ? 'starFill' : 'star', 'hud-ico-xs')}<span>${inSession ? 'En sesión' : 'Añadir a sesión'}</span>
          </button>
          <button type="button" class="tr-mini-btn" data-action="training:speak:${selected.id}" title="Leer explicación del ejercicio en voz alta">
            ${icon('volume', 'hud-ico-xs')}<span>Leer</span>
          </button>
        </div>
      </div>

      <div class="tr-preview-box">${svgPreview}</div>

      <p class="tr-obj"><strong>Objetivo:</strong> ${escapeHtml(selected.objective)}</p>
      <p class="tr-mat"><strong>Material:</strong> ${escapeHtml(selected.material)} · ${escapeHtml(selected.playersNeeded)}</p>
      <ul class="tr-points">${pointsHtml}</ul>

      <div class="tr-variants-box" role="region" aria-label="Variantes de dificultad">
        <div class="tr-var-item is-easy"><strong>Más fácil:</strong> ${escapeHtml(selectedAdaptation.easierVariant)}</div>
        <div class="tr-var-item is-hard"><strong>Más difícil:</strong> ${escapeHtml(selectedAdaptation.harderVariant)}</div>
      </div>

      <div class="tr-timer-cfg" role="group" aria-label="Configurar series">
        <div class="tr-cfg-row"><span>Series</span><div class="tr-cfg-chips">${seriesBtns}</div></div>
        <div class="tr-cfg-row"><span>Trabajo</span><div class="tr-cfg-chips">${workBtns}</div></div>
        <div class="tr-cfg-row"><span>Descanso</span><div class="tr-cfg-chips">${restBtns}</div></div>
      </div>

      <form class="tr-quick-note-form" data-training-note-form data-drill-id="${selected.id}">
        <span class="tr-qn-lbl">Nota rápida (${escapeHtml(selected.code)}):</span>
        <div class="tr-qn-row">
          <select name="playerId" aria-label="Jugador">${playerOpts}</select>
          <input type="text" name="text" maxlength="220" placeholder="Apuntar nota de jugador..." />
          <button type="submit" class="tr-mini-btn is-save">${icon('check', 'hud-ico-xs')}<span>Guardar</span></button>
        </div>
        ${
          drillNotes.length
            ? `<ul class="tr-qn-list">${drillNotes
                .map((n) => `<li><strong>${escapeHtml(n.playerName || 'Jugador')}</strong>: ${escapeHtml(n.text)}</li>`)
                .join('')}</ul>`
            : ''
        }
      </form>
    </article>
  `;
}

function renderDrillsTab(data, match) {
  const {
    selected,
    list,
    category,
    searchQuery,
    maxPlayers,
    materialFilter,
    hasSearchOrFilters,
    recommendations,
    weeklyHistory,
  } = data;

  // 1 fila horizontal limpia de chips (sin números entre paréntesis; ~4-5 visibles en 360–430px)
  const catTabs = [
    { id: 'SESSION', color: '#facc15' },
    ...TRAINING_CATEGORIES,
  ].map((c) => {
    const cleanLabel = CLEAN_CATEGORY_LABELS[c.id] || c.label.replace(/\s*\(\d+\)/g, '');
    return `
      <button type="button" class="tr-cat-pill ${category === c.id ? 'is-active' : ''} ${c.id === 'TRS' ? 'is-trs-tab' : ''}" style="--cat-color:${escapeHtml(c.color || '#38bdf8')}" data-action="training:cat:${c.id}">
        <span class="tr-cat-dot" aria-hidden="true"></span><span>${escapeHtml(cleanLabel)}</span>
      </button>
    `;
  }).join('');

  const hasAdvFilters = maxPlayers !== 'all' || materialFilter !== 'all';

  // 1 buscador simple + filtros avanzados opcionales colapsados (sin saturar)
  const searchBarHtml = `
    <div class="tr-search-clean" role="search" aria-label="Buscar ejercicios">
      <div class="tr-search-input-wrap">
        <input
          type="search"
          class="tr-search-input"
          data-training-search
          value="${escapeHtml(searchQuery)}"
          placeholder="Buscar..."
          aria-label="Buscar ejercicio"
        />
        ${hasSearchOrFilters ? `<button type="button" class="tr-search-clear" data-action="training:clearFilters" aria-label="Limpiar búsqueda">×</button>` : ''}
      </div>
      <details class="tr-adv-filters" ${hasAdvFilters ? 'open' : ''}>
        <summary class="tr-adv-summary">${hasAdvFilters ? 'Filtros activos' : 'Más filtros'}</summary>
        <div class="tr-filter-row">
          <label class="tr-filter-sel">
            <span>Jugadores</span>
            <select data-training-max-players aria-label="Filtrar por número de jugadores">
              <option value="all" ${maxPlayers === 'all' ? 'selected' : ''}>Todos</option>
              <option value="6" ${maxPlayers === '6' ? 'selected' : ''}>Hasta 6</option>
              <option value="7" ${maxPlayers === '7' ? 'selected' : ''}>Hasta 7</option>
              <option value="8" ${maxPlayers === '8' ? 'selected' : ''}>Hasta 8</option>
              <option value="10" ${maxPlayers === '10' ? 'selected' : ''}>Hasta 10</option>
            </select>
          </label>
          <label class="tr-filter-sel">
            <span>Material</span>
            <select data-training-material aria-label="Filtrar por material necesario">
              <option value="all" ${materialFilter === 'all' ? 'selected' : ''}>Todo</option>
              <option value="conos" ${materialFilter === 'conos' ? 'selected' : ''}>Conos</option>
              <option value="petos" ${materialFilter === 'petos' ? 'selected' : ''}>Petos</option>
              <option value="porteria" ${materialFilter === 'porteria' ? 'selected' : ''}>Portería F7</option>
              <option value="sin_porteria" ${materialFilter === 'sin_porteria' ? 'selected' : ''}>Sin portería</option>
            </select>
          </label>
        </div>
      </details>
    </div>
  `;

  // Tarjetas en 1 sola columna: regla 3-5-2 (máx. 3 datos por tarjeta: Nombre, Duración, Cargar)
  const selectedInList = list.some((d) => d.id === selected.id);
  const listHtml = list.length
    ? list.map((d) => {
        const isSel = d.id === selected.id;
        const durMin = getDrillDurationMin(d);
        const rec = recommendations.byDrillId[d.id];
        const doneThisWeek = weeklyHistory.recentDrillIds.has(d.id);
        const catColor = getTrainingCategoryMeta(d.category)?.color || '#38bdf8';

        return `
          <div class="tr-row-wrap ${isSel ? 'is-expanded' : ''}">
            <div class="tr-row-card ${isSel ? 'is-selected' : ''} ${d.isTransition ? 'is-transition' : ''}" style="--cat-color:${escapeHtml(catColor)}">
              <button type="button" class="tr-row-main" data-action="training:select:${d.id}" aria-expanded="${isSel}">
                <strong class="tr-row-title">${escapeHtml(d.title)}</strong>
                <div class="tr-row-sub">
                  <span class="tr-row-dur">${durMin} min</span>
                  ${rec ? `<span class="tr-rec-chip-sm">${escapeHtml(rec.badge)}</span>` : ''}
                  ${!rec && doneThisWeek ? `<span class="tr-done-dot">Esta semana</span>` : ''}
                </div>
              </button>
              <button type="button" class="tr-row-load" data-action="training:start:${d.id}" aria-label="Cargar ${escapeHtml(d.title)} en campo">
                Cargar
              </button>
            </div>
            ${isSel ? renderDrillDetailDrawer(data, match) : ''}
          </div>
        `;
      }).join('')
    : '<p class="tr-empty-msg">Sin ejercicios para esa búsqueda. Toca «×» para ver todos.</p>';

  return `
    ${searchBarHtml}
    <nav class="tr-cats" aria-label="Categorías">${catTabs}</nav>
    <div class="tr-body">
      <div class="tr-drill-list" role="list" aria-label="Lista de ejercicios">
        ${listHtml}
      </div>
      ${!selectedInList && list.length > 0 ? renderDrillDetailDrawer(data, match) : ''}
    </div>
  `;
}

function renderPlannerTab(data) {
  const {
    sessionName,
    sessionDate,
    sessionMin,
    activeSessionId,
    historyScope,
    scopedSessions,
    weeklyHistory,
    players,
  } = data;

  const templatesHtml = `
    <div class="tr-tpl-grid" role="group" aria-label="Plantillas de 75 minutos">
      ${TRAINING_SESSION_TEMPLATES.map((tpl) => `
        <button type="button" class="tr-tpl-chip" data-action="training:applyTemplate:${tpl.id}" title="${escapeHtml(tpl.desc)}">
          ${escapeHtml(tpl.label)}
        </button>
      `).join('')}
      <button type="button" class="tr-tpl-chip is-gen" data-action="training:generate75" title="Generar sesión equilibrada de 75 min">
        ${icon('sparkles', 'hud-ico-2xs')}<span>Generar 75m</span>
      </button>
    </div>
  `;

  const sessionsHtml = scopedSessions.length
    ? scopedSessions
        .map((s) => {
          const isCur = s.id === activeSessionId;
          const dur = estimateSessionDurationMin(s.drillIds || []);
          const attMap = s.attendance || {};
          const attCount = players.filter((p) => attMap[p.id] !== false).length;
          return `
            <article class="tr-sess-card ${isCur ? 'is-current' : ''} ${s.completed ? 'is-completed' : ''}" data-saved-session-id="${s.id}">
              <div class="tr-sess-top">
                <span class="tr-sess-date">${escapeHtml(formatShortDateEs(s.date))} · ${dur} min · ${attCount}/${players.length}</span>
                <h4>${escapeHtml(s.name)}</h4>
              </div>
              <div class="tr-sess-btns">
                <button type="button" class="tr-mini-btn is-save" data-action="training:loadSession:${s.id}"><span>Cargar</span></button>
                <button type="button" class="tr-mini-btn" data-action="training:dupSession:${s.id}"><span>Duplicar</span></button>
                <button type="button" class="tr-mini-btn ${s.completed ? 'is-starred' : ''}" data-action="training:completeSession:${s.id}"><span>${s.completed ? '✓ Hecha' : 'Hecha'}</span></button>
                <button type="button" class="tr-mini-btn is-danger" data-action="training:delSession:${s.id}"><span>Borrar</span></button>
              </div>
            </article>
          `;
        })
        .join('')
    : `<p class="muted-xs" style="padding:8px 2px;">Sin sesiones guardadas en este periodo.</p>`;

  const historyHtml = weeklyHistory.weeks.length
    ? weeklyHistory.weeks
        .slice(0, 6)
        .map((wk) => {
          const codes = wk.drillIds
            .map((did) => TRAINING_DRILLS.find((d) => d.id === did))
            .filter(Boolean)
            .map((d) => `<span class="tr-hist-chip">${escapeHtml(d.code)}</span>`)
            .join('');
          return `
            <div class="tr-hist-week">
              <div class="tr-hist-head">
                <strong>Semana ${escapeHtml(wk.weekKey)}${wk.isCurrentWeek ? ' · Actual' : ''}</strong>
                <span>${wk.sessions.length} ses.</span>
              </div>
              <div class="tr-hist-chips">${codes || '<span class="muted-xs">—</span>'}</div>
            </div>
          `;
        })
        .join('')
    : '<p class="muted-xs">Al guardar sesiones verás aquí lo entrenado cada semana.</p>';

  return `
    <div class="tr-body tr-planner-body">
      <section class="tr-panel-card">
        <h3>Plantillas 75 min</h3>
        ${templatesHtml}
      </section>

      <section class="tr-panel-card">
        <h3>Guardar sesión (${sessionMin} min)</h3>
        <div class="tr-meta-grid">
          <label class="tr-field">
            <span>Nombre</span>
            <input type="text" data-training-session-name value="${escapeHtml(sessionName)}" maxlength="80" placeholder="Ej.: Jueves 7 ene - Plan Mirasol" />
          </label>
          <label class="tr-field">
            <span>Fecha</span>
            <input type="date" data-training-session-date value="${escapeHtml(sessionDate)}" />
          </label>
        </div>
        <div class="tr-big-actions">
          <button type="button" class="tr-big-btn is-primary" data-action="training:saveSession">${icon('check', 'hud-ico-xs')}<span>${activeSessionId ? 'Actualizar' : 'Guardar sesión'}</span></button>
          ${activeSessionId ? `<button type="button" class="tr-big-btn" data-action="training:saveSessionNew">${icon('plus', 'hud-ico-xs')}<span>Nueva copia</span></button>` : ''}
        </div>
      </section>

      <section class="tr-panel-card">
        <h3>Exportar e imprimir</h3>
        <div class="tr-big-actions">
          <button type="button" class="tr-big-btn is-primary" data-action="training:exportPng">${icon('download', 'hud-ico-xs')}<span>PNG</span></button>
          <button type="button" class="tr-big-btn" data-action="training:exportText">${icon('copy', 'hud-ico-xs')}<span>Compartir texto</span></button>
          <button type="button" class="tr-big-btn" data-action="training:printSession">${icon('present', 'hud-ico-xs')}<span>Imprimir</span></button>
        </div>
      </section>

      <section class="tr-panel-card">
        <div class="tr-panel-head">
          <h3>Sesiones guardadas</h3>
          <div class="tr-scope-pills" role="group" aria-label="Periodo">
            <button type="button" class="tr-cfg-chip ${historyScope === 'week' ? 'is-active' : ''}" data-action="training:scope:week">Semana</button>
            <button type="button" class="tr-cfg-chip ${historyScope === 'month' ? 'is-active' : ''}" data-action="training:scope:month">Mes</button>
            <button type="button" class="tr-cfg-chip ${historyScope === 'all' ? 'is-active' : ''}" data-action="training:scope:all">Todas</button>
          </div>
        </div>
        <div class="tr-sess-list">${sessionsHtml}</div>
      </section>

      <section class="tr-panel-card">
        <h3>Historial semanal</h3>
        <div class="tr-hist-list">${historyHtml}</div>
      </section>
    </div>
  `;
}

function renderAttendanceTab(data) {
  const { players, attendance, presentCount, allNotes, selected } = data;

  const attButtons = players
    .map((p) => {
      const isPresent = attendance[p.id] !== false;
      return `
        <button
          type="button"
          class="tr-att-btn ${isPresent ? 'is-present' : 'is-absent'}"
          data-action="training:toggleAttend:${p.id}"
          aria-pressed="${isPresent}"
        >
          <span class="tr-att-dorsal">#${p.dorsal ?? p.number}</span>
          <strong class="tr-att-name">${escapeHtml(p.name)}</strong>
          <span class="tr-att-state">${isPresent ? 'Presente' : 'Ausente'}</span>
        </button>
      `;
    })
    .join('');

  const playerOpts = players
    .map((p) => `<option value="${p.id}">#${p.dorsal ?? p.number} ${escapeHtml(p.name)}</option>`)
    .join('');

  const drillOpts = [
    `<option value="">Nota general</option>`,
    ...TRAINING_DRILLS.map(
      (d) => `<option value="${d.id}" ${d.id === selected.id ? 'selected' : ''}>${escapeHtml(d.code)} — ${escapeHtml(d.title)}</option>`
    ),
  ].join('');

  const notesHtml = allNotes.length
    ? allNotes
        .slice(0, 20)
        .map((n) => `
          <li class="tr-note-row">
            <div class="tr-note-main">
              <span class="tr-note-who"><strong>${escapeHtml(n.playerName || 'Jugador')}</strong>${n.drillCode ? ` · <span class="tr-note-code">${escapeHtml(n.drillCode)}</span>` : ''} · ${escapeHtml(n.date || '')}</span>
              <span class="tr-note-txt">${escapeHtml(n.text)}</span>
            </div>
            <button type="button" class="tr-mini-btn is-danger" data-action="training:deleteNote:${n.id}" title="Borrar nota">×</button>
          </li>
        `)
        .join('')
    : '<p class="muted-xs">Sin notas aún. Las notas aparecen también en la ficha de cada jugador.</p>';

  const selectedDrillFull = selected
    ? `${selected.code} — ${selected.title}`
    : 'Nota general';

  return `
    <div class="tr-body tr-planner-body">
      <section class="tr-panel-card">
        <div class="tr-panel-head">
          <h3>Asistencia (${presentCount}/${players.length})</h3>
          <div class="tr-scope-pills">
            <button type="button" class="tr-cfg-chip" data-action="training:attendAll:1">Todos</button>
            <button type="button" class="tr-cfg-chip" data-action="training:attendAll:0">Ninguno</button>
          </div>
        </div>
        <div class="tr-att-grid">${attButtons}</div>
      </section>

      <section class="tr-panel-card">
        <h3>Nota por jugador</h3>
        <form class="tr-note-form" data-training-note-form>
          <div class="tr-meta-stack">
            <label class="tr-field">
              <span>Jugador</span>
              <select name="playerId" aria-label="Seleccionar jugador">${playerOpts}</select>
            </label>
            <label class="tr-field tr-field-drill">
              <span>Ejercicio</span>
              <select name="drillId" data-training-note-drill aria-label="Seleccionar ejercicio">${drillOpts}</select>
              <span class="tr-sel-drill-full" data-training-note-drill-preview>${escapeHtml(selectedDrillFull)}</span>
            </label>
          </div>
          <div class="tr-qn-row" style="margin-top:8px;">
            <input type="text" name="text" maxlength="220" placeholder="Ej.: Akon muy bien por alto" required />
            <button type="submit" class="tr-big-btn is-primary">${icon('check', 'hud-ico-xs')}<span>Guardar</span></button>
          </div>
        </form>
        <ul class="tr-notes-list">${notesHtml}</ul>
      </section>
    </div>
  `;
}

export function renderTrainingModal(container, store) {
  if (!container) return;
  if (!store.state.ui.trainingOpen) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  const data = buildTrainingViewData(store);
  const {
    plannerTab,
    selected,
    sessionMin,
    voiceEnabled,
  } = data;
  const { match } = store.state;
  const shortTitle = `Sesión ${sessionMin || 75}'`;

  const tabBody =
    plannerTab === 'planner'
      ? renderPlannerTab(data)
      : plannerTab === 'attendance'
        ? renderAttendanceTab(data)
        : renderDrillsTab(data, match);

  container.hidden = false;
  container.innerHTML = `
    <div class="tr-backdrop" data-action="training:close"></div>
    <section class="tr-sheet is-clean" role="dialog" aria-modal="true" aria-label="Modo Entrenamiento">
      <header class="tr-head is-single-row">
        <button type="button" class="tr-back-btn" data-action="nav:trainingMenu" aria-label="Volver a Entrenos">
          <span>← Entrenos</span>
        </button>

        <h1 class="tr-head-title">${escapeHtml(shortTitle)}</h1>

        <div class="tr-head-actions">
          <label class="tr-voice-icon-toggle ${voiceEnabled ? 'is-on' : 'is-off'}" title="${voiceEnabled ? 'Indicaciones por voz activadas' : 'Indicaciones por voz silenciadas'}">
            <input type="checkbox" class="tr-sr-input" data-training-voice-toggle ${voiceEnabled ? 'checked' : ''} aria-label="Indicaciones por voz" />
            ${icon(voiceEnabled ? 'volume' : 'volumeMute', 'hud-ico-sm')}
          </label>

          <details class="tr-more-menu">
            <summary class="tr-icon-btn" aria-label="Más opciones" title="Más opciones">⋯</summary>
            <div class="tr-more-popover" role="menu">
              <button type="button" class="tr-more-item" role="menuitem" data-action="training:saveSession">${icon('check', 'hud-ico-xs')}<span>Guardar plantilla</span></button>
              <button type="button" class="tr-more-item" role="menuitem" data-action="training:exportPng">${icon('download', 'hud-ico-xs')}<span>Exportar PNG</span></button>
              <button type="button" class="tr-more-item" role="menuitem" data-action="training:exportText">${icon('copy', 'hud-ico-xs')}<span>Compartir texto</span></button>
              <button type="button" class="tr-more-item" role="menuitem" data-action="training:printSession">${icon('present', 'hud-ico-xs')}<span>Imprimir ficha</span></button>
              <div class="tr-more-note">Sin tocar actas de partido</div>
            </div>
          </details>
        </div>
      </header>

      <nav class="tr-main-tabs is-clean" role="tablist" aria-label="Secciones de entrenamiento">
        <button type="button" role="tab" aria-selected="${plannerTab === 'drills'}" class="tr-main-tab ${plannerTab === 'drills' ? 'is-active' : ''}" data-action="training:tab:drills">Ejercicios</button>
        <button type="button" role="tab" aria-selected="${plannerTab === 'planner'}" class="tr-main-tab ${plannerTab === 'planner' ? 'is-active' : ''}" data-action="training:tab:planner">Plan</button>
        <button type="button" role="tab" aria-selected="${plannerTab === 'attendance'}" class="tr-main-tab ${plannerTab === 'attendance' ? 'is-active' : ''}" data-action="training:tab:attendance">Asistencia</button>
      </nav>

      ${tabBody}

      <footer class="tr-foot is-two-actions">
        ${
          data.isActiveOnPitch
            ? `<button type="button" class="tr-foot-btn" data-action="training:close"><span>Volver al ejecutor</span></button>`
            : `<button type="button" class="tr-foot-btn" data-action="nav:trainingMenu"><span>Volver a Entrenos</span></button>`
        }
        <button type="button" class="tr-foot-btn is-go" data-action="training:start:${selected.id}">
          ${icon('play', 'hud-ico-xs')}<span>Cargar en campo</span>
        </button>
      </footer>
    </section>
  `;
}
