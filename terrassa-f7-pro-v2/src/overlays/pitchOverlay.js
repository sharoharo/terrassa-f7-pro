/**
 * z-4: Overlays tácticos Canvas 2D desacoplados y adaptativos (portrait & landscape).
 *   - Carriles (5 carriles longitudinales + 3 zonas de progresión)
 *   - Presión (anillos de acoso dinámicos + sombras de pase desde Terrassa)
 *   - Red (polígono convexo + malla de distancias en metros sin solapamientos)
 *   - Momento táctico activo (ABP / SAL / ATA / T-OF / DEF / T-DF)
 */

import { TACTICAL_MOMENTS } from '../data/defaults.js';

export function renderPitchOverlays(canvas, state, board, metrics, zonePreview = null, motionFrame = null) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const { width, height } = metrics;
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const { lanes, press, block, activeMoment } = state.overlays;
  const zones = Array.isArray(board.zones) ? board.zones : [];
  if (!lanes && !press && !block && !activeMoment && !zones.length && !zonePreview && !motionFrame) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(metrics.originX, metrics.originY, metrics.drawW, metrics.drawH);
  ctx.clip();

  if (lanes) drawLanes(ctx, metrics);
  if (activeMoment) drawMomentZone(ctx, activeMoment, metrics, lanes);
  if (zones.length || zonePreview) {
    drawTacticalZones(ctx, zonePreview ? [...zones, zonePreview] : zones, metrics);
  }
  let pressPill = null;
  if (press) pressPill = drawPressing(ctx, board, metrics);
  if (block) drawBlockNet(ctx, board, metrics, state.match.homeColor, pressPill);
  if (motionFrame) {
    drawMotionTrails(ctx, motionFrame, metrics, state.match.homeColor || '#d91b24', state.match.rival?.color || '#0ea5e9');
  }

  ctx.restore();
}

