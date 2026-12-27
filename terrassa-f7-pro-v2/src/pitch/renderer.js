/**
 * z-1: Renderizador SVG del campo de Fútbol 7 en ORIENTACIÓN VERTICAL PERMANENTE.
 * Se dimensiona dentro de `#pitch-stage` (celda central del CSS Grid), por lo que
 * los rails laterales, la barra superior y el banquillo NUNCA pisan las líneas del campo.
 *
 * Coordenadas normalizadas internas (0..1, 0..1):
 *   nx: 0 (portería propia, abajo) → 1 (portería rival, arriba)
 *   ny: 0 (banda izquierda) → 1 (banda derecha)
 */

const ASPECT_VERTICAL = 40 / 60; // 40m ancho x 60m largo

export function createPitchMetrics(width, height, options = {}) {
  const explainMode = Boolean(options.explainMode);
  const isCompact = width < 380;

  // Márgenes mínimos porque las barras y rails están FUERA del campo (CSS Grid)
  const safeTop = explainMode ? 12 : 12;
  const safeBottom = explainMode ? 84 : 12;
  const safeX = isCompact ? 6 : 10;

  const availW = Math.max(160, width - safeX * 2);
  const availH = Math.max(220, height - safeTop - safeBottom);

  let drawH = availH;
  let drawW = drawH * ASPECT_VERTICAL;
  if (drawW > availW) {
    drawW = availW;
    drawH = drawW / ASPECT_VERTICAL;
  } else if (drawW < availW * 0.92 && availW / availH < 0.78) {
    // En móviles/tablets verticales estrechas aprovecha el ancho útil sin bandas vacías
    drawW = Math.min(availW, Math.max(drawW, availW * 0.96));
  }

  const originX = (width - drawW) / 2;
  const originY = safeTop + (availH - drawH) / 2;

  return {
    width,
    height,
    orientation: 'portrait',
    isPortrait: true,
    isCompact,
    explainMode,
    originX,
    originY,
    drawW,
    drawH,
    pitchToScreen(nx, ny) {
      return {
        x: originX + ny * drawW,
        y: originY + (1 - nx) * drawH,
      };
    },
    screenToPitch(px, py) {
      return {
        x: 1 - (py - originY) / drawH,
        y: (px - originX) / drawW,
      };
    },
    /** Distancia en metros reales F7 (40m x 60m). */
    distanceMeters(p1, p2) {
      return Math.hypot((p2.x - p1.x) * 60, (p2.y - p1.y) * 40);
    },
  };
}

