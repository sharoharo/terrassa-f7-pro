/**
 * z-1: Renderizador SVG adaptativo del campo de Fútbol 7.
 *   - Landscape (tablet horizontal / PC): campo HORIZONTAL a sangre (ataque izq → der).
 *   - Portrait (móvil / tablet vertical): campo VERTICAL a sangre (ataque abajo → arriba).
 *
 * Coordenadas normalizadas internas (0..1, 0..1):
 *   nx: 0 (portería propia) → 1 (portería rival)
 *   ny: 0 (banda izquierda) → 1 (banda derecha)
 */

const ASPECT_LANDSCAPE = 1.5; // 60m x 40m
const ASPECT_PORTRAIT = 1 / 1.5; // 40m x 60m

export function detectOrientation(width, height) {
  return height > width * 1.03 ? 'portrait' : 'landscape';
}

export function createPitchMetrics(width, height) {
  const orientation = detectOrientation(width, height);
  const isPortrait = orientation === 'portrait';

  // Keep pitch full-bleed inside floating HUD safe zones
  const safeTop = isPortrait ? 66 : 64;
  const safeBottom = isPortrait ? 78 : 88;
  const safeX = isPortrait ? 14 : 30;

  const availW = Math.max(180, width - safeX * 2);
  const availH = Math.max(200, height - safeTop - safeBottom);

  const targetAspect = isPortrait ? ASPECT_PORTRAIT : ASPECT_LANDSCAPE;

  let drawW = availW;
  let drawH = drawW / targetAspect;
  if (drawH > availH) {
    drawH = availH;
    drawW = drawH * targetAspect;
  }

  // On portrait, nudge slightly wider so narrow phones stay full-bleed without wide empty margins
  if (isPortrait && drawW < availW * 0.92 && drawH === availH) {
    drawW = Math.min(availW, drawW * 1.08);
  }

  const originX = (width - drawW) / 2;
  const originY = safeTop + (availH - drawH) / 2;

  return {
    width,
    height,
    orientation,
    isPortrait,
    originX,
    originY,
    drawW,
    drawH,
    pitchToScreen(nx, ny) {
      if (isPortrait) {
        return {
          x: originX + ny * drawW,
          y: originY + (1 - nx) * drawH,
        };
      }
      return {
        x: originX + nx * drawW,
        y: originY + ny * drawH,
      };
    },
    screenToPitch(px, py) {
      if (isPortrait) {
        return {
          x: 1 - (py - originY) / drawH,
          y: (px - originX) / drawW,
        };
      }
      return {
        x: (px - originX) / drawW,
        y: (py - originY) / drawH,
      };
    },
    /** Distancia en metros reales F7 (60m x 40m). */
    distanceMeters(p1, p2) {
      return Math.hypot((p2.x - p1.x) * 60, (p2.y - p1.y) * 40);
    },
  };
}

