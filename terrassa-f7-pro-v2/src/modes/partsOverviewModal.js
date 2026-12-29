/**
 * z-46: Modal de Extracto de las 4 Partes en una sola pantalla — Terrassa F7 Pro v2.23.
 * Muestra simultáneamente:
 *  - Cuadrícula 2×2 (1–4 partes activas) con mini-campo SVG vertical y disposición real de los 7 titulares
 *  - Reservas / banquillo de cada parte con avisos de estado (LES / AZUL / ROJA)
 *  - Bloque dedicado a los cambios de la última parte (realizados en vivo, programados o sugeridos)
 *    con botón de 1 toque para fijar los cambios sugeridos o aplicarlos
 *  - Franja inferior de reparto total de partes por jugador y acciones PNG / Copiar texto
 */

import { buildPartsOverviewData } from '../utils/partsOverview.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from '../hud/icons.js';

function renderMiniPitchSVG(part, homeColor) {
  const W = 220;
  const H = 196;
  const padX = 8;
  const padY = 8;
  const pw = W - padX * 2;
  const ph = H - padY * 2;

  const maxX = Math.max(0.58, ...part.starters.map((s) => s.x + 0.1));
  const nxMax = Math.min(1.0, maxX > 0.68 ? 1.0 : maxX);

  const toXY = (nx, ny) => ({
    x: +(padX + ny * pw).toFixed(1),
    y: +(padY + ((nxMax - nx) / nxMax) * ph).toFixed(1),
  });

  // Turf mowing stripes
  const stripeCount = 6;
  const sh = H / stripeCount;
  const stripes = Array.from({ length: stripeCount }, (_, i) =>
    i % 2 === 1
      ? `<rect x="0" y="${(i * sh).toFixed(1)}" width="${W}" height="${sh.toFixed(1)}" fill="rgba(255,255,255,0.045)"/>`
      : ''
  ).join('');

  // Own penalty box (bottom: nx 0..0.15, ny 0.25..0.75)
  const boxTL = toXY(0.15, 0.25);
  const boxBR = toXY(0, 0.75);
  const goalL = toXY(0, 0.42);
  const goalR = toXY(0, 0.58);

  let midfieldSvg = '';
  if (nxMax >= 0.5) {
    const mid = toXY(0.5, 0);
    const cen = toXY(0.5, 0.5);
    midfieldSvg = `
      <line x1="${padX}" y1="${mid.y}" x2="${padX + pw}" y2="${mid.y}" stroke="rgba(255,255,255,0.45)" stroke-width="1.2"/>
      <circle cx="${cen.x}" cy="${cen.y}" r="${(pw * 0.125).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.2"/>
    `;
  }

  let rivalBoxSvg = '';
  if (nxMax >= 0.92) {
    const rTL = toXY(1.0, 0.25);
    const rBR = toXY(0.85, 0.75);
    rivalBoxSvg = `<rect x="${rTL.x}" y="${rTL.y}" width="${(rBR.x - rTL.x).toFixed(1)}" height="${(rBR.y - rTL.y).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.2"/>`;
  }

  const tokensSvg = part.starters.map((st) => {
    const clampedX = Math.max(0.055, Math.min(nxMax - 0.045, st.x));
    const clampedY = Math.max(0.10, Math.min(0.90, st.y));
    const pos = toXY(clampedX, clampedY);
    const isGk = st.slot === 'P';
    const fill = isGk ? '#0f172a' : (homeColor || '#d91b24');
    const stroke = isGk ? '#facc15' : '#ffffff';
    const dorsalTxt = st.dorsal != null ? String(st.dorsal) : escapeHtml(st.slot || '·');
    const rawName = st.shortName.length > 8 ? `${st.shortName.slice(0, 7)}.` : st.shortName;
    const labelTxt = `${st.slot} ${rawName}`;
    const pillW = Math.min(72, Math.max(38, labelTxt.length * 5.2 + 8));
    const pillX = Math.max(padX + 1, Math.min(padX + pw - pillW - 1, pos.x - pillW / 2));
    const pillY = Math.min(padY + ph - 12, pos.y + 11.5);

    return `
      <g class="ov-token">
        <circle cx="${pos.x}" cy="${pos.y}" r="10.5" fill="${fill}" stroke="${stroke}" stroke-width="1.7"/>
        <text x="${pos.x}" y="${(pos.y + 3.4).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="800" font-family="Barlow Condensed, sans-serif">${escapeHtml(dorsalTxt)}</text>
        <rect x="${pillX.toFixed(1)}" y="${pillY.toFixed(1)}" width="${pillW.toFixed(1)}" height="11.5" rx="5.5" fill="rgba(9,15,23,0.9)"/>
        <text x="${(pillX + pillW / 2).toFixed(1)}" y="${(pillY + 8.3).toFixed(1)}" text-anchor="middle" fill="#f8fafc" font-size="7.6" font-weight="700" font-family="Inter, sans-serif">${escapeHtml(labelTxt)}</text>
      </g>
    `;
  }).join('');

  return `
    <svg class="ov-mini-pitch" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Disposición ${escapeHtml(part.label)} (${escapeHtml(part.formationId)})">
      <rect x="0" y="0" width="${W}" height="${H}" rx="8" fill="#175b29"/>
      ${stripes}
      <rect x="${padX}" y="${padY}" width="${pw}" height="${ph}" fill="none" stroke="rgba(255,255,255,0.58)" stroke-width="1.3"/>
      ${midfieldSvg}
      ${rivalBoxSvg}
      <rect x="${boxTL.x}" y="${boxTL.y}" width="${(boxBR.x - boxTL.x).toFixed(1)}" height="${(boxBR.y - boxTL.y).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.2"/>
      <line x1="${goalL.x}" y1="${goalL.y}" x2="${goalR.x}" y2="${goalR.y}" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>
      ${tokensSvg}
    </svg>
  `;
}