export function renderPitchSVG(container, metrics) {
  const { width, height, originX, originY, drawW, drawH, explainMode } = metrics;
  const p = (nx, ny) => metrics.pitchToScreen(nx, ny);

  const lineStroke = explainMode ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.9)';
  const subtleLine = explainMode ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.22)';
  const strokeW = Math.max(1.7, Math.min(2.8, drawW * (explainMode ? 0.0072 : 0.0058)));

  // Mowing stripes perpendicular to vertical attack axis
  const stripeCount = 12;
  const stripeH = drawH / stripeCount;
  let stripes = '';
  for (let i = 0; i < stripeCount; i++) {
    if (i % 2 === 0) continue;
    stripes += `<rect x="${originX}" y="${originY + i * stripeH}" width="${drawW}" height="${stripeH}" fill="rgba(255,255,255,0.048)" />`;
  }

  const normRect = (x0, y0, x1, y1, extra = '') => {
    const a = p(x0, y0);
    const b = p(x1, y1);
    const rx = Math.min(a.x, b.x);
    const ry = Math.min(a.y, b.y);
    return `<rect x="${rx}" y="${ry}" width="${Math.abs(b.x - a.x)}" height="${Math.abs(b.y - a.y)}" ${extra} />`;
  };

  const midA = p(0.5, 0);
  const midB = p(0.5, 1);
  const center = p(0.5, 0.5);
  const cRx = (6.2 / 40) * drawW;
  const cRy = (6.2 / 60) * drawH;

  const spotHome = p(0.15, 0.5);
  const spotAway = p(0.85, 0.5);

  const tramLA = p(0, 0.11), tramLB = p(1, 0.11);
  const tramRA = p(0, 0.89), tramRB = p(1, 0.89);

  const goalDepth = Math.max(8, Math.min(16, drawW * 0.036));
  const goalHomeA = p(0, 0.41), goalHomeB = p(0, 0.59);
  const goalAwayA = p(1, 0.41), goalAwayB = p(1, 0.59);

  const goalRect = (a, b, isHome) => {
    const x = Math.min(a.x, b.x);
    const w = Math.abs(b.x - a.x);
    const y = isHome ? a.y : a.y - goalDepth;
    return `<rect x="${x}" y="${y}" width="${w}" height="${goalDepth}" fill="url(#net-pat)" stroke="${lineStroke}" stroke-width="${strokeW * 0.85}" />`;
  };

  container.innerHTML = `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" class="pitch-svg" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="turf-bg" cx="50%" cy="50%" r="82%">
          <stop offset="0%" stop-color="${explainMode ? '#297a36' : '#2f853c'}" />
          <stop offset="58%" stop-color="${explainMode ? '#1f6129' : '#22692e'}" />
          <stop offset="100%" stop-color="${explainMode ? '#103617' : '#14441e'}" />
        </radialGradient>
        <pattern id="net-pat" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M 6 0 L 0 0 0 6" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="0.7" />
        </pattern>
      </defs>

      <rect x="0" y="0" width="${width}" height="${height}" fill="url(#turf-bg)" />
      ${stripes}
      <rect x="${originX - 6}" y="${originY - 6}" width="${drawW + 12}" height="${drawH + 12}" rx="5" fill="rgba(12, 46, 20, 0.28)" />

      <!-- Tramlines -->
      <line x1="${tramLA.x}" y1="${tramLA.y}" x2="${tramLB.x}" y2="${tramLB.y}" stroke="${subtleLine}" stroke-width="1" stroke-dasharray="5 6" />
      <line x1="${tramRA.x}" y1="${tramRA.y}" x2="${tramRB.x}" y2="${tramRB.y}" stroke="${subtleLine}" stroke-width="1" stroke-dasharray="5 6" />

      <!-- Halfway line & center circle -->
      <line x1="${midA.x}" y1="${midA.y}" x2="${midB.x}" y2="${midB.y}" stroke="${lineStroke}" stroke-width="${strokeW}" />
      <ellipse cx="${center.x}" cy="${center.y}" rx="${cRx}" ry="${cRy}" fill="none" stroke="${lineStroke}" stroke-width="${strokeW}" />
      <circle cx="${center.x}" cy="${center.y}" r="${strokeW * 1.7}" fill="${lineStroke}" />

      <!-- Penalty & goal areas -->
      ${normRect(0, 0.17, 0.20, 0.83, `fill="none" stroke="${lineStroke}" stroke-width="${strokeW}"`)}
      ${normRect(0, 0.32, 0.085, 0.68, `fill="none" stroke="${lineStroke}" stroke-width="${strokeW}"`)}
      ${normRect(0.80, 0.17, 1, 0.83, `fill="none" stroke="${lineStroke}" stroke-width="${strokeW}"`)}
      ${normRect(0.915, 0.32, 1, 0.68, `fill="none" stroke="${lineStroke}" stroke-width="${strokeW}"`)}

      <circle cx="${spotHome.x}" cy="${spotHome.y}" r="${strokeW * 1.5}" fill="${lineStroke}" />
      <circle cx="${spotAway.x}" cy="${spotAway.y}" r="${strokeW * 1.5}" fill="${lineStroke}" />

      <rect x="${originX}" y="${originY}" width="${drawW}" height="${drawH}" fill="none" stroke="${lineStroke}" stroke-width="${strokeW}" />
      ${goalRect(goalHomeA, goalHomeB, true)}
      ${goalRect(goalAwayA, goalAwayB, false)}
    </svg>
  `;
}