export function renderPitchSVG(container, metrics) {
  const { width, height, originX, originY, drawW, drawH, isPortrait } = metrics;
  const p = (nx, ny) => metrics.pitchToScreen(nx, ny);

  const lineStroke = 'rgba(255, 255, 255, 0.88)';
  const subtleLine = 'rgba(255, 255, 255, 0.25)';
  const strokeW = Math.max(1.7, Math.min(2.6, Math.min(drawW, drawH) * 0.0044));

  // Mowing stripes perpendicular to attack axis
  const stripeCount = 12;
  let stripes = '';
  for (let i = 0; i < stripeCount; i++) {
    if (i % 2 === 0) continue;
    if (isPortrait) {
      const sh = drawH / stripeCount;
      stripes += `<rect x="${originX}" y="${originY + i * sh}" width="${drawW}" height="${sh}" fill="rgba(255,255,255,0.045)" />`;
    } else {
      const sw = drawW / stripeCount;
      stripes += `<rect x="${originX + i * sw}" y="${originY}" width="${sw}" height="${drawH}" fill="rgba(255,255,255,0.045)" />`;
    }
  }

  // Helper to build rectangle from two normalized corners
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

  const cRx = isPortrait ? (6.2 / 40) * drawW : (6.2 / 60) * drawW;
  const cRy = isPortrait ? (6.2 / 60) * drawH : (6.2 / 40) * drawH;

  const spotHome = p(0.15, 0.5);
  const spotAway = p(0.85, 0.5);

  // Side tramlines (reference lines)
  const tramLA = p(0, 0.11), tramLB = p(1, 0.11);
  const tramRA = p(0, 0.89), tramRB = p(1, 0.89);

  // Goals outside touchlines
  const goalDepth = Math.max(9, Math.min(18, Math.min(drawW, drawH) * 0.032));
  const goalHomeA = p(0, 0.41), goalHomeB = p(0, 0.59);
  const goalAwayA = p(1, 0.41), goalAwayB = p(1, 0.59);

  const goalRect = (a, b, isHome) => {
    if (isPortrait) {
      const x = Math.min(a.x, b.x);
      const w = Math.abs(b.x - a.x);
      const y = isHome ? a.y : a.y - goalDepth;
      return `<rect x="${x}" y="${y}" width="${w}" height="${goalDepth}" fill="url(#net-pat)" stroke="${lineStroke}" stroke-width="${strokeW * 0.85}" />`;
    }
    const y = Math.min(a.y, b.y);
    const h = Math.abs(b.y - a.y);
    const x = isHome ? a.x - goalDepth : a.x;
    return `<rect x="${x}" y="${y}" width="${goalDepth}" height="${h}" fill="url(#net-pat)" stroke="${lineStroke}" stroke-width="${strokeW * 0.85}" />`;
  };

  container.innerHTML = `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" class="pitch-svg" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="turf-bg" cx="50%" cy="48%" r="76%">
          <stop offset="0%" stop-color="#2f853c" />
          <stop offset="56%" stop-color="#246c30" />
          <stop offset="100%" stop-color="#14401c" />
        </radialGradient>
        <pattern id="net-pat" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M 6 0 L 0 0 0 6" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="0.7" />
        </pattern>
      </defs>

      <!-- Full-bleed grass -->
      <rect x="0" y="0" width="${width}" height="${height}" fill="url(#turf-bg)" />

      <!-- Mowing stripes -->
      ${stripes}

      <!-- Outer apron shadow -->
      <rect x="${originX - 8}" y="${originY - 8}" width="${drawW + 16}" height="${drawH + 16}" rx="6" fill="rgba(12, 46, 20, 0.30)" />

      <!-- Tramlines -->
      <line x1="${tramLA.x}" y1="${tramLA.y}" x2="${tramLB.x}" y2="${tramLB.y}" stroke="${subtleLine}" stroke-width="1" stroke-dasharray="5 6" />
      <line x1="${tramRA.x}" y1="${tramRA.y}" x2="${tramRB.x}" y2="${tramRB.y}" stroke="${subtleLine}" stroke-width="1" stroke-dasharray="5 6" />

      <!-- Halfway line & center circle -->
      <line x1="${midA.x}" y1="${midA.y}" x2="${midB.x}" y2="${midB.y}" stroke="${lineStroke}" stroke-width="${strokeW}" />
      <ellipse cx="${center.x}" cy="${center.y}" rx="${cRx}" ry="${cRy}" fill="none" stroke="${lineStroke}" stroke-width="${strokeW}" />
      <circle cx="${center.x}" cy="${center.y}" r="${strokeW * 1.8}" fill="${lineStroke}" />

      <!-- Home & Away penalty and goal areas -->
      ${normRect(0, 0.17, 0.20, 0.83, `fill="none" stroke="${lineStroke}" stroke-width="${strokeW}"`)}
      ${normRect(0, 0.32, 0.085, 0.68, `fill="none" stroke="${lineStroke}" stroke-width="${strokeW}"`)}
      ${normRect(0.80, 0.17, 1, 0.83, `fill="none" stroke="${lineStroke}" stroke-width="${strokeW}"`)}
      ${normRect(0.915, 0.32, 1, 0.68, `fill="none" stroke="${lineStroke}" stroke-width="${strokeW}"`)}

      <!-- Penalty spots -->
      <circle cx="${spotHome.x}" cy="${spotHome.y}" r="${strokeW * 1.5}" fill="${lineStroke}" />
      <circle cx="${spotAway.x}" cy="${spotAway.y}" r="${strokeW * 1.5}" fill="${lineStroke}" />

      <!-- Touchlines -->
      <rect x="${originX}" y="${originY}" width="${drawW}" height="${drawH}" fill="none" stroke="${lineStroke}" stroke-width="${strokeW}" />

      <!-- Goals -->
      ${goalRect(goalHomeA, goalHomeB, true)}
      ${goalRect(goalAwayA, goalAwayB, false)}

      <!-- Subtle attack direction label -->
      <text x="${originX + drawW / 2}" y="${originY - 12}" fill="rgba(255,255,255,0.34)" font-family="Barlow Condensed, sans-serif" font-size="10.5" font-weight="700" letter-spacing="1.4" text-anchor="middle">
        ${isPortrait ? 'ATAQUE TERRASSA ↑  •  F7 (40×60m)' : 'TERRASSA F7  •  60 × 40 m  →'}
      </text>
    </svg>
  `;
}