function renderFinalSubsBlock(finalPart) {
  if (!finalPart) return '';
  const { subs, label, shortLabel, partId } = finalPart;
  const list = subs.activeList || [];

  const titleByMode = {
    executed: `Cambios realizados · ${label}`,
    configured: `Cambios programados · ${label}`,
    suggested: `Cambios sugeridos · ${label}`,
    none: `Cambios · ${label}`,
  };
  const badgeByMode = {
    executed: { text: 'EN VIVO', cls: 'is-exec' },
    configured: { text: 'FIJADOS', cls: 'is-conf' },
    suggested: { text: 'EQUILIBRIO', cls: 'is-sugg' },
    none: { text: 'OK', cls: 'is-ok' },
  };
  const badge = badgeByMode[subs.mode] || badgeByMode.none;

  const chipsHtml = list.length
    ? list.map((sub) => {
        const outTag = `${sub.outDorsal != null ? `#${sub.outDorsal} ` : ''}${escapeHtml(sub.outName)}`;
        const inTag = `${sub.inDorsal != null ? `#${sub.inDorsal} ` : ''}${escapeHtml(sub.inName)}`;
        const timeBit = sub.atLabel ? `<span class="ov-sub-time">${escapeHtml(sub.atLabel)}</span>` : '';
        const cancelBtn = subs.mode === 'configured' && sub.id
          ? `<button type="button" class="ov-sub-del" data-action="overview:cancelFinalSub:${partId}:${sub.id}" title="Quitar cambio" aria-label="Quitar cambio">×</button>`
          : '';
        return `
          <div class="ov-sub-chip is-${subs.mode}">
            ${sub.slot ? `<span class="ov-sub-slot">${escapeHtml(sub.slot)}</span>` : ''}
            <span class="ov-sub-out">↓ ${outTag}</span>
            <span class="ov-sub-arrow">→</span>
            <span class="ov-sub-in">↑ ${inTag}</span>
            ${timeBit}
            ${cancelBtn}
          </div>
        `;
      }).join('')
    : `<span class="ov-sub-empty">Reparto equilibrado en ${escapeHtml(shortLabel)} (sin cambios pendientes).</span>`;

  let actionBtn = '';
  if (subs.mode === 'suggested' && list.length) {
    actionBtn = `
      <button type="button" class="ov-sub-action-btn" data-action="overview:scheduleSuggestedFinalSubs">
        ${icon('check', 'hud-ico-2xs')}<span>Fijar en ${escapeHtml(shortLabel)}</span>
      </button>
    `;
  } else if (subs.mode === 'configured' && list.length) {
    actionBtn = `
      <button type="button" class="ov-sub-action-btn is-apply" data-action="overview:applyFinalSubs:${partId}">
        ${icon('swap', 'hud-ico-2xs')}<span>Aplicar en ${escapeHtml(shortLabel)}</span>
      </button>
    `;
  }

  return `
    <section class="ov-final-subs" aria-label="Cambios de la última parte">
      <div class="ov-final-subs-head">
        <div class="ov-final-subs-title">
          ${icon('swap', 'hud-ico-xs')}
          <strong>${escapeHtml(titleByMode[subs.mode] || titleByMode.none)}</strong>
          <span class="ov-subs-badge ${badge.cls}">${badge.text}</span>
        </div>
        ${actionBtn}
      </div>
      <div class="ov-sub-list">${chipsHtml}</div>
    </section>
  `;
}

