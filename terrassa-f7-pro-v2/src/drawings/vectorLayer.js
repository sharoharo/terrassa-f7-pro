/**
 * z-8: Capa SVG de trazos y flechas vectoriales editables por nodos.
 * Cada objeto: { id, type: 'line'|'curve'|'dashed'|'freehand', start, control, end, points, color, width, dash, arrowHead }.
 * Al seleccionar un trazo muestra nodos editables: inicio, control (comba), fin y arrastre del cuerpo.
 */

export const DRAW_TOOLS = new Set(['line', 'curve', 'dashed', 'freehand']);

export function isDrawTool(toolId) {
  return DRAW_TOOLS.has(toolId);
}

export function getDefaultControl(p0, p1) {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const bend = Math.min(0.11, Math.max(0.04, len * 0.24));
  return {
    x: (p0.x + p1.x) / 2 + nx * bend,
    y: (p0.y + p1.y) / 2 + ny * bend,
  };
}

export function getVectorAnchorScreen(vector, metrics) {
  if (!vector) return { x: metrics.width / 2, y: metrics.height / 2 };
  if (vector.type === 'freehand' && vector.points?.length) {
    const mid = vector.points[Math.floor(vector.points.length / 2)];
    return metrics.pitchToScreen(mid.x, mid.y);
  }
  const s = metrics.pitchToScreen(vector.start.x, vector.start.y);
  const e = metrics.pitchToScreen(vector.end.x, vector.end.y);
  if (vector.control) {
    const c = metrics.pitchToScreen(vector.control.x, vector.control.y);
    return {
      x: 0.25 * s.x + 0.5 * c.x + 0.25 * e.x,
      y: 0.25 * s.y + 0.5 * c.y + 0.25 * e.y,
    };
  }
  return { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 };
}

