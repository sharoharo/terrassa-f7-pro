/**
 * z-46: Modo «Charla de vestuario» (Pre-partido en 3 pantallas limpias) — Terrassa F7 Pro v2.27.
 * Pensado para girar el móvil o tablet hacia los jugadores 2 minutos antes de salir:
 *   1) 7 inicial de Parte 1 en grande + banquillo + acceso directo a Vídeo P1 y lectura hablada
 *   2) Plan de jugadas del día (las marcadas en Plan o el Top 3 frente al rival) con ▶ Animar,
 *      paso a paso y lectura natural con los nombres reales de los 7 titulares
 *   3) Claves del rival (esquema, bloque, salida, dorsales con Peligro) y 3 consignas claras
 */

import { CALLUP_STATUS_META, F7_POSITION_LABELS, PLAYER_STATUS_META } from '../data/defaults.js';
import {
  buildPlayNarration,
  buildPlayStepNarration,
  getPlayExplanation,
  getStepSpotlightPlayerIds,
  normalizeForSpeech,
  rankPlaysForRival,
  resolvePlayToLineup,
} from '../engines/playbookEngine.js';
import { computeStrategyRecommendation } from '../engines/strategyEngine.js';
import { escapeHtml } from '../utils/ids.js';
import { icon } from '../hud/icons.js';

const BLOCK_LABELS = { high: 'Bloque alto (presión arriba)', mid: 'Bloque medio', low: 'Bloque bajo (replegado)' };
const BUILD_LABELS = { short: 'Salida en corto', direct: 'Juego directo', wide: 'Salida por bandas' };
const TRANS_LABELS = { fast: 'Transiciones rápidas', controlled: 'Transiciones pausadas' };

function shortName(name = '') {
  const clean = String(name || '').trim();
  if (!clean) return 'Libre';
  const first = clean.split(/\s+/)[0];
  return first.length <= 10 ? first : `${first.slice(0, 9)}.`;
}

/**
 * Construye el modelo completo de las 3 pantallas de la Charla de vestuario (puro y testeable).
 */