export function renderPartsOverviewModal(container, store) {
  if (!container) return;
  if (!store.state.ui.partsOverviewOpen) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  const overview = buildPartsOverviewData(store);
  const { header, parts, finalPart, playerSummary } = overview;
  const rangeLabel = header.periodCount === 1 ? 'P1' : `P1–P${header.periodCount}`;
  const gridCls = parts.length === 1 ? 'is-cols-1' : 'is-cols-2';

  const cardsHtml = parts.map((p) => {
    const scoreBit = p.homeGoals || p.awayGoals ? `<span class="ov-part-score">${p.homeGoals}–${p.awayGoals}</span>` : '';
    const reservesHtml = p.reserves.length
      ? p.reserves.map((r) => {
          const warnCls = !r.selectable ? 'is-blocked' : '';
          const statusTag = !r.selectable ? ` <em>${escapeHtml(r.statusMeta.short)}</em>` : '';
          return `<span class="ov-res-chip ${warnCls}">${r.dorsal != null ? `<b>#${r.dorsal}</b> ` : ''}${escapeHtml(r.shortName)}${statusTag}</span>`;
        }).join('')
      : '<span class="ov-res-empty">Sin reservas</span>';

    const midSubTag = !p.isFinal && p.subs.configured.length
      ? `<span class="ov-part-sub-pill">${p.subs.configured.length} camb.</span>`
      : '';

    return `
      <article class="ov-part-card ${p.isFinal ? 'is-final' : ''}" data-overview-part="${p.partId}">
        <header class="ov-part-head">
          <button type="button" class="ov-part-jump" data-action="overview:goPart:${p.partId}" title="Abrir ${escapeHtml(p.label)} en pizarra">
            <strong>${escapeHtml(p.shortLabel)}</strong>
            <span class="ov-part-form">${escapeHtml(p.formationId)}</span>
            ${scoreBit}
            ${midSubTag}
          </button>
          <span class="ov-part-win ${p.isFinal ? 'is-final' : (p.isLive ? 'is-live' : '')}">${p.isFinal ? 'ÚLTIMA' : (p.isLive ? 'VIVO' : 'DESC')}</span>
        </header>
        <div class="ov-pitch-wrap">
          ${renderMiniPitchSVG(p, header.homeColor)}
        </div>
        <div class="ov-reserves-row" aria-label="Reservas ${escapeHtml(p.label)}">
          <span class="ov-res-lbl">RES</span>
          <div class="ov-res-chips">${reservesHtml}</div>
        </div>
      </article>
    `;
  }).join('');

  const summaryHtml = playerSummary.map((pl) => `
    <span class="ov-pl-pill ${pl.meetsMin ? 'is-ok' : 'is-warn'} ${pl.blocked ? 'is-blocked' : ''}" title="${escapeHtml(pl.name)}: ${pl.partsCount} de mín. ${pl.minReq} partes">
      <b>#${pl.dorsal ?? '?'}</b> ${escapeHtml(pl.shortName)} <em>${pl.partsCount}p</em>
    </span>
  `).join('');

  container.hidden = false;
  container.innerHTML = `
    <div class="ov-backdrop" data-action="overview:close"></div>
    <div class="ov-sheet">
      <header class="ov-header">
        <div class="ov-head-left">
          <span class="ov-kicker">${escapeHtml(rangeLabel)}</span>
          <div class="ov-title-wrap">
            <h2>${escapeHtml(header.homeName)} vs ${escapeHtml(header.rivalName)}</h2>
            <span class="ov-subtitle">${escapeHtml(header.competition)} · mín. ${header.minReq}p · toca una parte para editar</span>
          </div>
        </div>
        <div class="ov-head-actions">
          <button type="button" class="ov-btn" data-action="overview:copyText" title="Copiar resumen en texto para WhatsApp">
            ${icon('copy', 'hud-ico-xs')}<span>Copiar</span>
          </button>
          <button type="button" class="ov-btn is-accent" data-action="overview:exportPng" title="Descargar lámina PNG con las 4 partes">
            ${icon('download', 'hud-ico-xs')}<span>PNG</span>
          </button>
          <button type="button" class="icon-btn-sm" data-action="overview:close" aria-label="Cerrar extracto">
            ${icon('close', 'hud-ico-sm')}
          </button>
        </div>
      </header>

      <div class="ov-body">
        <div class="ov-grid ${gridCls}">
          ${cardsHtml}
        </div>
        ${renderFinalSubsBlock(finalPart)}
      </div>

      <footer class="ov-footer" aria-label="Reparto de partes por jugador">
        <div class="ov-pl-strip">${summaryHtml}</div>
      </footer>
    </div>
  `;
}