function drawMotionTrails(ctx, motionFrame, metrics, homeColor, awayColor) {
  const drawRibbon = (trail, hex, maxWidth, maxAlpha) => {
    if (!Array.isArray(trail) || trail.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < trail.length - 1; i += 1) {
      const a = metrics.pitchToScreen(trail[i].x, trail[i].y);
      const b = metrics.pitchToScreen(trail[i + 1].x, trail[i + 1].y);
      const ratio = 1 - i / (trail.length - 1);
      ctx.strokeStyle = hexRgba(hex, maxAlpha * ratio * ratio);
      ctx.lineWidth = Math.max(1.5, maxWidth * ratio);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  };

  const trailScale = Math.max(0.62, Math.min(1.12, (metrics.drawW || 420) / 460));
  if (motionFrame.away) {
    motionFrame.away.forEach((m) => {
      if (m.trail?.length >= 2) drawRibbon(m.trail, awayColor, 6.5 * trailScale, 0.34);
    });
  }
  if (motionFrame.home) {
    motionFrame.home.forEach((m) => {
      if (m.trail?.length >= 2) drawRibbon(m.trail, homeColor, 9 * trailScale, 0.46);
    });
  }
  if (motionFrame.ball?.trail?.length >= 2) {
    drawRibbon(motionFrame.ball.trail, '#facc15', 6.8 * trailScale, 0.56);
    drawRibbon(motionFrame.ball.trail, '#ffffff', 3.2 * trailScale, 0.72);
  }
}

function drawTacticalZones(ctx, zones, metrics) {
  zones.forEach((z) => {
    const a = metrics.pitchToScreen(z.x0, z.y0);
    const b = metrics.pitchToScreen(z.x1, z.y1);
    const rx = Math.min(a.x, b.x);
    const ry = Math.min(a.y, b.y);
    const rw = Math.abs(b.x - a.x);
    const rh = Math.abs(b.y - a.y);
    if (rw < 6 || rh < 6) return;
    const color = z.color || '#22c55e';

    ctx.save();
    ctx.fillStyle = hexRgba(color, 0.16);
    ctx.strokeStyle = hexRgba(color, 0.78);
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 4]);
    if (z.shape === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(rx + rw / 2, ry + rh / 2, rw / 2, rh / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      roundRect(ctx, rx, ry, rw, rh, 10);
      ctx.fill();
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (z.label) {
      const labelPad = metrics.isCompact ? 34 : 38;
      const lx =
        z.y0 < 0.14 && rw > 54
          ? Math.min(rx + rw - 24, Math.max(rx + rw * 0.62, metrics.originX + labelPad))
          : rx + rw / 2;
      const ly = Math.max(metrics.originY + 12, ry + 11);
      miniPill(ctx, lx, ly, z.label, 'rgba(10, 16, 24, 0.88)', '#fef08a');
    }
    ctx.restore();
  });
}

function drawLanes(ctx, metrics) {
  const lanes = [
    { y0: 0,    y1: 0.18, label: 'EXT IZQ', color: 'rgba(56, 189, 248, 0.08)' },
    { y0: 0.18, y1: 0.37, label: 'INT IZQ', color: 'rgba(255, 255, 255, 0.03)' },
    { y0: 0.37, y1: 0.63, label: 'CENTRAL', color: 'rgba(250, 204, 21, 0.08)' },
    { y0: 0.63, y1: 0.82, label: 'INT DER', color: 'rgba(255, 255, 255, 0.03)' },
    { y0: 0.82, y1: 1,    label: 'EXT DER', color: 'rgba(56, 189, 248, 0.08)' },
  ];

  ctx.save();
  lanes.forEach((l) => {
    const a = metrics.pitchToScreen(0, l.y0);
    const b = metrics.pitchToScreen(1, l.y1);
    const rx = Math.min(a.x, b.x);
    const ry = Math.min(a.y, b.y);
    ctx.fillStyle = l.color;
    ctx.fillRect(rx, ry, Math.abs(b.x - a.x), Math.abs(b.y - a.y));

    if (l.y0 > 0) {
      const l1 = metrics.pitchToScreen(0, l.y0);
      const l2 = metrics.pitchToScreen(1, l.y0);
      ctx.strokeStyle = 'rgba(255,255,255,0.32)';
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(l1.x, l1.y);
      ctx.lineTo(l2.x, l2.y);
      ctx.stroke();
    }

    ctx.setLineDash([]);
    ctx.font = '700 9.5px "Barlow Condensed", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    const lp = metrics.pitchToScreen(metrics.isPortrait ? 0.96 : 0.02, (l.y0 + l.y1) / 2);
    ctx.textAlign = metrics.isPortrait ? 'center' : 'left';
    ctx.fillText(l.label, lp.x, lp.y + (metrics.isPortrait ? 2 : -2));
  });

  // 3 tactical progression zones
  [0.333, 0.666].forEach((nx) => {
    const z1 = metrics.pitchToScreen(nx, 0);
    const z2 = metrics.pitchToScreen(nx, 1);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.48)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(z1.x, z1.y);
    ctx.lineTo(z2.x, z2.y);
    ctx.stroke();
  });
  ctx.restore();
}