export function buildLockerBriefingData(store) {
  const { state } = store;
  const { match } = state;
  const ui = state.ui || {};
  const players = Array.isArray(match.players) ? match.players : [];
  const byId = new Map(players.map((p) => [p.id, p]));
  const periodCount = store.getPeriodCount ? store.getPeriodCount() : 4;
  const durationSec = store.getPeriodDurationSec ? store.getPeriodDurationSec() : 900;
  const part1 = match.parts?.part1 || store.getActiveBoard();

  // ---- Pantalla 1: 7 inicial de Parte 1 ----
  const starters = (part1?.homeTokens || []).map((t) => {
    const p = t.playerId ? byId.get(t.playerId) : null;
    return {
      tokenId: t.id,
      slot: t.slot || '',
      slotLabel: F7_POSITION_LABELS[t.slot] || t.slot || '',
      x: Number.isFinite(Number(t.x)) ? Number(t.x) : 0.25,
      y: Number.isFinite(Number(t.y)) ? Number(t.y) : 0.5,
      playerId: p?.id || null,
      dorsal: p?.dorsal ?? p?.number ?? null,
      name: p?.name || 'Libre',
      shortName: p ? shortName(p.name) : 'Libre',
      callupStatus: p?.callupStatus || (p?.available === false ? 'absent' : 'present'),
    };
  });
  const starterIds = new Set(starters.map((s) => s.playerId).filter(Boolean));
  const bench = players
    .filter((p) => !starterIds.has(p.id))
    .map((p) => {
      const callup = p.available === false ? 'absent' : (CALLUP_STATUS_META[p.callupStatus] ? p.callupStatus : 'present');
      return {
        playerId: p.id,
        dorsal: p.dorsal ?? p.number ?? null,
        name: p.name,
        shortName: shortName(p.name),
        status: p.status || 'available',
        callupStatus: callup,
        callupMeta: CALLUP_STATUS_META[callup] || CALLUP_STATUS_META.present,
        available: p.available !== false,
        blocked: p.available === false || callup === 'absent' || p.status === 'injured' || p.status === 'red_card',
        statusMeta: PLAYER_STATUS_META[p.status || 'available'] || PLAYER_STATUS_META.available,
      };
    });

  const formationP1 = part1?.formationId || '3-3';
  const starterLinesSpeech = starters
    .filter((s) => s.playerId)
    .map((s) => `${s.slotLabel || 'Jugador'}: ${s.name}`)
    .join('. ');
  const benchAvailNames = bench.filter((b) => !b.blocked && b.callupStatus !== 'late').map((b) => b.name);
  const benchLateNames = bench.filter((b) => b.callupStatus === 'late').map((b) => b.name);
  const screen1Speech = normalizeForSpeech(
    `Alineación inicial de la primera parte, esquema ${formationP1}. ${starterLinesSpeech || 'Alineación por completar'}.${
      benchAvailNames.length ? ` En el banquillo listos para entrar: ${benchAvailNames.join(', ')}.` : ''
    }${benchLateNames.length ? ` Se incorporan en la segunda parte: ${benchLateNames.join(', ')}.` : ''} ¡Vamos equipo!`
  );

  // ---- Pantalla 2: Plan de jugadas del día (Plan marcado o Top 3 vs Rival) ----
  const playbook = Array.isArray(state.playbook) ? state.playbook : [];
  const planIds = Array.isArray(match.matchPlanPlayIds) ? match.matchPlanPlayIds : [];
  const activeStarterIds = starters.map((s) => s.playerId).filter(Boolean);

  let selectedPlays = planIds
    .map((id) => playbook.find((pl) => pl.id === id))
    .filter(Boolean)
    .slice(0, 3);
  let playsSource = 'plan';

  if (!selectedPlays.length) {
    playsSource = 'recommended';
    const ranked = rankPlaysForRival(playbook, match.rival || {}, {
      activeStarters: activeStarterIds,
      players,
    });
    selectedPlays = ranked.slice(0, 3).map((r) => r.play).filter(Boolean);
  }

  const rawPlayIdx = Number(ui.lockerPlayIndex) || 0;
  const activePlayIndex = selectedPlays.length ? Math.max(0, Math.min(selectedPlays.length - 1, rawPlayIdx)) : 0;
  const activePlayRaw = selectedPlays[activePlayIndex] || null;

  let activePlayData = null;
  if (activePlayRaw) {
    const resolved = resolvePlayToLineup(
      activePlayRaw,
      activeStarterIds,
      players,
      match.matrix || {},
      activePlayRaw.lockedRoles || null,
      { mirrored: false }
    );
    const steps = Array.isArray(resolved?.steps) && resolved.steps.length ? resolved.steps : (activePlayRaw.steps || []);
    const rawStepIdx = Number(ui.lockerStepIndex) || 0;
    const activeStepIndex = steps.length ? Math.max(0, Math.min(steps.length - 1, rawStepIdx)) : 0;
    const activeStep = steps[activeStepIndex] || null;
    const assignments = resolved?.assignments || [];
    const spotlightIds = activeStep
      ? getStepSpotlightPlayerIds(activePlayRaw, activeStepIndex, assignments, activeStep.homeTokens || [], { mirrored: false })
      : [];
    const explanation = getPlayExplanation(activePlayRaw, { mirrored: false });

    const stepSpeech = steps.length > 1
      ? buildPlayStepNarration(activePlayRaw, activeStepIndex, {
          assignments,
          mirrored: false,
          spotlightPlayerIds: spotlightIds,
        })
      : buildPlayNarration(activePlayRaw, {
          assignments,
          includeRoles: true,
          mirrored: false,
        });

    activePlayData = {
      id: activePlayRaw.id,
      code: activePlayRaw.code,
      title: activePlayRaw.title,
      phase: activePlayRaw.phase,
      notes: activePlayRaw.notes || '',
      explanation,
      assignments,
      stepsCount: steps.length,
      activeStepIndex,
      activeStep,
      spotlightIds,
      stepSpeech,
    };
  }

  // ---- Pantalla 3: Claves del rival y consigna ----
  const rival = match.rival || { name: 'RIVAL', color: '#0ea5e9', formation: '2-3-1', style: {}, threats: [] };
  const awayTokens = part1?.awayTokens || [];
  const threats = (rival.threats || []).map((th) => {
    const tok = awayTokens.find((a) => a.id === th.pieceId);
    return {
      pieceId: th.pieceId,
      dorsal: tok?.number ?? th.dorsal ?? '?',
      slot: tok?.slot || '',
      tags: Array.isArray(th.tags) ? th.tags : [],
      x: tok?.x ?? 0.65,
      y: tok?.y ?? 0.5,
    };
  });

  const rec = computeStrategyRecommendation({
    mode: 'part1',
    scores: { home: 0, away: 0 },
    timerSeconds: 0,
    activeFormation: formationP1,
    rival,
    objective: match.objective || 'win',
    warningsCount: 0,
    playbook,
    concededStreak: false,
    periodCount,
  });

  const keys = [];
  const cleanPremises = String(match.premises || '').trim();
  if (cleanPremises) {
    keys.push({ tag: 'CONSIGNA', text: cleanPremises });
  }
  if (threats.length) {
    const threatText = threats
      .slice(0, 2)
      .map((th) => `Vigilar al rival número ${th.dorsal}${th.tags.length ? ` (${th.tags.join(', ')})` : ''}`)
      .join(' · ');
    keys.push({ tag: 'PELIGRO', text: threatText });
  }
  if (rec?.headline) {
    keys.push({ tag: rec.priorityTag || 'PLAN', text: rec.headline });
  }
  (rec?.adjustments || []).slice(0, 2).forEach((adj) => {
    keys.push({ tag: 'CLAVE', text: adj });
  });

  const blockLabel = BLOCK_LABELS[rival.style?.block] || BLOCK_LABELS.mid;
  const buildLabel = BUILD_LABELS[rival.style?.buildUp] || BUILD_LABELS.short;
  const transLabel = TRANS_LABELS[rival.style?.transitions] || TRANS_LABELS.fast;
  const rivalFormLabel = rival.formation && rival.formation !== 'free' ? rival.formation : 'Libre';

  const screen3Speech = normalizeForSpeech(
    `Claves frente a ${rival.name || 'el rival'}. Juegan en ${rivalFormLabel}, ${blockLabel} y ${buildLabel}. ${keys
      .slice(0, 3)
      .map((k) => k.text)
      .join('. ')}. Concentración desde el primer minuto.`
  );

  const slide = Math.max(0, Math.min(2, Number(ui.lockerBriefingSlide) || 0));

  return {
    slide,
    isPlayingAnim: Boolean(ui.lockerPlayPlaying),
    autoAdvance: Boolean(ui.lockerAutoAdvance),
    header: {
      homeName: match.homeName || 'TERRASSA',
      rivalName: rival.name || 'RIVAL',
      homeColor: match.homeColor || '#d91b24',
      rivalColor: rival.color || '#0ea5e9',
      competition: match.competition || 'Liga F7',
      periodCount,
      durationMin: Math.round(durationSec / 60),
    },
    screen1: {
      formationId: formationP1,
      starters,
      bench,
      spokenScript: screen1Speech,
    },
    screen2: {
      source: playsSource,
      plays: selectedPlays.map((pl) => ({ id: pl.id, code: pl.code, title: pl.title, phase: pl.phase, stepsCount: pl.steps?.length || 1 })),
      activePlayIndex,
      activePlay: activePlayData,
    },
    screen3: {
      rival: {
        name: rival.name || 'RIVAL',
        color: rival.color || '#0ea5e9',
        formation: rivalFormLabel,
        blockLabel,
        buildLabel,
        transLabel,
        awayTokens,
        threats,
      },
      recommendation: rec,
      keys: keys.slice(0, 4),
      spokenScript: screen3Speech,
    },
  };
}

