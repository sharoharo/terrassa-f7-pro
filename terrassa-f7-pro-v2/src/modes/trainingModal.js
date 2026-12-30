/**
 * z-46: Modo Entrenamiento v3.1 (46 ejercicios · Planificador semanal/mes · Buscador · Export PNG/Texto/Imprimir ·
 * Asistencia y notas por jugador · Recomendador por rival · Dificultad y variantes · Voz persistente)
 * Terrassa F7 Pro v3.1 — 100dvh safe, 100% offline, optimizado para tablet Android de 14".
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

function renderDrillPreviewSvg(drill, players, homeColor, rivalColor) {
  const W = 320;
  const H = 250;
  const padX = 12;
  const padY = 10;
  const pw = W - padX * 2;
  const ph = H - padY * 2;
  const toXY = (nx, ny) => ({
    x: +(padX + Math.max(0.05, Math.min(0.95, ny)) * pw).toFixed(1),
    y: +(padY + (1 - Math.max(0.03, Math.min(0.97, nx))) * ph).toFixed(1),
  });

  const resolved = resolveDrillToPlayers(drill, players);
  const byId = new Map((players || []).map((p) => [p.id, p]));

  const stripes = Array.from({ length: 8 }, (_, i) =>
    `<rect x="${padX}" y="${(padY + (ph / 8) * i).toFixed(1)}" width="${pw}" height="${(ph / 8).toFixed(1)}" fill="${i % 2 === 0 ? '#1b6d31' : '#175e2a'}"/>`
  ).join('');

  const zonesSvg = (resolved.zones || []).map((z) => {
    const p1 = toXY(z.x1 ?? 0.6, z.y0 ?? 0.2);
    const p2 = toXY(z.x0 ?? 0.4, z.y1 ?? 0.8);
    const x = Math.min(p1.x, p2.x);
    const y = Math.min(p1.y, p2.y);
    const w = Math.max(12, Math.abs(p2.x - p1.x));
    const h = Math.max(12, Math.abs(p2.y - p1.y));
    const col = z.color || '#38bdf8';
    const shapeEl = z.shape === 'ellipse'
      ? `<ellipse cx="${(x + w / 2).toFixed(1)}" cy="${(y + h / 2).toFixed(1)}" rx="${(w / 2).toFixed(1)}" ry="${(h / 2).toFixed(1)}" fill="${col}" fill-opacity="0.16" stroke="${col}" stroke-opacity="0.72" stroke-width="1.4" stroke-dasharray="4 3"/>`
      : `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${col}" fill-opacity="0.16" stroke="${col}" stroke-opacity="0.72" stroke-width="1.4" stroke-dasharray="4 3"/>`;
    const lbl = z.label
      ? `<text x="${(x + w / 2).toFixed(1)}" y="${(y + 12).toFixed(1)}" text-anchor="middle" fill="#f8fafc" fill-opacity="0.88" font-size="8.5" font-weight="800" font-family="Barlow Condensed, sans-serif">${escapeHtml(z.label)}</text>`
      : '';
    return `${shapeEl}${lbl}`;
  }).join('');

  const conesSvg = (resolved.extraItems || []).map((c) => {
    const p = toXY(c.x, c.y);
    return `<polygon points="${p.x},${(p.y - 6.5).toFixed(1)} ${(p.x + 6).toFixed(1)},${(p.y + 5.5).toFixed(1)} ${(p.x - 6).toFixed(1)},${(p.y + 5.5).toFixed(1)}" fill="${c.color || '#f97316'}" stroke="#ffffff" stroke-width="1.2"/>`;
  }).join('');

  const vectorsSvg = (resolved.vectors || []).map((v) => {
    const s = toXY(v.start.x, v.start.y);
    const e = toXY(v.end.x, v.end.y);
    const dash = v.dash || v.type === 'dashed' ? 'stroke-dasharray="5 3.5"' : '';
    const d = v.type === 'curve' && v.control
      ? (() => { const c = toXY(v.control.x, v.control.y); return `M ${s.x} ${s.y} Q ${c.x} ${c.y} ${e.x} ${e.y}`; })()
      : `M ${s.x} ${s.y} L ${e.x} ${e.y}`;
    return `<path d="${d}" fill="none" stroke="${v.color || '#facc15'}" stroke-width="2.2" stroke-linecap="round" ${dash} marker-end="url(#tr-arrow)"/>`;
  }).join('');

  const awaySvg = (resolved.awayTokens || []).map((a) => {
    const p = toXY(a.x, a.y);
    return `
      <g>
        <circle cx="${p.x}" cy="${p.y}" r="10" fill="${rivalColor}" stroke="#ffffff" stroke-width="1.5"/>
        <text x="${p.x}" y="${(p.y + 3.4).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="800" font-family="Barlow Condensed, sans-serif">${escapeHtml(String(a.number))}</text>
      </g>
    `;
  }).join('');

  const homeSvg = (resolved.homeTokens || []).map((t) => {
    const p = toXY(t.x, t.y);
    const pl = t.playerId ? byId.get(t.playerId) : null;
    const isGk = t.slot === 'P';
    const label = pl ? shortName(pl.name) : t.slot;
    return `
      <g>
        <circle cx="${p.x}" cy="${p.y}" r="11.5" fill="${isGk ? '#0f172a' : homeColor}" stroke="${isGk ? '#facc15' : '#ffffff'}" stroke-width="1.8"/>
        <text x="${p.x}" y="${(p.y + 3.8).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="800" font-family="Barlow Condensed, sans-serif">${escapeHtml(pl ? String(pl.dorsal ?? pl.number) : t.slot)}</text>
        <text x="${p.x}" y="${(p.y + 19.5).toFixed(1)}" text-anchor="middle" fill="#f8fafc" font-size="8" font-weight="700" font-family="Inter, sans-serif" paint-order="stroke" stroke="#0f172a" stroke-width="2.4">${escapeHtml(label)}</text>
      </g>
    `;
  }).join('');

  const bp = toXY(resolved.ball.x, resolved.ball.y);
  const ballSvg = `
    <g>
      <circle cx="${bp.x}" cy="${bp.y}" r="6.8" fill="#ffffff" stroke="#0f172a" stroke-width="1.7"/>
      <circle cx="${bp.x}" cy="${bp.y}" r="2.5" fill="#0f172a"/>
    </g>
  `;

  return `
    <svg class="tr-preview-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Esquema del ejercicio ${escapeHtml(drill.title)}">
      <defs>
        <marker id="tr-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.2" markerHeight="5.2" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#facc15"/>
        </marker>
      </defs>
      ${stripes}
      <rect x="${padX}" y="${padY}" width="${pw}" height="${ph}" fill="none" stroke="rgba(255,255,255,0.8)" stroke-width="1.6"/>
      <line x1="${padX}" y1="${(padY + ph / 2).toFixed(1)}" x2="${padX + pw}" y2="${(padY + ph / 2).toFixed(1)}" stroke="rgba(255,255,255,0.68)" stroke-width="1.3"/>
      <circle cx="${(padX + pw / 2).toFixed(1)}" cy="${(padY + ph / 2).toFixed(1)}" r="22" fill="none" stroke="rgba(255,255,255,0.68)" stroke-width="1.3"/>
      <rect x="${(padX + pw * 0.24).toFixed(1)}" y="${padY}" width="${(pw * 0.52).toFixed(1)}" height="${(ph * 0.16).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.72)" stroke-width="1.3"/>
      <rect x="${(padX + pw * 0.24).toFixed(1)}" y="${(padY + ph * 0.84).toFixed(1)}" width="${(pw * 0.52).toFixed(1)}" height="${(ph * 0.16).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.72)" stroke-width="1.3"/>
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

  // Si hay búsqueda o filtros activos estando en SESSION, buscamos en los 46 ejercicios para encontrar al instante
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

  // En listas que no son el orden fijo de la sesión actual, priorizamos arriba los ejercicios recomendados vs rival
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

function renderDrillsTab(data, match) {
  const {
    selected,
    selectedAdaptation,
    selectedRec,
    list,
    category,
    searchQuery,
    maxPlayers,
    materialFilter,
    hasSearchOrFilters,
    sessionCount,
    inSession,
    series,
    workSec,
    restSec,
    voiceEnabled,
    recommendations,
    weeklyHistory,
    players,
    allNotes,
  } = data;

  const catTabs = [
    { id: 'SESSION', label: `Sesión 75m (${sessionCount})`, color: '#facc15' },
    ...TRAINING_CATEGORIES,
  ].map((c) => `
    <button type="button" class="tr-cat-pill ${category === c.id ? 'is-active' : ''} ${c.id === 'TRS' ? 'is-trs-tab' : ''}" style="--cat-color:${escapeHtml(c.color || '#38bdf8')}" data-action="training:cat:${c.id}">
      <span class="tr-cat-dot" aria-hidden="true"></span><span>${escapeHtml(c.label)}</span>
    </button>
  `).join('');

  const templatesHtml = `
    <div class="tr-tpl-bar" role="group" aria-label="Plantillas completas de sesión de 75 minutos">
      ${TRAINING_SESSION_TEMPLATES.map((tpl) => `
        <button type="button" class="tr-tpl-chip" data-action="training:applyTemplate:${tpl.id}" title="${escapeHtml(tpl.desc)}">
          ${escapeHtml(tpl.label)}
        </button>
      `).join('')}
      <button type="button" class="tr-tpl-chip is-gen" data-action="training:generate75" title="Generar automáticamente una sesión equilibrada de 75 min con 3 transiciones de 5 min">
        ${icon('sparkles', 'hud-ico-2xs')}<span>Generar 75m</span>
      </button>
    </div>
  `;

  const searchBarHtml = `
    <div class="tr-search-bar" role="search" aria-label="Buscar ejercicios">
      <div class="tr-search-input-wrap">
        <input
          type="search"
          class="tr-search-input"
          data-training-search
          value="${escapeHtml(searchQuery)}"
          placeholder="Buscar ejercicio: «tiro bajo», «segundas jugadas», «conos», «Akon»..."
          aria-label="Buscar ejercicio por título, objetivo o material"
        />
        ${hasSearchOrFilters ? `<button type="button" class="tr-search-clear" data-action="training:clearFilters" title="Limpiar filtros">Limpiar</button>` : ''}
      </div>
      <div class="tr-filter-row">
        <label class="tr-filter-sel">
          <span>Jugadores:</span>
          <select data-training-max-players aria-label="Filtrar por número de jugadores">
            <option value="all" ${maxPlayers === 'all' ? 'selected' : ''}>Todos (6–10)</option>
            <option value="6" ${maxPlayers === '6' ? 'selected' : ''}>Con 6 jug.</option>
            <option value="7" ${maxPlayers === '7' ? 'selected' : ''}>Con 7 jug.</option>
            <option value="8" ${maxPlayers === '8' ? 'selected' : ''}>Con 8 jug.</option>
            <option value="10" ${maxPlayers === '10' ? 'selected' : ''}>Con 10 jug.</option>
          </select>
        </label>
        <label class="tr-filter-sel">
          <span>Material:</span>
          <select data-training-material aria-label="Filtrar por material necesario">
            <option value="all" ${materialFilter === 'all' ? 'selected' : ''}>Todo material</option>
            <option value="conos" ${materialFilter === 'conos' ? 'selected' : ''}>Conos</option>
            <option value="petos" ${materialFilter === 'petos' ? 'selected' : ''}>Petos</option>
            <option value="porteria" ${materialFilter === 'porteria' ? 'selected' : ''}>Portería F7</option>
            <option value="sin_porteria" ${materialFilter === 'sin_porteria' ? 'selected' : ''}>Sin portería</option>
          </select>
        </label>
        <span class="tr-filter-count">${list.length} resultado${list.length === 1 ? '' : 's'}</span>
      </div>
    </div>
  `;

  const recBannerHtml = recommendations.hasRecommendations
    ? `
      <div class="tr-rec-banner" role="status">
        ${icon('target', 'hud-ico-xs')}
        <span><strong>${escapeHtml(recommendations.badge)}:</strong> priorizados ${recommendations.orderedIds.length} ejercicios según los datos guardados del rival.</span>
      </div>
    `
    : '';

  let mainCounter = 0;
  const listHtml = list.length
    ? list.map((d) => {
        const isSel = d.id === selected.id;
        const isPlanned = data.sessionIds.includes(d.id);
        const durMin = getDrillDurationMin(d);
        const catColor = getTrainingCategoryMeta(d.category)?.color || '#93c5fd';
        const adapt = getDrillAdaptation(d);
        const rec = recommendations.byDrillId[d.id];
        const doneThisWeek = weeklyHistory.recentDrillIds.has(d.id);
        if (!d.isTransition) mainCounter += 1;
        const slotTag = category === 'SESSION' && !hasSearchOrFilters
          ? (d.isTransition ? '5m AGUA + F/H/V' : `BLOQUE ${mainCounter} · ${d.code}`)
          : d.code;
        return `
          <button type="button" class="tr-drill-card ${isSel ? 'is-selected' : ''} ${d.isTransition ? 'is-transition' : ''} ${rec ? 'is-recommended' : ''}" data-action="training:select:${d.id}">
            <div class="tr-drill-top">
              <span class="tr-code" style="color:${escapeHtml(catColor)}">${escapeHtml(slotTag)}</span>
              <span class="tr-diff-mini ${difficultyClass(adapt.difficulty)}">${escapeHtml(adapt.difficulty)}</span>
              ${isPlanned ? '<span class="tr-star" title="En tu sesión de hoy">★</span>' : ''}
            </div>
            ${rec ? `<span class="tr-rec-tag">${escapeHtml(rec.badge)}</span>` : ''}
            ${doneThisWeek ? `<span class="tr-done-tag">Ya esta semana</span>` : ''}
            <strong class="tr-drill-title">${escapeHtml(d.title)}</strong>
            <span class="tr-drill-meta">${durMin} min · ${d.series}×${formatTrainingClock(d.workSec)}</span>
          </button>
        `;
      }).join('')
    : '<p class="muted-xs" style="padding:12px;">No hay ejercicios que coincidan con esa búsqueda o filtro. Pulsa «Limpiar» para ver los 46 ejercicios.</p>';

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
    ${searchBarHtml}
    <nav class="tr-cats" aria-label="Categorías de ejercicios">${catTabs}</nav>
    ${templatesHtml}
    ${recBannerHtml}

    <div class="tr-body">
      <div class="tr-drill-strip" role="listbox" aria-label="Lista de ejercicios">${listHtml}</div>

      <article class="tr-detail ${selected.isTransition ? 'is-transition' : ''}" data-training-drill="${selected.id}">
        <div class="tr-detail-head">
          <div>
            <div class="tr-badge-row">
              <span class="tr-badge">${escapeHtml(selected.code)} · ${selected.isTransition ? 'TRANSICIÓN 5 MIN + MONTAJE' : `${approxMin} min`} · ${escapeHtml(selected.playersNeeded)}</span>
              <span class="tr-diff-badge ${difficultyClass(selectedAdaptation.difficulty)}">Nivel: ${escapeHtml(selectedAdaptation.difficulty)}</span>
              ${selectedRec ? `<span class="tr-rec-pill">${escapeHtml(selectedRec.badge)}</span>` : ''}
            </div>
            <h2>${escapeHtml(selected.title)}</h2>
            ${selectedRec?.reasons?.length ? `<p class="tr-rec-why">Motivo táctico: ${escapeHtml(selectedRec.reasons.join(' · '))}</p>` : ''}
          </div>
          <div class="tr-detail-actions">
            <label class="tr-voice-toggle is-inline" title="Activar o silenciar avisos por voz en entrenamiento">
              <input type="checkbox" data-training-voice-toggle ${voiceEnabled ? 'checked' : ''} />
              <span>Indicaciones por voz</span>
            </label>
            <button type="button" class="tr-mini-btn ${inSession ? 'is-starred' : ''}" data-action="training:toggleSession:${selected.id}" title="${inSession ? 'Quitar de la sesión actual' : 'Añadir a la sesión actual'}">
              ${icon(inSession ? 'starFill' : 'star', 'hud-ico-xs')}<span>${inSession ? 'En sesión' : 'Añadir'}</span>
            </button>
            <button type="button" class="tr-mini-btn" data-action="training:speak:${selected.id}" title="Leer explicación del ejercicio en voz alta">
              ${icon('volume', 'hud-ico-xs')}<span>Leer</span>
            </button>
          </div>
        </div>

        <div class="tr-preview-box">${svgPreview}</div>

        <p class="tr-obj"><strong>Objetivo:</strong> ${escapeHtml(selected.objective)}</p>
        <p class="tr-mat"><strong>Material:</strong> ${escapeHtml(selected.material)}</p>
        <ul class="tr-points">${pointsHtml}</ul>

        <div class="tr-variants-box" role="region" aria-label="Variantes de dificultad">
          <div class="tr-var-item is-easy"><strong>Más fácil:</strong> ${escapeHtml(selectedAdaptation.easierVariant)}</div>
          <div class="tr-var-item is-hard"><strong>Más difícil:</strong> ${escapeHtml(selectedAdaptation.harderVariant)}</div>
        </div>

        <div class="tr-timer-cfg" role="group" aria-label="Configurar cronómetro de series">
          <div class="tr-cfg-row"><span>Series</span><div class="tr-cfg-chips">${seriesBtns}</div></div>
          <div class="tr-cfg-row"><span>Trabajo</span><div class="tr-cfg-chips">${workBtns}</div></div>
          <div class="tr-cfg-row"><span>Descanso / Agua</span><div class="tr-cfg-chips">${restBtns}</div></div>
        </div>

        <form class="tr-quick-note-form" data-training-note-form data-drill-id="${selected.id}">
          <span class="tr-qn-lbl">Nota rápida de jugador en ${escapeHtml(selected.code)}:</span>
          <div class="tr-qn-row">
            <select name="playerId" aria-label="Jugador">${playerOpts}</select>
            <input type="text" name="text" maxlength="220" placeholder="Ej.: Enzo flojo en 1v1 / Akon muy bien por alto" />
            <button type="submit" class="tr-mini-btn is-save">${icon('check', 'hud-ico-xs')}<span>Guardar</span></button>
          </div>
          ${
            drillNotes.length
              ? `<ul class="tr-qn-list">${drillNotes
                  .map((n) => `<li><strong>${escapeHtml(n.playerName || 'Jugador')}</strong> (${escapeHtml(n.date || '')}): ${escapeHtml(n.text)}</li>`)
                  .join('')}</ul>`
              : ''
          }
        </form>
      </article>
    </div>
  `;
}

function renderPlannerTab(data) {
  const {
    sessionName,
    sessionDate,
    sessionCount,
    sessionMin,
    activeSessionId,
    historyScope,
    scopedSessions,
    weeklyHistory,
    savedSessions,
    players,
  } = data;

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
                <div>
                  <span class="tr-sess-date">${escapeHtml(formatShortDateEs(s.date))} · ${escapeHtml(s.date)}</span>
                  <h4>${escapeHtml(s.name)}</h4>
                  <span class="tr-sess-meta">${(s.drillIds || []).length} bloques · <strong>${dur} min</strong> · Asistencia ${attCount}/${players.length}${s.completed ? ' · ✓ Entrenada' : ''}</span>
                </div>
              </div>
              <div class="tr-sess-btns">
                <button type="button" class="tr-mini-btn is-save" data-action="training:loadSession:${s.id}"><span>Cargar</span></button>
                <button type="button" class="tr-mini-btn" data-action="training:dupSession:${s.id}"><span>Duplicar</span></button>
                <button type="button" class="tr-mini-btn ${s.completed ? 'is-starred' : ''}" data-action="training:completeSession:${s.id}"><span>${s.completed ? '✓ Hecha' : 'Marcar hecha'}</span></button>
                <button type="button" class="tr-mini-btn is-danger" data-action="training:delSession:${s.id}"><span>Borrar</span></button>
              </div>
            </article>
          `;
        })
        .join('')
    : `<p class="muted-xs" style="padding:10px;">Sin sesiones guardadas en este periodo. Pon fecha y nombre arriba y pulsa <strong>Guardar sesión</strong>.</p>`;

  const historyHtml = weeklyHistory.weeks.length
    ? weeklyHistory.weeks
        .slice(0, 6)
        .map((wk) => {
          const codes = wk.drillIds
            .map((did) => TRAINING_DRILLS.find((d) => d.id === did))
            .filter(Boolean)
            .map((d) => `<span class="tr-hist-chip">${escapeHtml(d.code)} ${escapeHtml(d.title.slice(0, 24))}</span>`)
            .join('');
          return `
            <div class="tr-hist-week">
              <div class="tr-hist-head">
                <strong>Semana ${escapeHtml(wk.weekKey)}${wk.isCurrentWeek ? ' (Actual)' : ''}</strong>
                <span>${wk.sessions.length} sesión${wk.sessions.length === 1 ? '' : 'es'} · ${wk.drillIds.length} ejercicios</span>
              </div>
              <div class="tr-hist-chips">${codes || '<span class="muted-xs">Solo transiciones</span>'}</div>
            </div>
          `;
        })
        .join('')
    : '<p class="muted-xs">Cuando guardes tus sesiones semanales verás aquí qué ejercicios ya entrenaste cada semana para no repetirlos.</p>';

  return `
    <div class="tr-body tr-planner-body">
      <section class="tr-panel-card">
        <h3>Sesión actual (${sessionCount} bloques · ${sessionMin} min)</h3>
        <div class="tr-meta-grid">
          <label class="tr-field">
            <span>Nombre de la sesión</span>
            <input type="text" data-training-session-name value="${escapeHtml(sessionName)}" maxlength="80" placeholder="Ej.: Jueves 7 ene - Plan Mirasol" />
          </label>
          <label class="tr-field">
            <span>Fecha</span>
            <input type="date" data-training-session-date value="${escapeHtml(sessionDate)}" />
          </label>
        </div>
        <div class="tr-big-actions">
          <button type="button" class="tr-big-btn is-primary" data-action="training:saveSession">${icon('check', 'hud-ico-xs')}<span>${activeSessionId ? 'Actualizar sesión' : 'Guardar sesión'}</span></button>
          ${activeSessionId ? `<button type="button" class="tr-big-btn" data-action="training:saveSessionNew">${icon('plus', 'hud-ico-xs')}<span>Guardar como nueva</span></button>` : ''}
        </div>
      </section>

      <section class="tr-panel-card tr-export-card">
        <h3>Exportar sesión (PNG, texto e imprimir)</h3>
        <p class="muted-xs">Genera la ficha completa con fecha, nombre, ejercicios, material, transiciones de 5 min y tiempo total (sin tocar el export del partido).</p>
        <div class="tr-big-actions">
          <button type="button" class="tr-big-btn is-primary" data-action="training:exportPng">${icon('download', 'hud-ico-xs')}<span>Exportar sesión PNG</span></button>
          <button type="button" class="tr-big-btn" data-action="training:exportText">${icon('copy', 'hud-ico-xs')}<span>Texto / Compartir</span></button>
          <button type="button" class="tr-big-btn" data-action="training:printSession">${icon('present', 'hud-ico-xs')}<span>Imprimir ficha</span></button>
        </div>
      </section>

      <section class="tr-panel-card">
        <div class="tr-panel-head">
          <h3>Sesiones guardadas (${savedSessions.length})</h3>
          <div class="tr-scope-pills" role="group" aria-label="Filtrar sesiones por periodo">
            <button type="button" class="tr-cfg-chip ${historyScope === 'week' ? 'is-active' : ''}" data-action="training:scope:week">Semana</button>
            <button type="button" class="tr-cfg-chip ${historyScope === 'month' ? 'is-active' : ''}" data-action="training:scope:month">Mes</button>
            <button type="button" class="tr-cfg-chip ${historyScope === 'all' ? 'is-active' : ''}" data-action="training:scope:all">Todas</button>
          </div>
        </div>
        <div class="tr-sess-list">${sessionsHtml}</div>
      </section>

      <section class="tr-panel-card">
        <h3>Historial semanal (evitar repetir ejercicios)</h3>
        <div class="tr-hist-list">${historyHtml}</div>
      </section>
    </div>
  `;
}

function renderAttendanceTab(data) {
  const { players, attendance, presentCount, allNotes, selected, sessionDate, sessionName } = data;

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
    `<option value="">Nota general de sesión</option>`,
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
    : '<p class="muted-xs">Todavía no hay notas guardadas. Las notas que guardes aquí se verán también en la ficha de cada jugador.</p>';

  return `
    <div class="tr-body tr-planner-body">
      <section class="tr-panel-card">
        <div class="tr-panel-head">
          <h3>Asistencia (${presentCount}/${players.length} presentes) · ${escapeHtml(sessionName || formatShortDateEs(sessionDate))}</h3>
          <div class="tr-scope-pills">
            <button type="button" class="tr-cfg-chip" data-action="training:attendAll:1">Todos</button>
            <button type="button" class="tr-cfg-chip" data-action="training:attendAll:0">Ninguno</button>
          </div>
        </div>
        <div class="tr-att-grid">${attButtons}</div>
      </section>

      <section class="tr-panel-card">
        <h3>Nota rápida por jugador y ejercicio</h3>
        <p class="muted-xs">Se guarda en local y aparece también en la ficha del jugador dentro de <strong>Jugadores</strong>.</p>
        <form class="tr-note-form" data-training-note-form>
          <div class="tr-meta-grid">
            <label class="tr-field">
              <span>Jugador</span>
              <select name="playerId" aria-label="Seleccionar jugador">${playerOpts}</select>
            </label>
            <label class="tr-field">
              <span>Ejercicio</span>
              <select name="drillId" aria-label="Seleccionar ejercicio">${drillOpts}</select>
            </label>
          </div>
          <div class="tr-qn-row" style="margin-top:6px;">
            <input type="text" name="text" maxlength="220" placeholder="Ej.: Enzo flojo en el 1 vs 1 / Akon muy bien por alto" required />
            <button type="submit" class="tr-big-btn is-primary">${icon('check', 'hud-ico-xs')}<span>Guardar nota</span></button>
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
    sessionCount,
    sessionMin,
    sessionName,
    sessionDate,
    series,
    workSec,
    restSec,
    voiceEnabled,
    presentCount,
    players,
    savedSessions,
  } = data;
  const { match } = store.state;
  const approxMin = Math.round((series * workSec + Math.max(0, series - 1) * restSec) / 60);

  const tabBody =
    plannerTab === 'planner'
      ? renderPlannerTab(data)
      : plannerTab === 'attendance'
        ? renderAttendanceTab(data)
        : renderDrillsTab(data, match);

  container.hidden = false;
  container.innerHTML = `
    <div class="tr-backdrop" data-action="training:close"></div>
    <section class="tr-sheet" role="dialog" aria-modal="true" aria-label="Modo Entrenamiento F7">
      <header class="tr-head">
        <div class="tr-head-info">
          <span class="tr-kicker">MODO ENTRENAMIENTO · 1 H 15 MIN · SIN TOCAR ACTAS</span>
          <strong>${escapeHtml(sessionName || `Sesión ${formatShortDateEs(sessionDate)}`)} ${sessionCount ? `· ${sessionCount} bloques (~${sessionMin} min)` : ''}</strong>
        </div>
        <div class="tr-head-right">
          <label class="tr-voice-toggle" title="Activar o silenciar indicaciones por voz en entrenamiento">
            <input type="checkbox" data-training-voice-toggle ${voiceEnabled ? 'checked' : ''} />
            <span>Indicaciones por voz</span>
          </label>
          <button type="button" class="tr-switch-btn" data-action="training:exportPng" title="Exportar ficha de sesión en PNG">
            ${icon('download', 'hud-ico-2xs')}<span>Exportar</span>
          </button>
          <button type="button" class="tr-switch-btn" data-action="launch:open" title="Cambiar entre Modo Partido y Modo Entrenamiento">
            ${icon('swap', 'hud-ico-2xs')}<span>Modos</span>
          </button>
          <button type="button" class="icon-btn-sm" data-action="training:close" aria-label="Cerrar entrenamiento" title="Cerrar (Esc)">
            ${icon('close', 'hud-ico-sm')}
          </button>
        </div>
      </header>

      <nav class="tr-main-tabs" role="tablist" aria-label="Secciones de entrenamiento">
        <button type="button" role="tab" aria-selected="${plannerTab === 'drills'}" class="tr-main-tab ${plannerTab === 'drills' ? 'is-active' : ''}" data-action="training:tab:drills">
          ${icon('cone', 'hud-ico-xs')}<span>Ejercicios (${TRAINING_DRILLS.length})</span>
        </button>
        <button type="button" role="tab" aria-selected="${plannerTab === 'planner'}" class="tr-main-tab ${plannerTab === 'planner' ? 'is-active' : ''}" data-action="training:tab:planner">
          ${icon('layers', 'hud-ico-xs')}<span>Planificador semanal (${savedSessions.length})</span>
        </button>
        <button type="button" role="tab" aria-selected="${plannerTab === 'attendance'}" class="tr-main-tab ${plannerTab === 'attendance' ? 'is-active' : ''}" data-action="training:tab:attendance">
          ${icon('squad', 'hud-ico-xs')}<span>Asistencia y notas (${presentCount}/${players.length})</span>
        </button>
      </nav>

      ${tabBody}

      <footer class="tr-foot">
        ${
          data.isActiveOnPitch
            ? `<button type="button" class="tr-foot-btn is-exit" data-action="training:exit">${icon('exit', 'hud-ico-xs')}<span>Volver al partido</span></button>`
            : `<button type="button" class="tr-foot-btn" data-action="training:close"><span>Ir a Partido</span></button>`
        }
        <button type="button" class="tr-foot-btn is-go" data-action="training:start:${selected.id}">
          ${icon('play', 'hud-ico-xs')}<span>Cargar en campo (pausado) · ${series}×${formatTrainingClock(workSec)} (~${approxMin}m)</span>
        </button>
      </footer>
    </section>
  `;
}
