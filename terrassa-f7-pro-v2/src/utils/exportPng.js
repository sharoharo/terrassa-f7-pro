/**
 * Exportación a PNG de alta resolución (2x) respetando la orientación activa
 * (portrait vertical o landscape horizontal), overlays y trazos vectoriales editables.
 */

import { renderPitchOverlays } from '../overlays/pitchOverlay.js';

export async function exportBoardToPNG(store, metrics) {
  const { state } = store;
  const board = store.getActiveBoard();
  const scores = store.getTotalScores();
  const scale = 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(metrics.width * scale);
  canvas.height = Math.round(metrics.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  const pitchSvg = document.querySelector('#pitch-layer svg');
  if (pitchSvg) {
    await drawSvg(ctx, pitchSvg, metrics.width, metrics.height);
  }

  const ovCanvas = document.createElement('canvas');
  renderPitchOverlays(ovCanvas, state, board, metrics);
  ctx.drawImage(ovCanvas, 0, 0, metrics.width, metrics.height);

  // Vectors
  (board.vectors || []).forEach((v) => {
    const color = v.color || '#facc15';
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = v.width || 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (v.dash || v.type === 'dashed') ctx.setLineDash([9, 7]);

    if (v.type === 'freehand' && v.points?.length >= 2) {
      ctx.beginPath();
      v.points.forEach((pt, i) => {
        const sp = metrics.pitchToScreen(pt.x, pt.y);
        if (i === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      });
      ctx.stroke();
    } else if (v.start && v.end) {
      const s = metrics.pitchToScreen(v.start.x, v.start.y);
      const e = metrics.pitchToScreen(v.end.x, v.end.y);
      let angle = Math.atan2(e.y - s.y, e.x - s.x);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      if (v.control) {
        const c = metrics.pitchToScreen(v.control.x, v.control.y);
        ctx.quadraticCurveTo(c.x, c.y, e.x, e.y);
        angle = Math.atan2(e.y - c.y, e.x - c.x);
      } else {
        ctx.lineTo(e.x, e.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      if (v.arrowHead !== false) {
        const h = 11;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x - h * Math.cos(angle - 0.42), e.y - h * Math.sin(angle - 0.42));
        ctx.lineTo(e.x - h * Math.cos(angle + 0.42), e.y - h * Math.sin(angle + 0.42));
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  });

  // Tokens
  const unit = Math.min(metrics.drawW, metrics.drawH);
  const r = Math.max(15, Math.min(22, unit * 0.048));
  const threats = state.match.rival.threats || [];

  const drawDisc = (t, bg, label, isThreat = false) => {
    const sp = metrics.pitchToScreen(t.x, t.y);
    ctx.save();
    if (isThreat) {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(r * 0.72)}px "Barlow Condensed", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.slot || 'J', sp.x, sp.y + 0.5);
    if (label && state.overlays.names) {
      ctx.font = '700 10.5px "Inter", sans-serif';
      const w = ctx.measureText(label).width + 10;
      ctx.fillStyle = isThreat ? '#b91c1c' : 'rgba(10,16,24,0.8)';
      ctx.fillRect(sp.x - w / 2, sp.y + r + 3, w, 15);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, sp.x, sp.y + r + 10.5);
    }
    ctx.restore();
  };

  (board.homeTokens || []).forEach((t) => {
    const p = t.playerId ? state.match.players.find((pl) => pl.id === t.playerId) : null;
    drawDisc(t, state.match.homeColor, p?.name || '');
  });
  (board.awayTokens || []).forEach((t) => {
    const th = threats.find((item) => item.pieceId === t.id);
    drawDisc(t, state.match.rival.color, th?.tags?.slice(0, 2).join(' · ') || '', Boolean(th));
  });

  if (board.ball) {
    const sp = metrics.pitchToScreen(board.ball.x, board.ball.y);
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Header badge
  const banner = `${state.match.homeName} ${scores.home}–${scores.away} ${state.match.rival.name}  |  ${state.mode.toUpperCase()} (${board.formationId || 'F7'})`;
  ctx.save();
  ctx.font = '700 12.5px "Inter", sans-serif';
  const bw = ctx.measureText(banner).width + 26;
  ctx.fillStyle = 'rgba(10, 16, 24, 0.86)';
  ctx.fillRect((metrics.width - bw) / 2, 12, bw, 28);
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(banner, metrics.width / 2, 26);
  ctx.restore();

  const a = document.createElement('a');
  a.download = `terrassa-f7-v2-${state.mode}.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
}

function drawSvg(ctx, svgEl, w, h) {
  return new Promise((resolve) => {
    const str = new XMLSerializer().serializeToString(svgEl);
    const url = URL.createObjectURL(new Blob([str], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    img.src = url;
  });
}
