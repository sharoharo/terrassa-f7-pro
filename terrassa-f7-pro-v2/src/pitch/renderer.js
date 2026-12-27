/**
 * z-1: Renderizador SVG del campo de Fútbol 7 en ORIENTACIÓN VERTICAL PERMANENTE.
 * Porterías arriba (rival) y abajo (Terrassa), a sangre en 100dvh útil tanto
 * en móvil como en tablet/escritorio. Sin rotación automática ni modo apaisado.
 *
 * Coordenadas normalizadas internas (0..1, 0..1):
 *   nx: 0 (portería propia, abajo) → 1 (portería rival, arriba)
 *   ny: 0 (banda izquierda) → 1 (banda derecha)
 */

const ASPECT_VERTICAL = 40 / 60; // 40m ancho x 60m largo

export function createPitchMetrics(width, height, options = {}) {
  const explainMode = Boolean(options.explainMode);
  const isCompact = width < 520;

  // En Modo Explicación se oculta la barra superior: aprovechamos aún más alto útil
  const safeTop = explainMode ? (isCompact ? 18 : 22) : (width < 600 ? 62 : 102);
  const safeBottom = explainMode ? (isCompact ? 88 : 96) : (isCompact ? 76 : 94);
  const safeX = explainMode ? (isCompact ? 10 : 18) : (isCompact ? 12 : 24);

  const availW = Math.max(180, width - safeX * 2);
  const availH = Math.max(220, height - safeTop - safeBottom);

  let drawH = availH;
  let drawW = drawH * ASPECT_VERTICAL;
  if (drawW > availW) {
    drawW = availW;
    drawH = drawW / ASPECT_VERTICAL;
  } else if (isCompact && drawW < availW * 0.94) {
    // En móviles muy estrechos aprovechamos todo el ancho sin bandas vacías
    drawW = Math.min(availW, drawW * 1.06);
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

  const lineStroke = explainMode ? 'rgba(255, 255, 255, 0.94)' : 'rgba(255, 255, 255, 0.88)';
  const subtleLine = explainMode ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.25)';
  const strokeW = Math.max(1.8, Math.min(3.0, drawW * (explainMode ? 0.0072 : 0.0058)));

  // Mowing stripes perpendicular to vertical attack axis
  const stripeCount = 12;
  const stripeH = drawH / stripeCount;
  let stripes = '';
  for (let i = 0; i < stripeCount; i++) {
    if (i % 2 === 0) continue;
    stripes += `<rect x="${originX}" y="${originY + i * stripeH}" width="${drawW}" height="${stripeH}" fill="rgba(255,255,255,0.045)" />`;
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

  const goalDepth = Math.max(9, Math.min(18, drawW * 0.04));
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
        <radialGradient id="turf-bg" cx="50%" cy="48%" r="78%">
          <stop offset="0%" stop-color="${explainMode ? '#297a36' : '#2f853c'}" />
          <stop offset="56%" stop-color="${explainMode ? '#1f6129' : '#246c30'}" />
          <stop offset="100%" stop-color="${explainMode ? '#0f3316' : '#14401c'}" />
        </radialGradient>
        <pattern id="net-pat" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M 6 0 L 0 0 0 6" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="0.7" />
        </pattern>
      </defs>

      <rect x="0" y="0" width="${width}" height="${height}" fill="url(#turf-bg)" />
      ${stripes}
      <rect x="${originX - 8}" y="${originY - 8}" width="${drawW + 16}" height="${drawH + 16}" rx="6" fill="rgba(12, 46, 20, 0.30)" />

      <!-- Tramlines -->
      <line x1="${tramLA.x}" y1="${tramLA.y}" x2="${tramLB.x}" y2="${tramLB.y}" stroke="${subtleLine}" stroke-width="1" stroke-dasharray="5 6" />
      <line x1="${tramRA.x}" y1="${tramRA.y}" x2="${tramRB.x}" y2="${tramRB.y}" stroke="${subtleLine}" stroke-width="1" stroke-dasharray="5 6" />

      <!-- Halfway line & center circle -->
      <line x1="${midA.x}" y1="${midA.y}" x2="${midB.x}" y2="${midB.y}" stroke="${lineStroke}" stroke-width="${strokeW}" />
      <ellipse cx="${center.x}" cy="${center.y}" rx="${cRx}" ry="${cRy}" fill="none" stroke="${lineStroke}" stroke-width="${strokeW}" />
      <circle cx="${center.x}" cy="${center.y}" r="${strokeW * 1.8}" fill="${lineStroke}" />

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