function renderPitchBaseSvg(W, H, { nxMin = 0, nxMax = 1 } = {}) {
  const padX = 12;
  const padY = 12;
  const pw = W - padX * 2;
  const ph = H - padY * 2;
  const span = Math.max(0.2, nxMax - nxMin);
  const toXY = (nx, ny) => ({
    x: +(padX + Math.max(0.05, Math.min(0.95, ny)) * pw).toFixed(1),
    y: +(padY + ((nxMax - Math.max(nxMin, Math.min(nxMax, nx))) / span) * ph).toFixed(1),
  });

  const stripes = Array.from({ length: 8 }, (_, i) =>
    i % 2 === 1
      ? `<rect x="0" y="${((H / 8) * i).toFixed(1)}" width="${W}" height="${(H / 8).toFixed(1)}" fill="rgba(255,255,255,0.045)"/>`
      : ''
  ).join('');

  let lines = `<rect x="${padX}" y="${padY}" width="${pw}" height="${ph}" fill="none" stroke="rgba(255,255,255,0.62)" stroke-width="1.6"/>`;

  if (nxMin <= 0.5 && nxMax >= 0.5) {
    const mid = toXY(0.5, 0);
    const cen = toXY(0.5, 0.5);
    lines += `
      <line x1="${padX}" y1="${mid.y}" x2="${padX + pw}" y2="${mid.y}" stroke="rgba(255,255,255,0.52)" stroke-width="1.4"/>
      <circle cx="${cen.x}" cy="${cen.y}" r="${(pw * 0.13).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.52)" stroke-width="1.4"/>
    `;
  }
  if (nxMin <= 0.15) {
    const bTL = toXY(0.15, 0.25);
    const bBR = toXY(0, 0.75);
    const gL = toXY(0, 0.42);
    const gR = toXY(0, 0.58);
    lines += `
      <rect x="${bTL.x}" y="${bTL.y}" width="${(bBR.x - bTL.x).toFixed(1)}" height="${(bBR.y - bTL.y).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.4"/>
      <line x1="${gL.x}" y1="${gL.y}" x2="${gR.x}" y2="${gR.y}" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>
    `;
  }
  if (nxMax >= 0.85) {
    const rTL = toXY(1.0, 0.25);
    const rBR = toXY(0.85, 0.75);
    const rgL = toXY(1.0, 0.42);
    const rgR = toXY(1.0, 0.58);
    lines += `
      <rect x="${rTL.x}" y="${rTL.y}" width="${(rBR.x - rTL.x).toFixed(1)}" height="${(rBR.y - rTL.y).toFixed(1)}" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.4"/>
      <line x1="${rgL.x}" y1="${rgL.y}" x2="${rgR.x}" y2="${rgR.y}" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>
    `;
  }

  return { toXY, bgSvg: `<rect x="0" y="0" width="${W}" height="${H}" rx="12" fill="#175c2a"/>${stripes}${lines}` };
}

