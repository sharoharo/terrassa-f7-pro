/**
 * Generador 100 % offline de vídeo de presentación de alineación (Parte 1) — Terrassa F7 Pro.
 * Renderiza un intro vertical 9:16 (720×1280) estilo retransmisión TV con "llumetes" de estadio,
 * presentación secuencial de los 7 titulares con foco de luz y ficha inferior,
 * banquillo final y audio sintetizado opcional (Web Audio API, sin archivos MP3 externos).
 * Exporta vídeo real (.mp4 en Safari/iPadOS o .webm en Chrome/Android/Edge) vía MediaRecorder.
 */

const REVEAL_ORDER = { P: 0, C: 1, DI: 2, DD: 3, EI: 4, ED: 5, DC: 6 };

const POS_LABELS = {
  P: 'PORTERO',
  C: 'CENTRAL',
  DI: 'LATERAL IZQ.',
  DD: 'LATERAL DER.',
  EI: 'EXTREMO IZQ.',
  ED: 'EXTREMO DER.',
  DC: 'DELANTERO',
};

const SKILL_LABEL_SHORT = {
  ritmo: 'RIT',
  gol: 'GOL',
  defensa: 'DEF',
  pase: 'PAS',
  unoVsUno: '1v1',
  balonParado: 'ABP',
};

// Deterministic ambient stadium light particles ("llumetes")
const PARTICLES = Array.from({ length: 34 }, (_, i) => ({
  x: ((i * 73) % 100) / 100,
  y: ((i * 41 + 17) % 100) / 100,
  r: 1.5 + (i % 4) * 1.1,
  speed: 0.025 + (i % 5) * 0.008,
  phase: i * 0.9,
  gold: i % 3 !== 0,
}));

export function getVideoTiming(startersCount = 7, showBench = true) {
  const introEnd = 2.2;
  const pitchEnd = 3.2;
  const perPlayer = 1.32;
  const revealEnd = pitchEnd + Math.max(1, startersCount) * perPlayer;
  const outroDur = showBench ? 3.0 : 2.1;
  return {
    introEnd,
    pitchEnd,
    perPlayer,
    revealEnd,
    totalSec: Math.round((revealEnd + outroDur) * 10) / 10,
  };
}

function topSkillsLabel(player) {
  const sk = player?.skills || {};
  const entries = Object.entries(sk)
    .map(([k, v]) => [SKILL_LABEL_SHORT[k] || k.toUpperCase(), Number(v) || 0])
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2);
  if (!entries.length) return '';
  return entries.map(([k, v]) => `${k} ${v}/5`).join(' · ');
}

/**
 * Construye y valida el payload a partir de la alineación configurada en `part1`.
 */
export function buildPart1VideoPayload(store, { motto = '¡VAMOS TERRASSA!', showBench = true } = {}) {
  const { match } = store.state;
  const part1 = match.parts?.part1;
  const tokens = part1?.homeTokens || [];
  const players = match.players || [];

  const starters = tokens
    .map((tok) => {
      const p = tok.playerId ? players.find((pl) => pl.id === tok.playerId) : null;
      if (!p) return null;
      return {
        tokenId: tok.id,
        slot: tok.slot || p.primaryPos || 'C',
        posLabel: POS_LABELS[tok.slot] || tok.slot || 'JUGADOR',
        x: Number.isFinite(tok.x) ? tok.x : 0.5,
        y: Number.isFinite(tok.y) ? tok.y : 0.5,
        playerId: p.id,
        name: p.name || 'Jugador',
        dorsal: p.dorsal ?? p.number ?? '?',
        skillsText: topSkillsLabel(p),
      };
    })
    .filter(Boolean)
    .sort((a, b) => (REVEAL_ORDER[a.slot] ?? 9) - (REVEAL_ORDER[b.slot] ?? 9));

  const starterIds = new Set(starters.map((s) => s.playerId));
  const bench = players
    .filter((p) => !starterIds.has(p.id) && p.available !== false && p.status !== 'injured' && p.status !== 'red_card')
    .map((p) => ({
      name: p.name || 'Suplente',
      dorsal: p.dorsal ?? p.number ?? '?',
      pos: p.primaryPos || p.primarySlot || 'J',
    }));

  const count = starters.length;
  return {
    ok: count >= 7,
    count,
    missingCount: Math.max(0, 7 - count),
    formationId: part1?.formationId || '3-3',
    homeName: (match.homeName || 'TERRASSA').toUpperCase(),
    rivalName: (match.rival?.name || 'RIVAL').toUpperCase(),
    homeColor: match.homeColor || '#d91b24',
    rivalColor: match.rival?.color || '#0ea5e9',
    date: match.date || new Date().toISOString().slice(0, 10),
    motto: String(motto || '¡VAMOS TERRASSA!').trim() || '¡VAMOS TERRASSA!',
    showBench: Boolean(showBench),
    starters,
    bench,
  };
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
}