function drawMomentZone(ctx, momentId, metrics, lanesOn) {
  const m = TACTICAL_MOMENTS.find((item) => item.id === momentId);
  if (!m) return;
  const a = metrics.pitchToScreen(m.zone.x0, m.zone.y0);
  const b = metrics.pitchToScreen(m.zone.x1, m.zone.y1);
  const rx = Math.min(a.x, b.x);
  const ry = Math.min(a.y, b.y);
  const rw = Math.abs(b.x - a.x);
  const rh = Math.abs(b.y - a.y);

  ctx.save();
  ctx.fillStyle = hexRgba(m.color, 0.08);
  ctx.strokeStyle = hexRgba(m.color, 0.52);
  ctx.lineWidth = 1.8;
  ctx.setLineDash([7, 5]);
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeRect(rx, ry, rw, rh);
  ctx.setLineDash([]);

  const text = `${m.label} · ${m.name}`;
  ctx.font = '700 9.5px "Inter", sans-serif';
  const tw = ctx.measureText(text).width + 16;
  const tx = metrics.isPortrait ? rx + rw - tw - 6 : rx + 6;
  const ty = metrics.isPortrait ? ry + rh - 22 : ry + (lanesOn ? 22 : 6);
  ctx.fillStyle = 'rgba(10, 16, 24, 0.54)';
  roundRect(ctx, tx, ty, tw, 17, 5);
  ctx.fill();
  ctx.fillStyle = m.color;
  ctx.beginPath();
  ctx.arc(tx + 7, ty + 8.5, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(248, 250, 252, 0.84)';
  ctx.textAlign = 'left';
  ctx.fillText(text, tx + 13, ty + 11.5);
  ctx.restore();
}

function drawPressing(ctx, board, metrics) {
  const ball = board.ball || { x: 0.5, y: 0.5 };
  const bp = metrics.pitchToScreen(ball.x, ball.y);
  const unit = Math.min(metrics.drawW, metrics.drawH);
  const rIn = Math.max(30, unit * 0.13);
  const rOut = Math.max(62, unit * 0.27);

  ctx.save();
  const grad = ctx.createRadialGradient(bp.x, bp.y, rIn * 0.2, bp.x, bp.y, rOut);
  grad.addColorStop(0, 'rgba(239, 68, 68, 0.34)');
  grad.addColorStop(0.6, 'rgba(249, 115, 22, 0.14)');
  grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(bp.x, bp.y, rOut, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(239, 68, 68, 0.74)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(bp.x, bp.y, rIn, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const closest = (board.homeTokens || [])
    .filter((t) => t.slot !== 'P')
    .map((t) => ({ t, d: metrics.distanceMeters(t, ball) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 2);

  closest.forEach(({ t, d }) => {
    const pt = metrics.pitchToScreen(t.x, t.y);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(bp.x, bp.y);
    ctx.stroke();
    miniPill(ctx, (pt.x + bp.x) / 2, (pt.y + bp.y) / 2, `${d.toFixed(1)}m`, '#facc15', '#0f172a');
  });
  const pressPill = { x: metrics.originX + 36, y: metrics.originY + 14 };
  miniPill(ctx, pressPill.x, pressPill.y, 'PRESIÓN', '#ef4444', '#ffffff');
  ctx.restore();
  return pressPill;
}

function drawBlockNet(ctx, board, metrics, homeColor = '#d91b24', pressPill = null) {
  const out = (board.homeTokens || []).filter((t) => t.slot !== 'P');
  if (out.length < 3) return;
  const pts = out.map((t) => ({ t, ...metrics.pitchToScreen(t.x, t.y) }));
  const hull = convexHull(pts);

  ctx.save();
  if (hull.length >= 3) {
    ctx.fillStyle = hexRgba(homeColor, 0.14);
    ctx.strokeStyle = 'rgba(255,255,255,0.52)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    hull.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const placed = [];
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const dm = metrics.distanceMeters(pts[i].t, pts[j].t);
      if (dm <= 26) {
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[j].x, pts[j].y);
        ctx.stroke();
        if (dm <= 21) {
          const mx = (pts[i].x + pts[j].x) / 2;
          const my = (pts[i].y + pts[j].y) / 2;
          if (!placed.some((p) => Math.hypot(p.x - mx, p.y - my) < 28)) {
            placed.push({ x: mx, y: my });
            ctx.setLineDash([]);
            miniPill(ctx, mx, my, `${dm.toFixed(0)}m`, 'rgba(12,18,28,0.82)', '#f8fafc');
            ctx.setLineDash([4, 4]);
          }
        }
      }
    }
  }
  ctx.setLineDash([]);

  const depth = (Math.max(...out.map((t) => t.x)) - Math.min(...out.map((t) => t.x))) * 60;
  const width = (Math.max(...out.map((t) => t.y)) - Math.min(...out.map((t) => t.y))) * 40;
  const pillX = metrics.originX + 60;
  const pillY = metrics.originY + metrics.drawH - 14;
  miniPill(ctx, pillX, pillY, `BLOQUE ${depth.toFixed(1)}×${width.toFixed(1)}m`, 'rgba(10,16,24,0.92)', '#f8fafc');
  ctx.restore();
}

function miniPill(ctx, x, y, text, bg, fg) {
  ctx.save();
  ctx.font = '700 9.5px "Inter", sans-serif';
  const w = ctx.measureText(text).width + 9;
  ctx.fillStyle = bg;
  roundRect(ctx, x - w / 2, y - 7.5, w, 15, 4);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function convexHull(points) {
  const s = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo = [];
  for (const p of s) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
    lo.push(p);
  }
  const hi = [];
  for (let i = s.length - 1; i >= 0; i--) {
    const p = s[i];
    while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop();
    hi.push(p);
  }
  hi.pop();
  lo.pop();
  return lo.concat(hi);
}

function hexRgba(hex, alpha) {
  const c = String(hex || '#ffffff').replace('#', '');
  const full = c.length === 3 ? c.split('').map((ch) => ch + ch).join('') : c;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