function renderScreen1Lineup(data) {
  const { screen1, header } = data;
  const W = 320;
  const H = 310;
  const maxX = Math.max(0.58, ...screen1.starters.map((s) => s.x + 0.1));
  const nxMax = Math.min(1.0, maxX > 0.68 ? 1.0 : maxX);
  const { toXY, bgSvg } = renderPitchBaseSvg(W, H, { nxMin: 0, nxMax });

  const tokensSvg = screen1.starters.map((st) => {
    const pos = toXY(Math.max(0.055, Math.min(nxMax - 0.05, st.x)), st.y);
    const isGk = st.slot === 'P';
    const fill = isGk ? '#0f172a' : header.homeColor;
    const stroke = isGk ? '#facc15' : '#ffffff';
    const label = `${st.slot} · ${st.shortName}`;
    const pillW = Math.min(96, Math.max(52, label.length * 6.3 + 12));
    const pillX = Math.max(12, Math.min(W - 12 - pillW, pos.x - pillW / 2));
    const pillY = Math.min(H - 22, pos.y + 18);

    return `
      <g>
        <circle cx="${pos.x}" cy="${pos.y}" r="16" fill="${fill}" stroke="${stroke}" stroke-width="2.4"/>
        <text x="${pos.x}" y="${(pos.y + 5.2).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="14" font-weight="800" font-family="Barlow Condensed, sans-serif">${escapeHtml(st.dorsal != null ? String(st.dorsal) : st.slot)}</text>
        <rect x="${pillX.toFixed(1)}" y="${pillY.toFixed(1)}" width="${pillW.toFixed(1)}" height="16" rx="8" fill="rgba(9,15,23,0.92)"/>
        <text x="${(pillX + pillW / 2).toFixed(1)}" y="${(pillY + 11.4).toFixed(1)}" text-anchor="middle" fill="#f8fafc" font-size="10.2" font-weight="700" font-family="Inter, sans-serif">${escapeHtml(label)}</text>
      </g>
    `;
  }).join('');

  const benchHtml = screen1.bench.length
    ? screen1.bench.map((b) => {
        const badgeTxt = b.blocked
          ? (b.callupStatus === 'absent' ? 'BAJA' : b.statusMeta.short)
          : b.callupStatus === 'late'
            ? 'P2+'
            : b.callupStatus === 'doubtful'
              ? 'TOC'
              : '';
        return `
        <span class="lb-bench-chip ${b.blocked ? 'is-blocked' : ''} ${b.callupStatus === 'late' ? 'is-late' : ''} ${b.callupStatus === 'doubtful' ? 'is-doubtful' : ''}">
          <b>#${b.dorsal ?? '?'}</b> ${escapeHtml(b.shortName)}${badgeTxt ? ` <em>${escapeHtml(badgeTxt)}</em>` : ''}
        </span>
      `;
      }).join('')
    : '<span class="muted-xs">Sin suplentes</span>';

  return `
    <div class="lb-slide lb-slide-1" data-locker-slide="0">
      <div class="lb-slide-hero">
        <span class="lb-pill-badge">PARTE 1 · ${escapeHtml(screen1.formationId)}</span>
        <h2>Nuestro 7 inicial</h2>
        <div class="lb-hero-ctas">
          <button type="button" class="lb-mini-cta is-subtle" data-action="locker:openCallup" title="Ajustar asistencia rápida antes de salir">
            ${icon('squad', 'hud-ico-xs')}<span>Convocatoria</span>
          </button>
          <button type="button" class="lb-mini-cta" data-action="locker:openVideo">
            ${icon('film', 'hud-ico-xs')}<span>Vídeo P1</span>
          </button>
        </div>
      </div>
      <div class="lb-pitch-box">
        <svg class="lb-pitch-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="7 inicial de Parte 1 (${escapeHtml(screen1.formationId)})">
          ${bgSvg}
          ${tokensSvg}
        </svg>
      </div>
      <div class="lb-bench-bar">
        <span class="lb-bench-lbl">BANQUILLO</span>
        <div class="lb-bench-chips">${benchHtml}</div>
      </div>
    </div>
  `;
}

