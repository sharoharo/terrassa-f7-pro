/**
 * z-46: Modo Entrenamiento (46 ejercicios F7 S12C + Sesiones 75 min con transiciones 5m + Series)
 * Terrassa F7 Pro v2.30 — 100dvh safe, 100% offline, aislado de las actas oficiales de partido.
 */

import {
  TRAINING_CATEGORIES,
  TRAINING_DRILLS,
  TRAINING_REST_PRESETS_SEC,
  TRAINING_SERIES_PRESETS,
  TRAINING_SESSION_TEMPLATES,
  TRAINING_WORK_PRESETS_SEC,
  estimateSessionDurationMin,
  filterTrainingDrills,
  formatTrainingClock,
  getDrillDurationMin,
  getTrainingCategoryMeta,
  getTrainingDrillById,
  resolveDrillToPlayers,
} from '../engines/trainingEngine.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from '../hud/icons.js';

function shortName(name = '') {
  const clean = String(name || '').trim();
  if (!clean) return 'Libre';
  const first = clean.split(/\s+/)[0];
  return first.length <= 9 ? first : `${first.slice(0, 8)}.`;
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
  const category = ui.trainingCategory || 'SESSION';
  const sessionIds = Array.isArray(ui.trainingSessionIds) ? ui.trainingSessionIds : [];
  const list = filterTrainingDrills(category, sessionIds);
  const selected = getTrainingDrillById(ui.trainingSelectedId || list[0]?.id || TRAINING_DRILLS[0].id);
  const series = Number(ui.trainingSeries) || selected.series || 3;
  const workSec = Number(ui.trainingWorkSec) || selected.workSec || 180;
  const restSec = ui.trainingRestSec !== undefined && ui.trainingRestSec !== null
    ? Number(ui.trainingRestSec)
    : (selected.restSec ?? 45);
  const inSession = sessionIds.includes(selected.id);
  const sessionMin = estimateSessionDurationMin(sessionIds);
  const sessionDrills = sessionIds.map((id) => TRAINING_DRILLS.find((d) => d.id === id)).filter(Boolean);

  return {
    category,
    sessionIds,
    sessionDrills,
    sessionCount: sessionDrills.length,
    sessionMin,
    list,
    selected,
    inSession,
    series,
    workSec,
    restSec,
    isActiveOnPitch: Boolean(ui.trainingActive),
    activeDrillId: ui.trainingActive?.drillId || null,
  };
}

export function renderTrainingModal(container, store) {
  if (!container) return;
  if (!store.state.ui.trainingOpen) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  const data = buildTrainingViewData(store);
  const { selected, list, category, sessionCount, sessionMin, inSession, series, workSec, restSec } = data;
  const { match } = store.state;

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

  let mainCounter = 0;
  const listHtml = list.length
    ? list.map((d) => {
        const isSel = d.id === selected.id;
        const isPlanned = data.sessionIds.includes(d.id);
        const durMin = getDrillDurationMin(d);
        const catColor = getTrainingCategoryMeta(d.category)?.color || '#93c5fd';
        if (!d.isTransition) mainCounter += 1;
        const slotTag = category === 'SESSION'
          ? (d.isTransition ? '5m AGUA + F/H/V' : `BLOQUE ${mainCounter} · ${d.code}`)
          : d.code;
        return `
          <button type="button" class="tr-drill-card ${isSel ? 'is-selected' : ''} ${d.isTransition ? 'is-transition' : ''}" data-action="training:select:${d.id}">
            <div class="tr-drill-top">
              <span class="tr-code" style="color:${escapeHtml(catColor)}">${escapeHtml(slotTag)}</span>
              ${isPlanned ? '<span class="tr-star" title="En tu sesión de hoy">★</span>' : ''}
            </div>
            <strong class="tr-drill-title">${escapeHtml(d.title)}</strong>
            <span class="tr-drill-meta">${durMin} min · ${d.series}×${formatTrainingClock(d.workSec)}</span>
          </button>
        `;
      }).join('')
    : '<p class="muted-xs" style="padding:10px;">Sin ejercicios en tu sesión. Elige una plantilla de 75m arriba o añade ejercicios con ★ Sesión.</p>';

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

  container.hidden = false;
  container.innerHTML = `
    <div class="tr-backdrop" data-action="training:close"></div>
    <section class="tr-sheet" role="dialog" aria-modal="true" aria-label="Modo Entrenamiento F7">
      <header class="tr-head">
        <div class="tr-head-info">
          <span class="tr-kicker">MODO ENTRENAMIENTO · 1 H 15 MIN · SIN TOCAR ACTAS</span>
          <strong>Sesión S12C ${sessionCount ? `· ${sessionCount} bloques (~${sessionMin} min)` : ''}</strong>
        </div>
        <div class="tr-head-right">
          <button type="button" class="tr-switch-btn" data-action="launch:open" title="Cambiar entre Modo Partido y Modo Entrenamiento">
            ${icon('swap', 'hud-ico-2xs')}<span>Modos</span>
          </button>
          <button type="button" class="icon-btn-sm" data-action="training:close" aria-label="Cerrar entrenamiento" title="Cerrar (Esc)">
            ${icon('close', 'hud-ico-sm')}
          </button>
        </div>
      </header>

      <nav class="tr-cats" aria-label="Categorías de ejercicios">${catTabs}</nav>
      ${templatesHtml}

      <div class="tr-body">
        <div class="tr-drill-strip" role="listbox" aria-label="Lista de ejercicios">${listHtml}</div>

        <article class="tr-detail ${selected.isTransition ? 'is-transition' : ''}" data-training-drill="${selected.id}">
          <div class="tr-detail-head">
            <div>
              <span class="tr-badge">${escapeHtml(selected.code)} · ${selected.isTransition ? 'TRANSICIÓN 5 MIN + MONTAJE' : `${approxMin} min`} · ${escapeHtml(selected.playersNeeded)}</span>
              <h2>${escapeHtml(selected.title)}</h2>
            </div>
            <div class="tr-detail-actions">
              <button type="button" class="tr-mini-btn ${inSession ? 'is-starred' : ''}" data-action="training:toggleSession:${selected.id}" title="${inSession ? 'Quitar de sesión de hoy' : 'Añadir a sesión de hoy'}">
                ${icon(inSession ? 'starFill' : 'star', 'hud-ico-xs')}<span>${inSession ? 'En sesión' : 'Sesión'}</span>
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

          <div class="tr-timer-cfg" role="group" aria-label="Configurar cronómetro de series">
            <div class="tr-cfg-row"><span>Series</span><div class="tr-cfg-chips">${seriesBtns}</div></div>
            <div class="tr-cfg-row"><span>Trabajo</span><div class="tr-cfg-chips">${workBtns}</div></div>
            <div class="tr-cfg-row"><span>Descanso / Agua</span><div class="tr-cfg-chips">${restBtns}</div></div>
          </div>
        </article>
      </div>

      <footer class="tr-foot">
        ${
          data.isActiveOnPitch
            ? `<button type="button" class="tr-foot-btn is-exit" data-action="training:exit">${icon('exit', 'hud-ico-xs')}<span>Volver al partido</span></button>`
            : `<button type="button" class="tr-foot-btn" data-action="training:close"><span>Ir a Partido</span></button>`
        }
        <button type="button" class="tr-foot-btn is-go" data-action="training:start:${selected.id}">
          ${icon('play', 'hud-ico-xs')}<span>Cargar en campo · ${series}×${formatTrainingClock(workSec)} (~${approxMin}m)</span>
        </button>
      </footer>
    </section>
  `;
}