export function renderVectorLayer(svg, board, metrics, selectedVectorId = null, preview = null, activeTool = 'move', options = {}) {
  const { width, height } = metrics;
  const explainMode = Boolean(options.explainMode);
  const explainLocked = Boolean(options.explainLocked);
  const screenLocked = Boolean(options.screenLocked);
  const locked = screenLocked || (explainMode && explainLocked);
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.classList.toggle('is-drawing', !locked && (isDrawTool(activeTool) || ['ball', 'rival', 'cone', 'zone'].includes(activeTool)));

  const vectors = [...(board.vectors || [])];
  if (preview) vectors.push(preview);

  const widthScale = Math.max(0.74, Math.min(1.08, (metrics.drawW || 420) / 450));
  const markerDim = Number(((explainMode ? 11 : 9.6) * widthScale).toFixed(1));
  const uniqueColors = [...new Set(vectors.map((v) => v.color || '#facc15'))];
  const defs = uniqueColors
    .map((hex) => {
      const id = markerId(hex);
      return `
        <marker id="${id}" markerWidth="${markerDim}" markerHeight="${markerDim}" refX="7.4" refY="3.5" orient="auto" markerUnits="strokeWidth">
          <path d="M 0 0.6 L 8.2 3.5 L 0 6.4 Z" fill="${hex}" />
        </marker>
      `;
    })
    .join('');

  let shapes = '';
  let handles = '';

  vectors.forEach((v) => {
    const isSel = !explainMode && v.id === selectedVectorId;
    const color = v.color || '#facc15';
    const baseW = (Number(v.width) || 3.2) * widthScale;
    const w = explainMode ? baseW * 1.48 : baseW;
    const dashAttr = v.dash || v.type === 'dashed' ? (explainMode ? 'stroke-dasharray="11 7"' : 'stroke-dasharray="8 6"') : '';
    const hasArrow = v.arrowHead !== false && v.type !== 'freehand';
    const markerAttr = hasArrow ? `marker-end="url(#${markerId(color)})" marker-start="none"` : 'marker-end="none" marker-start="none"';
    const pathD = buildPathD(v, metrics);
    if (!pathD) return;

    // Selection halo
    if (isSel) {
      shapes += `<path d="${pathD}" fill="none" stroke="rgba(250, 204, 21, 0.38)" stroke-width="${w + 10}" stroke-linecap="round" stroke-linejoin="round" marker-end="none" marker-start="none" />`;
    }

    // High-contrast dark outline (extra strong in Explanation Mode for 2-3m legibility)
    shapes += `<path d="${pathD}" fill="none" stroke="${explainMode ? 'rgba(0,0,0,0.68)' : 'rgba(0,0,0,0.36)'}" stroke-width="${w + (explainMode ? 3.6 : 1.9)}" stroke-linecap="round" stroke-linejoin="round" ${dashAttr} marker-end="none" marker-start="none" />`;

    // Main vector stroke
    shapes += `<path d="${pathD}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${dashAttr} ${markerAttr} />`;

    // Wide invisible hit target for easy touch selection & body drag (disabled when locked or in Explanation Mode)
    if (!explainMode && !locked && v.id && v.id !== '__preview__') {
      shapes += `<path class="vec-hit" data-vector-id="${v.id}" data-vector-body="${v.id}" d="${pathD}" fill="none" stroke="transparent" stroke-width="22" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: ${activeTool === 'move' ? 'stroke' : 'none'}; cursor: grab;" />`;
    }

    // Editable node handles when selected (never shown in Explanation Mode)
    if (isSel && v.type !== 'freehand' && v.start && v.end) {
      const sPt = metrics.pitchToScreen(v.start.x, v.start.y);
      const ePt = metrics.pitchToScreen(v.end.x, v.end.y);
      const ctrlNorm = v.control || {
        x: (v.start.x + v.end.x) / 2,
        y: (v.start.y + v.end.y) / 2,
      };
      const cPt = metrics.pitchToScreen(ctrlNorm.x, ctrlNorm.y);

      handles += `
        <line x1="${sPt.x}" y1="${sPt.y}" x2="${cPt.x}" y2="${cPt.y}" stroke="rgba(255,255,255,0.45)" stroke-width="1.2" stroke-dasharray="3 3" pointer-events="none" />
        <line x1="${cPt.x}" y1="${cPt.y}" x2="${ePt.x}" y2="${ePt.y}" stroke="rgba(255,255,255,0.45)" stroke-width="1.2" stroke-dasharray="3 3" pointer-events="none" />
        <circle class="vec-node vec-node-start" data-vector-id="${v.id}" data-node="start" cx="${sPt.x}" cy="${sPt.y}" r="8" />
        <circle class="vec-node vec-node-control" data-vector-id="${v.id}" data-node="control" cx="${cPt.x}" cy="${cPt.y}" r="7.5" />
        <circle class="vec-node vec-node-end" data-vector-id="${v.id}" data-node="end" cx="${ePt.x}" cy="${ePt.y}" r="8.5" />
      `;
    }
  });

  const zoomClipDef =
    metrics.pitchZoom !== 'full'
      ? `<clipPath id="vec-pitch-clip"><rect x="${metrics.originX - 10}" y="${metrics.originY - 12}" width="${metrics.drawW + 20}" height="${metrics.drawH + 24}" /></clipPath>`
      : '';
  const clipAttr = metrics.pitchZoom !== 'full' ? ' clip-path="url(#vec-pitch-clip)"' : '';
  const reveal = options.vectorReveal !== undefined ? Math.max(0, Math.min(1, Number(options.vectorReveal))) : 1;
  const opacityAttr = reveal < 0.995 ? ` opacity="${(0.2 + 0.8 * reveal).toFixed(2)}"` : '';
  svg.innerHTML = `<defs>${defs}${zoomClipDef}</defs><g${clipAttr}${opacityAttr}>${shapes}</g><g class="vec-handles">${handles}</g>`;
}

function buildPathD(v, metrics) {
  if (v.type === 'freehand' && Array.isArray(v.points) && v.points.length >= 2) {
    return v.points
      .map((pt, i) => {
        const sp = metrics.pitchToScreen(pt.x, pt.y);
        return `${i === 0 ? 'M' : 'L'} ${sp.x.toFixed(1)} ${sp.y.toFixed(1)}`;
      })
      .join(' ');
  }
  if (!v.start || !v.end) return '';
  const s = metrics.pitchToScreen(v.start.x, v.start.y);
  const e = metrics.pitchToScreen(v.end.x, v.end.y);
  if (v.control) {
    const c = metrics.pitchToScreen(v.control.x, v.control.y);
    return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} Q ${c.x.toFixed(1)} ${c.y.toFixed(1)} ${e.x.toFixed(1)} ${e.y.toFixed(1)}`;
  }
  return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} L ${e.x.toFixed(1)} ${e.y.toFixed(1)}`;
}

function markerId(hex) {
  return `vec-arr-${String(hex || '#facc15').replace(/[^a-zA-Z0-9]/g, '')}`;
}