function renderScreen2Playbook(data, players) {
  const { screen2, header, isPlayingAnim, autoAdvance } = data;
  const byId = new Map((players || []).map((p) => [p.id, p]));
  const active = screen2.activePlay;

  if (!active || !active.activeStep) {
    return `
      <div class="lb-slide lb-slide-2" data-locker-slide="1">
        <div class="lb-slide-hero">
          <span class="lb-pill-badge">PLAN DE JUGADAS</span>
          <h2>Sin jugadas cargadas</h2>
        </div>
        <p class="lb-empty-msg">Marca 2 o 3 jugadas como <strong>Plan</strong> en la biblioteca para enseñarlas aquí antes del partido.</p>
      </div>
    `;
  }

  const W = 320;
  const H = 310;
  const { toXY, bgSvg } = renderPitchBaseSvg(W, H, { nxMin: 0, nxMax: 1 });
  const step = active.activeStep;
  const spotSet = new Set(active.spotlightIds || []);

  // Zones
  const zonesSvg = (step.zones || []).map((z) => {
    const p1 = toXY(z.x1 ?? 0.6, z.y0 ?? 0.2);
    const p2 = toXY(z.x0 ?? 0.4, z.y1 ?? 0.8);
    const x = Math.min(p1.x, p2.x);
    const y = Math.min(p1.y, p2.y);
    const w = Math.max(8, Math.abs(p2.x - p1.x));
    const h = Math.max(8, Math.abs(p2.y - p1.y));
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="rgba(250,204,21,0.18)" stroke="rgba(250,204,21,0.65)" stroke-width="1.3" stroke-dasharray="4 3"/>`;
  }).join('');

  // Vectors (arrows)
  const vectorsSvg = (step.vectors || []).map((v) => {
    if (!v.start || !v.end) return '';
    const s = toXY(v.start.x, v.start.y);
    const e = toXY(v.end.x, v.end.y);
    const col = v.color || '#facc15';
    const dash = v.dash || v.type === 'dashed' ? 'stroke-dasharray="5 4"' : '';
    let pathD;
    if (v.type === 'curve' && v.control) {
      const c = toXY(v.control.x, v.control.y);
      pathD = `M ${s.x} ${s.y} Q ${c.x} ${c.y} ${e.x} ${e.y}`;
    } else {
      pathD = `M ${s.x} ${s.y} L ${e.x} ${e.y}`;
    }
    return `<path d="${pathD}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linecap="round" ${dash} marker-end="url(#lb-arrow)"/>`;
  }).join('');

  // Away tokens (subtle)
  const awaySvg = (step.awayTokens || []).map((a, idx) => {
    const pos = toXY(a.x, a.y);
    return `
      <g opacity="0.82">
        <circle cx="${pos.x}" cy="${pos.y}" r="10.5" fill="${header.rivalColor}" stroke="rgba(255,255,255,0.75)" stroke-width="1.4"/>
        <text x="${pos.x}" y="${(pos.y + 3.4).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="800" font-family="Barlow Condensed, sans-serif">${escapeHtml(String(a.number ?? idx + 1))}</text>
      </g>
    `;
  }).join('');

  // Home tokens (with spotlight halo on active/moving players)
  const homeSvg = (step.homeTokens || []).map((t) => {
    const pos = toXY(t.x, t.y);
    const pl = t.playerId ? byId.get(t.playerId) : null;
    const isSpot = t.playerId && spotSet.has(t.playerId);
    const isGk = t.slot === 'P';
    const fill = isGk ? '#0f172a' : header.homeColor;
    const label = pl ? shortName(pl.name) : (t.slot || '');
    const pillW = Math.min(72, Math.max(38, label.length * 5.8 + 10));
    const pillX = Math.max(10, Math.min(W - 10 - pillW, pos.x - pillW / 2));
    const pillY = Math.min(H - 18, pos.y + 14);
    return `
      <g>
        ${isSpot ? `<circle cx="${pos.x}" cy="${pos.y}" r="18" fill="none" stroke="#facc15" stroke-width="2.2" stroke-dasharray="4 3"/>` : ''}
        <circle cx="${pos.x}" cy="${pos.y}" r="12.5" fill="${fill}" stroke="${isSpot ? '#fef08a' : '#ffffff'}" stroke-width="2"/>
        <text x="${pos.x}" y="${(pos.y + 4.2).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="11.5" font-weight="800" font-family="Barlow Condensed, sans-serif">${escapeHtml(pl ? String(pl.dorsal ?? pl.number) : (t.slot || '·'))}</text>
        <rect x="${pillX.toFixed(1)}" y="${pillY.toFixed(1)}" width="${pillW.toFixed(1)}" height="13" rx="6.5" fill="rgba(9,15,23,0.9)"/>
        <text x="${(pillX + pillW / 2).toFixed(1)}" y="${(pillY + 9.4).toFixed(1)}" text-anchor="middle" fill="#f8fafc" font-size="8.6" font-weight="700" font-family="Inter, sans-serif">${escapeHtml(label)}</text>
      </g>
    `;
  }).join('');

  // Ball on top (always visible above players)
  let ballSvg = '';
  if (step.ball) {
    const bp = toXY(step.ball.x, step.ball.y);
    ballSvg = `
      <g>
        <circle cx="${bp.x}" cy="${bp.y}" r="7.5" fill="#ffffff" stroke="#0f172a" stroke-width="1.8"/>
        <circle cx="${bp.x}" cy="${bp.y}" r="2.8" fill="#0f172a"/>
      </g>
    `;
  }

  const tabsHtml = screen2.plays.map((pl, idx) => `
    <button type="button" class="lb-play-tab ${idx === screen2.activePlayIndex ? 'is-active' : ''}" data-action="locker:play:${idx}">
      <strong>${idx + 1}.</strong> <span>${escapeHtml(pl.title)}</span>
    </button>
  `).join('');

  const stepNote = step.note || active.explanation?.goal || active.notes || '';

  return `
    <div class="lb-slide lb-slide-2" data-locker-slide="1">
      <div class="lb-slide-hero">
        <span class="lb-pill-badge">${screen2.source === 'plan' ? 'PLAN DEL DÍA' : 'TOP 3 VS RIVAL'} · ${escapeHtml(active.phase)}</span>
        <h2>${escapeHtml(active.title)}</h2>
        <button type="button" class="lb-mini-cta" data-action="locker:loadPlay:${active.id}">
          ${icon('play', 'hud-ico-xs')}<span>En campo</span>
        </button>
      </div>

      <div class="lb-play-tabs">${tabsHtml}</div>

      <div class="lb-pitch-box">
        <svg class="lb-pitch-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Jugada ${escapeHtml(active.title)} paso ${active.activeStepIndex + 1} de ${active.stepsCount}">
          <defs>
            <marker id="lb-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#facc15"/>
            </marker>
          </defs>
          ${bgSvg}
          ${zonesSvg}
          ${vectorsSvg}
          ${awaySvg}
          ${homeSvg}
          ${ballSvg}
        </svg>
      </div>

      <div class="lb-play-controls">
        <button type="button" class="lb-ctrl-btn" data-action="locker:stepPrev" ${active.stepsCount <= 1 ? 'disabled' : ''}>
          ${icon('prev', 'hud-ico-xs')}<span>Paso</span>
        </button>
        <button type="button" class="lb-ctrl-btn is-primary" data-action="locker:toggleAnim" ${active.stepsCount <= 1 && screen2.plays.length <= 1 ? 'disabled' : ''}>
          ${icon(isPlayingAnim ? 'stop' : 'play', 'hud-ico-xs')}<span>${isPlayingAnim ? 'Parar' : 'Animar'} (${active.activeStepIndex + 1}/${active.stepsCount})</span>
        </button>
        <button type="button" class="lb-ctrl-btn" data-action="locker:stepNext" ${active.stepsCount <= 1 ? 'disabled' : ''}>
          <span>Paso</span>${icon('next', 'hud-ico-xs')}
        </button>
        ${
          screen2.plays.length > 1
            ? `<button type="button" class="lb-ctrl-btn lb-auto-btn ${autoAdvance ? 'is-active' : ''}" data-action="locker:toggleAutoAdvance" aria-pressed="${autoAdvance}" title="Al animar, pasar automáticamente a la siguiente jugada del plan">
                 <span>Auto 1→${screen2.plays.length}</span>
               </button>`
            : ''
        }
      </div>
      ${stepNote ? `<p class="lb-step-note">${escapeHtml(stepNote)}</p>` : ''}
    </div>
  `;
}

function renderScreen3Rival(data) {
  const { screen3 } = data;
  const { rival, keys } = screen3;
  const W = 320;
  const H = 220;
  const { toXY, bgSvg } = renderPitchBaseSvg(W, H, { nxMin: 0.35, nxMax: 1.0 });

  const threatByPiece = new Map(rival.threats.map((th) => [th.pieceId, th]));
  const rivalTokensSvg = (rival.awayTokens || []).map((a, idx) => {
    const pos = toXY(Math.max(0.4, Math.min(0.96, a.x)), a.y);
    const th = threatByPiece.get(a.id);
    const isDanger = Boolean(th);
    const num = a.number ?? idx + 1;
    const tagTxt = isDanger && th.tags.length ? th.tags[0] : '';
    return `
      <g>
        ${isDanger ? `<circle cx="${pos.x}" cy="${pos.y}" r="19" fill="rgba(239,68,68,0.22)" stroke="#f87171" stroke-width="2" stroke-dasharray="4 2"/>` : ''}
        <circle cx="${pos.x}" cy="${pos.y}" r="13.5" fill="${rival.color}" stroke="${isDanger ? '#fef08a' : '#ffffff'}" stroke-width="2.2"/>
        <text x="${pos.x}" y="${(pos.y + 4.5).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="12" font-weight="800" font-family="Barlow Condensed, sans-serif">#${escapeHtml(String(num))}</text>
        ${tagTxt ? `<rect x="${(pos.x - 24).toFixed(1)}" y="${(pos.y + 15).toFixed(1)}" width="48" height="13" rx="6.5" fill="#dc2626"/><text x="${pos.x}" y="${(pos.y + 24.4).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="8.2" font-weight="800" font-family="Inter, sans-serif">${escapeHtml(tagTxt)}</text>` : ''}
      </g>
    `;
  }).join('');

  const keysHtml = keys.map((k) => `
    <li class="lb-key-item is-${escapeHtml(k.tag.toLowerCase())}">
      <span class="lb-key-tag">${escapeHtml(k.tag)}</span>
      <span class="lb-key-txt">${escapeHtml(k.text)}</span>
    </li>
  `).join('');

  return `
    <div class="lb-slide lb-slide-3" data-locker-slide="2">
      <div class="lb-slide-hero">
        <span class="lb-pill-badge is-rival">RIVAL · ${escapeHtml(rival.formation)}</span>
        <h2>Claves frente a ${escapeHtml(rival.name)}</h2>
      </div>

      <div class="lb-rival-meta">
        <span class="lb-meta-chip">${escapeHtml(rival.blockLabel)}</span>
        <span class="lb-meta-chip">${escapeHtml(rival.buildLabel)}</span>
        <span class="lb-meta-chip">${escapeHtml(rival.transLabel)}</span>
      </div>

      <div class="lb-pitch-box is-compact">
        <svg class="lb-pitch-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Dibujo y amenazas del rival ${escapeHtml(rival.name)}">
          ${bgSvg}
          ${rivalTokensSvg}
        </svg>
      </div>

      <ul class="lb-keys-list">${keysHtml}</ul>
    </div>
  `;
}

export function renderLockerBriefingModal(container, store) {
  if (!container) return;
  if (!store.state.ui.lockerBriefingOpen) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  const data = buildLockerBriefingData(store);
  const { slide, header } = data;
  const isFirst = slide === 0;
  const isLast = slide === 2;

  const slideBody =
    slide === 0
      ? renderScreen1Lineup(data)
      : slide === 1
        ? renderScreen2Playbook(data, store.state.match.players)
        : renderScreen3Rival(data);

  const stepsNav = [
    { idx: 0, label: '1. 7 Inicial P1' },
    { idx: 1, label: '2. Plan Jugadas' },
    { idx: 2, label: '3. Claves Rival' },
  ].map((s) => `
    <button type="button" class="lb-step-pill ${slide === s.idx ? 'is-active' : ''}" data-action="locker:slide:${s.idx}" aria-current="${slide === s.idx ? 'step' : 'false'}">
      ${s.label}
    </button>
  `).join('');

  container.hidden = false;
  container.innerHTML = `
    <div class="lb-backdrop" data-action="locker:close"></div>
    <section class="lb-sheet" data-locker-swipe="true" role="dialog" aria-modal="true" aria-label="Charla de vestuario pre-partido">
      <header class="lb-head">
        <div class="lb-head-info">
          <span class="lb-kicker">CHARLA VESTUARIO · DESLIZA ⇄</span>
          <strong>${escapeHtml(header.homeName)} vs ${escapeHtml(header.rivalName)}</strong>
        </div>
        <button type="button" class="icon-btn-sm" data-action="locker:close" aria-label="Cerrar charla de vestuario" title="Cerrar (Esc)">
          ${icon('close', 'hud-ico-sm')}
        </button>
      </header>

      <nav class="lb-stepper" aria-label="Pantallas de la charla">${stepsNav}</nav>

      <div class="lb-body">${slideBody}</div>

      <footer class="lb-foot">
        <button type="button" class="lb-nav-btn" data-action="locker:prev" ${isFirst ? 'disabled' : ''}>
          ${icon('prev', 'hud-ico-xs')}<span>Anterior</span>
        </button>
        <button type="button" class="lb-speak-btn" data-action="locker:speak" title="Leer esta pantalla en voz alta">
          ${icon('volume', 'hud-ico-xs')}<span>Leer en voz alta</span>
        </button>
        ${
          isLast
            ? `<button type="button" class="lb-nav-btn is-go" data-action="locker:kickoff"><span>¡A jugar!</span>${icon('play', 'hud-ico-xs')}</button>`
            : `<button type="button" class="lb-nav-btn is-next" data-action="locker:next"><span>Siguiente</span>${icon('next', 'hud-ico-xs')}</button>`
        }
      </footer>
    </section>
  `;
}