function easeOutBack(x) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = Math.max(0, Math.min(1, x));
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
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

function hexToRgba(hex, alpha) {
  const h = String(hex || '#d91b24').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return `rgba(217,27,36,${alpha})`;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * Dibuja un fotograma exacto (0..totalSec) del vídeo de presentación en Canvas 2D.
 */
export function drawIntroFrame(ctx, W, H, tSec, payload) {
  const timing = getVideoTiming(payload.starters.length, payload.showBench);
  const t = Math.max(0, Math.min(timing.totalSec, tSec));
  const homeCol = payload.homeColor || '#d91b24';
  const awayCol = payload.rivalColor || '#0ea5e9';
  const scale = W / 720;

  ctx.save();
  // 1. Nocturnal stadium backdrop
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.42, W * 0.08, W * 0.5, H * 0.5, H * 0.78);
  bg.addColorStop(0, '#144d24');
  bg.addColorStop(0.55, '#0b2914');
  bg.addColorStop(1, '#040c07');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 2. Sweeping stadium floodlights ("llumetes")
  const drawBeam = (ox, oy, targetX, targetY, color, alpha) => {
    const spread = W * 0.24;
    const grad = ctx.createLinearGradient(ox, oy, targetX, targetY);
    grad.addColorStop(0, hexToRgba(color, alpha));
    grad.addColorStop(1, hexToRgba(color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(targetX - spread, targetY);
    ctx.lineTo(targetX + spread, targetY);
    ctx.closePath();
    ctx.fill();
  };
  const sweepA = W * (0.28 + 0.18 * Math.sin(t * 0.9));
  const sweepB = W * (0.72 + 0.18 * Math.cos(t * 0.8));
  drawBeam(W * 0.06, -H * 0.04, sweepA, H * 0.78, '#facc15', 0.14);
  drawBeam(W * 0.94, -H * 0.04, sweepB, H * 0.78, homeCol, 0.16);
  drawBeam(W * 0.5, -H * 0.06, W * 0.5, H * 0.65, '#fef08a', 0.07);

  // Rising ambient light sparkles
  PARTICLES.forEach((pt) => {
    const py = ((pt.y - t * pt.speed) % 1 + 1) % 1;
    const px = pt.x + Math.sin(t * 1.1 + pt.phase) * 0.025;
    const pulse = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.6 + pt.phase));
    ctx.fillStyle = pt.gold ? `rgba(250,204,21,${pulse * 0.55})` : `rgba(255,255,255,${pulse * 0.35})`;
    ctx.beginPath();
    ctx.arc(px * W, py * H, pt.r * scale, 0, Math.PI * 2);
    ctx.fill();
  });

  // 3. Pitch frame coordinates (vertical F7 pitch)
  const pW = W * 0.84;
  const pH = pW * 1.38;
  const pX = (W - pW) / 2;
  const pY = H * 0.135;

  const pitchAlpha =
    t < timing.introEnd - 0.3
      ? 0.08
      : t < timing.pitchEnd
        ? 0.08 + 0.92 * easeOutCubic((t - (timing.introEnd - 0.3)) / 1.1)
        : 1;

  // Map normalized (x:0 home goal bottom -> 1 away goal top, y:0 left -> 1 right)
  const toScreen = (nx, ny) => ({
    x: pX + ny * pW,
    y: pY + (1 - nx) * pH,
  });

  // Draw illuminated vertical F7 pitch
  ctx.save();
  ctx.globalAlpha = pitchAlpha;

  // Turf stripes inside pitch
  roundRect(ctx, pX, pY, pW, pH, 14 * scale);
  ctx.fillStyle = 'rgba(19, 86, 38, 0.72)';
  ctx.fill();
  ctx.clip();
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    if (i % 2 === 1) {
      ctx.fillStyle = 'rgba(255,255,255,0.042)';
      ctx.fillRect(pX, pY + (pH / stripes) * i, pW, pH / stripes);
    }
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = pitchAlpha;
  ctx.strokeStyle = 'rgba(255,255,255,0.78)';
  ctx.lineWidth = 2.6 * scale;
  roundRect(ctx, pX, pY, pW, pH, 14 * scale);
  ctx.stroke();

  // Halfway line & center circle
  const midL = toScreen(0.5, 0);
  const midR = toScreen(0.5, 1);
  ctx.beginPath();
  ctx.moveTo(midL.x, midL.y);
  ctx.lineTo(midR.x, midR.y);
  ctx.stroke();

  const center = toScreen(0.5, 0.5);
  ctx.beginPath();
  ctx.ellipse(center.x, center.y, pW * 0.16, pH * 0.11, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(center.x, center.y, 4 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes
  const box = (x0, y0, x1, y1) => {
    const a = toScreen(x0, y0);
    const b = toScreen(x1, y1);
    ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  };
  box(0, 0.17, 0.2, 0.83);
  box(0, 0.32, 0.085, 0.68);
  box(0.8, 0.17, 1, 0.83);
  box(0.915, 0.32, 1, 0.68);
  ctx.restore();

  // 4. Phase 1: Broadcast Intro Card (0 .. introEnd)
  if (t < timing.introEnd + 0.45) {
    const fadeIn = easeOutCubic(t / 0.65);
    const fadeOut = t > timing.introEnd - 0.35 ? 1 - easeOutCubic((t - (timing.introEnd - 0.35)) / 0.75) : 1;
    const alpha = Math.max(0, Math.min(1, fadeIn * fadeOut));
    const lift = (1 - fadeIn) * 34 * scale;

    ctx.save();
    ctx.globalAlpha = alpha;
    // Center glass card
    const cW = W * 0.86;
    const cH = H * 0.40;
    const cX = (W - cW) / 2;
    const cY = H * 0.28 + lift;
    roundRect(ctx, cX, cY, cW, cH, 26 * scale);
    ctx.fillStyle = 'rgba(6, 15, 10, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 3 * scale;
    ctx.stroke();

    // Live pill
    const pillW = 240 * scale;
    roundRect(ctx, W / 2 - pillW / 2, cY + 28 * scale, pillW, 34 * scale, 17 * scale);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = `900 ${Math.round(18 * scale)}px "Barlow Condensed", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('● ALINEACIÓN · PARTE 1', W / 2, cY + 45 * scale);

    // Team shields
    const drawShield = (sx, sy, color, name) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(sx, sy, 52 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4 * scale;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(34 * scale)}px "Barlow Condensed", sans-serif`;
      ctx.fillText(name.slice(0, 3), sx, sy + 2 * scale);
      ctx.font = `800 ${Math.round(25 * scale)}px "Barlow Condensed", sans-serif`;
      ctx.fillText(name.slice(0, 14), sx, sy + 82 * scale);
    };
    drawShield(W * 0.29, cY + 178 * scale, homeCol, payload.homeName);
    drawShield(W * 0.71, cY + 178 * scale, awayCol, payload.rivalName);

    ctx.fillStyle = '#facc15';
    ctx.font = `900 ${Math.round(42 * scale)}px "Barlow Condensed", sans-serif`;
    ctx.fillText('VS', W / 2, cY + 180 * scale);

    // Date & Formation footer
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `700 ${Math.round(22 * scale)}px "Inter", sans-serif`;
    ctx.fillText(`${payload.date}  ·  SISTEMA ${payload.formationId}`, W / 2, cY + cH - 72 * scale);

    // Animated golden light bar
    const barW = cW * 0.72 * easeOutCubic((t - 0.25) / 0.8);
    ctx.fillStyle = '#facc15';
    roundRect(ctx, W / 2 - barW / 2, cY + cH - 38 * scale, barW, 5 * scale, 3 * scale);
    ctx.fill();
    ctx.restore();
  }

  // 5. Top slim broadcast header during pitch/reveal/finale
  if (t >= timing.introEnd) {
    const hAlpha = easeOutCubic((t - timing.introEnd) / 0.5);
    ctx.save();
    ctx.globalAlpha = hAlpha;
    const hW = W * 0.84;
    const hX = (W - hW) / 2;
    const hY = 38 * scale;
    roundRect(ctx, hX, hY, hW, 74 * scale, 18 * scale);
    ctx.fillStyle = 'rgba(7, 16, 12, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(250,204,21,0.55)';
    ctx.lineWidth = 2 * scale;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#facc15';
    ctx.font = `900 ${Math.round(18 * scale)}px "Barlow Condensed", sans-serif`;
    ctx.fillText(`ONCE INICIAL · PARTE 1 · ${payload.formationId}`, W / 2, hY + 24 * scale);

    ctx.fillStyle = '#f8fafc';
    ctx.font = `800 ${Math.round(26 * scale)}px "Barlow Condensed", sans-serif`;
    ctx.fillText(`${payload.homeName}  VS  ${payload.rivalName}`, W / 2, hY + 53 * scale);
    ctx.restore();
  }

  // 6. Sequential 7-player reveal + shimmering tactical connections in finale
  const activeIdx =
    t >= timing.pitchEnd && t < timing.revealEnd
      ? Math.floor((t - timing.pitchEnd) / timing.perPlayer)
      : -1;
  const isFinale = t >= timing.revealEnd;

  // Connecting shimmering lines on full XI finale
  if (isFinale && payload.starters.length >= 2) {
    const fAlpha = easeOutCubic((t - timing.revealEnd) / 0.8);
    ctx.save();
    ctx.globalAlpha = fAlpha * 0.42;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.2 * scale;
    ctx.setLineDash([8 * scale, 6 * scale]);
    for (let i = 0; i < payload.starters.length - 1; i++) {
      const a = toScreen(payload.starters[i].x, payload.starters[i].y);
      const b = toScreen(payload.starters[i + 1].x, payload.starters[i + 1].y);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Render revealed players
  payload.starters.forEach((st, idx) => {
    const startAt = timing.pitchEnd + idx * timing.perPlayer;
    if (t < startAt) return;
    const localT = t - startAt;
    const pop = easeOutBack(Math.min(1, localT / 0.42));
    const isSpotlight = idx === activeIdx;
    const pt = toScreen(st.x, st.y);
    const radius = (isSpotlight ? 38 : 30) * scale * pop;

    // Active spotlight cone from top of pitch
    if (isSpotlight) {
      const cone = ctx.createRadialGradient(pt.x, pt.y, 6 * scale, pt.x, pt.y, 130 * scale);
      cone.addColorStop(0, 'rgba(250, 204, 21, 0.42)');
      cone.addColorStop(0.55, hexToRgba(homeCol, 0.16));
      cone.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 130 * scale, 0, Math.PI * 2);
      ctx.fill();

      // Expanding pulse ring
      const ringT = (localT % 1.0);
      ctx.strokeStyle = `rgba(250,204,21,${(1 - ringT) * 0.9})`;
      ctx.lineWidth = 3.5 * scale;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, (36 + ringT * 52) * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Token disc
    ctx.save();
    ctx.shadowColor = isSpotlight ? '#facc15' : 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = isSpotlight ? 24 * scale : 10 * scale;
    ctx.fillStyle = homeCol;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = (isSpotlight ? 4.2 : 3) * scale;
    ctx.strokeStyle = isSpotlight ? '#facc15' : '#ffffff';
    ctx.stroke();
    ctx.restore();

    // Dorsal number inside disc
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round((isSpotlight ? 30 : 24) * scale)}px "Barlow Condensed", sans-serif`;
    ctx.fillText(String(st.dorsal), pt.x, pt.y + 1 * scale);

    // Name pill below token
    ctx.font = `800 ${Math.round(16 * scale)}px "Inter", sans-serif`;
    const label = `${st.slot} · ${st.name}`;
    const tw = ctx.measureText(label).width + 18 * scale;
    const lx = pt.x - tw / 2;
    const ly = pt.y + radius + 8 * scale;
    roundRect(ctx, lx, ly, tw, 24 * scale, 8 * scale);
    ctx.fillStyle = isSpotlight ? 'rgba(250,204,21,0.96)' : 'rgba(5,12,9,0.86)';
    ctx.fill();
    ctx.fillStyle = isSpotlight ? '#0f172a' : '#f8fafc';
    ctx.fillText(label, pt.x, ly + 12.5 * scale);
  });

  // 7. TV Lower-Third Card for the active player being presented
  if (activeIdx >= 0 && payload.starters[activeIdx]) {
    const st = payload.starters[activeIdx];
    const localT = t - (timing.pitchEnd + activeIdx * timing.perPlayer);
    const enter = easeOutCubic(Math.min(1, localT / 0.28));
    const exit = localT > timing.perPlayer - 0.22 ? 1 - easeOutCubic((localT - (timing.perPlayer - 0.22)) / 0.22) : 1;
    const slide = (1 - enter) * 44 * scale;

    const cardW = W * 0.86;
    const cardH = 122 * scale;
    const cardX = (W - cardW) / 2;
    const cardY = H - cardH - 54 * scale + slide;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, enter * exit));
    roundRect(ctx, cardX, cardY, cardW, cardH, 20 * scale);
    ctx.fillStyle = 'rgba(7, 16, 12, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3 * scale;
    ctx.stroke();

    // Jersey badge left
    roundRect(ctx, cardX + 18 * scale, cardY + 18 * scale, 86 * scale, 86 * scale, 18 * scale);
    ctx.fillStyle = homeCol;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5 * scale;
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(48 * scale)}px "Barlow Condensed", sans-serif`;
    ctx.fillText(String(st.dorsal), cardX + 61 * scale, cardY + 62 * scale);

    // Player text
    ctx.textAlign = 'left';
    ctx.fillStyle = '#facc15';
    ctx.font = `800 ${Math.round(18 * scale)}px "Barlow Condensed", sans-serif`;
    ctx.fillText(`${st.posLabel}  ·  #${st.dorsal}`, cardX + 124 * scale, cardY + 34 * scale);

    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(44 * scale)}px "Barlow Condensed", sans-serif`;
    ctx.fillText(st.name.toUpperCase().slice(0, 15), cardX + 124 * scale, cardY + 72 * scale);

    if (st.skillsText) {
      ctx.fillStyle = '#86efac';
      ctx.font = `700 ${Math.round(16 * scale)}px "Inter", sans-serif`;
      ctx.fillText(st.skillsText, cardX + 124 * scale, cardY + 102 * scale);
    }

    // Progress indicator (idx+1 / 7)
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `800 ${Math.round(19 * scale)}px "Barlow Condensed", sans-serif`;
    ctx.fillText(`${activeIdx + 1}/${payload.starters.length}`, cardX + cardW - 22 * scale, cardY + 34 * scale);
    ctx.restore();
  }

  // 8. Finale Card: Banquillo + Motto ("¡VAMOS TERRASSA!")
  if (isFinale) {
    const fIn = easeOutCubic(Math.min(1, (t - timing.revealEnd) / 0.55));
    const cardW = W * 0.88;
    const cardH = payload.showBench && payload.bench.length ? 156 * scale : 96 * scale;
    const cardX = (W - cardW) / 2;
    const cardY = H - cardH - 42 * scale + (1 - fIn) * 32 * scale;

    ctx.save();
    ctx.globalAlpha = fIn;
    roundRect(ctx, cardX, cardY, cardW, cardH, 22 * scale);
    ctx.fillStyle = 'rgba(7, 16, 12, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3 * scale;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#facc15';
    ctx.font = `900 ${Math.round(38 * scale)}px "Barlow Condensed", sans-serif`;
    ctx.fillText(payload.motto.toUpperCase(), W / 2, cardY + (payload.showBench && payload.bench.length ? 42 : 48) * scale);

    if (payload.showBench && payload.bench.length) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = `800 ${Math.round(15 * scale)}px "Barlow Condensed", sans-serif`;
      ctx.fillText('BANQUILLO · LISTOS PARA ENTRAR', W / 2, cardY + 80 * scale);
      const benchStr = payload.bench.slice(0, 6).map((b) => `#${b.dorsal} ${b.name}`).join('   ·   ');
      ctx.fillStyle = '#f8fafc';
      ctx.font = `700 ${Math.round(18 * scale)}px "Inter", sans-serif`;
      ctx.fillText(benchStr, W / 2, cardY + 116 * scale);
    }
    ctx.restore();
  }

  ctx.restore();
}

export function pickSupportedVideoMime() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return { mimeType: '', ext: 'webm' };
  }
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { mimeType: '', ext: 'webm' };
}

function createSynthAudio(destination = null) {
  const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  if (!AC) return null;
  const ctx = new AC();
  const master = ctx.createGain();
  master.gain.value = 0.22;
  master.connect(destination || ctx.destination);
  if (destination) master.connect(ctx.destination);
  return { ctx, master };
}

export function playCueSound(audio, kind = 'pop', index = 0) {
  if (!audio?.ctx) return;
  const { ctx, master } = audio;
  const now = ctx.currentTime;

  const tone = (freq, dur, startOff = 0, type = 'triangle', vol = 0.45) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOff);
    g.gain.setValueAtTime(0.0001, now + startOff);
    g.gain.linearRampToValueAtTime(vol, now + startOff + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + startOff + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(now + startOff);
    osc.stop(now + startOff + dur + 0.04);
  };

  if (kind === 'intro') {
    tone(196, 0.9, 0, 'sawtooth', 0.16);
    tone(293.66, 0.9, 0.12, 'triangle', 0.26);
    tone(392, 1.0, 0.25, 'triangle', 0.24);
  } else if (kind === 'pop') {
    const scale = [392, 440, 493.88, 523.25, 587.33, 659.25, 783.99];
    const f = scale[index % scale.length];
    tone(f, 0.28, 0, 'triangle', 0.36);
    tone(f * 1.5, 0.18, 0.06, 'sine', 0.18);
  } else if (kind === 'finale') {
    tone(261.63, 1.2, 0, 'triangle', 0.28);
    tone(329.63, 1.2, 0.08, 'triangle', 0.26);
    tone(392, 1.2, 0.16, 'triangle', 0.28);
    tone(523.25, 1.5, 0.26, 'sine', 0.3);
  }
}

/**
 * Graba la animación completa en un archivo de vídeo real (720×1280, 30 fps) en el navegador.
 */
export function recordLineupVideo(payload, { withSound = true, fps = 30, onProgress, controller } = {}) {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
      reject(new Error('Tu navegador no permite grabar vídeo directamente; usa Reproducir en vivo.'));
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 1280;
    const ctx = canvas.getContext('2d');
    const timing = getVideoTiming(payload.starters.length, payload.showBench);
    const chosen = pickSupportedVideoMime();

    const stream = canvas.captureStream(fps);
    let audio = null;
    if (withSound) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          const aCtx = new AC();
          const dest = aCtx.createMediaStreamDestination();
          const master = aCtx.createGain();
          master.gain.value = 0.24;
          master.connect(dest);
          audio = { ctx: aCtx, master };
          dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
        }
      } catch { /* silent fallback */ }
    }

    let recorder;
    try {
      recorder = chosen.mimeType
        ? new MediaRecorder(stream, { mimeType: chosen.mimeType, videoBitsPerSecond: 3_200_000 })
        : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }

    const chunks = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onerror = () => {
      try { audio?.ctx?.close(); } catch { /* noop */ }
      reject(new Error('Error grabando el vídeo.'));
    };
    recorder.onstop = () => {
      try { audio?.ctx?.close(); } catch { /* noop */ }
      if (controller?.cancelled) {
        reject(new Error('Grabación cancelada'));
        return;
      }
      const mimeType = chosen.mimeType || recorder.mimeType || 'video/webm';
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: mimeType });
      const slug = payload.rivalName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      resolve({
        blob,
        mimeType,
        ext,
        url: URL.createObjectURL(blob),
        fileName: `alineacion-terrassa-vs-${slug}.${ext}`,
        durationSec: timing.totalSec,
      });
    };

    const startMs = performance.now();
    let firedIntro = false;
    let lastRevealIdx = -1;
    let firedFinale = false;

    drawIntroFrame(ctx, canvas.width, canvas.height, 0, payload);
    recorder.start(120);

    const tick = () => {
      if (controller?.cancelled) {
        try { recorder.stop(); } catch { /* noop */ }
        return;
      }
      const elapsed = (performance.now() - startMs) / 1000;
      const t = Math.min(timing.totalSec, elapsed);
      drawIntroFrame(ctx, canvas.width, canvas.height, t, payload);

      if (withSound && audio) {
        if (!firedIntro) { firedIntro = true; playCueSound(audio, 'intro'); }
        const curIdx = t >= timing.pitchEnd && t < timing.revealEnd
          ? Math.floor((t - timing.pitchEnd) / timing.perPlayer)
          : -1;
        if (curIdx > lastRevealIdx && curIdx < payload.starters.length) {
          lastRevealIdx = curIdx;
          playCueSound(audio, 'pop', curIdx);
        }
        if (!firedFinale && t >= timing.revealEnd) {
          firedFinale = true;
          playCueSound(audio, 'finale');
        }
      }

      onProgress?.(Math.min(1, t / timing.totalSec));

      if (elapsed >= timing.totalSec) {
        onProgress?.(1);
        try { recorder.stop(); } catch { /* noop */ }
      } else {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  });
}

export { createSynthAudio };
